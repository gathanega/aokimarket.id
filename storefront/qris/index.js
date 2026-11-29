const crypto = require("node:crypto")
const QRCode = require("qrcode")

function crc16(str) {
  let crc = 0xffff
  for (const byte of Buffer.from(str, "utf8")) {
    crc ^= byte << 8
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, "0")
}

function parseTLV(str) {
  const out = []
  let i = 0
  while (i < str.length) {
    if (i + 4 > str.length) throw new Error("Format QRIS tidak valid: TLV terpotong")
    const tag = str.slice(i, i + 2)
    const lengthText = str.slice(i + 2, i + 4)
    const length = Number(lengthText)
    if (!/^\d{2}$/.test(tag) || !/^\d{2}$/.test(lengthText) || i + 4 + length > str.length)
      throw new Error("Format QRIS tidak valid")
    out.push([tag, str.slice(i + 4, i + 4 + length)])
    i += 4 + length
  }
  return out
}

function tlv(tag, value) {
  const text = String(value)
  if (text.length > 99) throw new Error(`Nilai QRIS tag ${tag} terlalu panjang`)
  return tag + String(text.length).padStart(2, "0") + text
}

function validateQris(qris) {
  if (!qris) return "QRIS_STATIC belum diisi di .env"
  const value = String(qris).trim()
  if (!value.startsWith("000201")) return "QRIS_STATIC harus diawali 000201"
  if (value.length < 20) return "QRIS_STATIC terlalu pendek"
  const body = value.slice(0, -4)
  if (!body.endsWith("6304")) return "QRIS_STATIC tidak punya CRC (tag 63)"
  if (crc16(body) !== value.slice(-4).toUpperCase()) return "CRC QRIS_STATIC tidak cocok, periksa salinan string"
  try {
    const fields = parseTLV(value.slice(0, -8))
    if (!fields.some(([tag]) => tag === "01")) return "QRIS_STATIC tidak memiliki tag 01"
    if (!fields.some(([tag]) => Number(tag) >= 26 && Number(tag) <= 51)) return "QRIS_STATIC tidak memiliki merchant account"
  } catch (error) {
    return error.message
  }
  return null
}

function toDynamic(qris, amount) {
  if (!Number.isInteger(amount) || amount < 1) throw new Error("Nominal QRIS harus bilangan bulat positif")
  const fields = parseTLV(qris.slice(0, -8)).filter(([tag]) => !["54", "55", "56", "57", "63"].includes(tag))
  const initiation = fields.find(([tag]) => tag === "01")
  if (initiation) initiation[1] = "12"
  const insertAt = fields.findIndex(([tag]) => Number(tag) > 54)
  fields.splice(insertAt < 0 ? fields.length : insertAt, 0, ["54", String(amount)])
  const body = fields.map(([tag, value]) => tlv(tag, value)).join("") + "6304"
  return body + crc16(body)
}

function merchantInfo(qris) {
  try {
    const fields = Object.fromEntries(parseTLV(qris.slice(0, -8)))
    return { name: fields["59"] || "", city: fields["60"] || "" }
  } catch {
    return { name: "", city: "" }
  }
}

function amountsIn(text) {
  const out = new Set()
  const value = String(text || "")
  const re = /(?:rp\.?|idr|sebesar|senilai|nominal|amount|total)\s*[:=]?\s*([0-9][0-9.,]*)/gi
  for (const match of value.matchAll(re)) {
    const raw = match[1]
    const normalized = raw.replace(/[.,]$/, "").replace(/[.,]\d{2}$/, "").replace(/[.,]/g, "")
    const amount = Number(normalized)
    if (Number.isSafeInteger(amount) && amount > 0) out.add(amount)
  }
  return [...out]
}

function makeError(status, message) {
  return Object.assign(new Error(message), { status })
}

function createQrisService(options) {
  const {
    staticPayload,
    expireSeconds,
    uniqueMax,
    simulate,
    publicUrl,
    callbackUrl,
    webhookSecret,
    discordWebhook,
    merchant,
    getUsers,
    moveBalance,
    persist,
    approvedAmounts = [],
  } = options

  const txs = new Map()
  const notifications = []
  const provider = { provider: "gopay", label: "default", provider_selector: "gopay:default" }
  const qrisError = validateQris(staticPayload)

  function save() {
    persist?.()
  }

  function load(raw) {
    txs.clear()
    notifications.length = 0
    for (const tx of raw?.transactions || []) txs.set(tx.token, tx)
    notifications.push(...(raw?.notifications || []))
  }

  function snapshot() {
    return { transactions: [...txs.values()], notifications: notifications.slice(-200) }
  }

  function expire(tx) {
    if (tx?.status === "pending" && Date.now() > Date.parse(tx.expires_at)) {
      tx.status = "expired"
      save()
    }
    return tx
  }

  function pending() {
    return [...txs.values()].filter((tx) => expire(tx).status === "pending")
  }

  function uniqueCode(amount) {
    const used = new Set(pending().map((tx) => tx.amount))
    const start = uniqueMax === 0 ? 0 : 1
    for (let code = start; code <= uniqueMax; code++) if (!used.has(amount + code)) return code
    throw makeError(409, "Ada transaksi lain dengan nominal yang sama yang belum dibayar, coba lagi beberapa menit")
  }

  function findByIdempotency(key) {
    if (!key) return null
    return [...txs.values()].find((tx) => tx.idempotency_key === key) || null
  }

  function createTx({ amount, description, orderId, kind = "order", userId = "", credit = 0, callbackUrl: perTxCallback = "", products, idempotencyKey = "" }) {
    if (qrisError) throw makeError(500, qrisError)
    const replay = findByIdempotency(idempotencyKey)
    if (replay) {
      if (replay.requested_amount !== amount) throw makeError(409, "Idempotency-Key sudah dipakai untuk nominal berbeda")
      return replay
    }
    if (orderId) {
      const previous = [...txs.values()].find((tx) => tx.order_id === orderId && tx.requested_amount === amount && expire(tx).status === "pending")
      if (previous) return previous
    }
    const unique_code = uniqueCode(amount)
    const total = amount + unique_code
    const tx = {
      token: crypto.randomBytes(16).toString("hex"),
      order_id: orderId || "",
      kind,
      user_id: userId,
      credit,
      ...(perTxCallback ? { callback_url: perTxCallback } : {}),
      ...(products ? { products } : {}),
      ...(idempotencyKey ? { idempotency_key: idempotencyKey } : {}),
      status: "pending",
      description: description || "",
      requested_amount: amount,
      unique_code,
      amount: total,
      qris_string: toDynamic(staticPayload, total),
      merchant,
      created_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + expireSeconds * 1000).toISOString(),
    }
    txs.set(tx.token, tx)
    save()
    return tx
  }

  function mutation(tx) {
    const at = new Date(tx.transaction?.time || tx.paid_at)
    const time = new Date(at.getTime() + 7 * 3600_000).toISOString().replace("T", " ").slice(0, 19)
    return {
      transactionId: tx.transaction.transactionId,
      amount: tx.amount,
      status: "success",
      time,
      timestamp: Math.floor(at.getTime() / 1000),
      issuer: tx.transaction.issuer || "GoPay / QRIS",
      ...provider,
    }
  }

  function gatewayTx(tx) {
    expire(tx)
    return {
      id: tx.token,
      token: tx.token,
      payment_type: "qris",
      payment_link: `${publicUrl}/qr/${tx.token}`,
      callback_url: tx.callback_url || callbackUrl || null,
      description: tx.description,
      products: tx.products || [],
      qris_url: `${publicUrl}/qr/${tx.token}`,
      qris_string: tx.qris_string,
      amount: tx.amount,
      requested_amount: tx.requested_amount,
      unique_code: tx.unique_code,
      creation_fee: 0,
      balance_remaining: 0,
      status: tx.status,
      created_at: tx.created_at,
      expires_at: tx.expires_at,
      expires_in_seconds: Math.max(0, Math.round((Date.parse(tx.expires_at) - Date.now()) / 1000)),
      idempotent_replay: false,
      ...provider,
    }
  }

  function paymentStatus(tx) {
    expire(tx)
    const base = { token: tx.token, amount: tx.amount, expires_at: tx.expires_at, ...provider }
    if (tx.status === "paid") {
      const transaction = mutation(tx)
      return { success: true, paid: true, status: "success", ...provider, data: { ...base, transaction }, transaction }
    }
    return { success: true, paid: false, status: tx.status, ...provider, data: base }
  }

  async function notifyDiscord(tx) {
    if (!discordWebhook) return
    const rp = (amount) => "Rp" + Number(amount).toLocaleString("id-ID")
    const user = getUsers?.().get(tx.user_id)
    const fields = [
      { name: "Nominal dibayar", value: rp(tx.amount), inline: true },
      { name: "Kode unik", value: String(tx.unique_code), inline: true },
      { name: "Jenis", value: tx.kind === "topup" ? "Isi saldo" : "Pesanan", inline: true },
    ]
    if (tx.kind === "topup") fields.push({ name: "Saldo masuk", value: rp(tx.credit), inline: true })
    if (user) fields.push({ name: "Akun", value: `${user.name} (${user.email})`, inline: false })
    if (tx.order_id) fields.push({ name: "Order", value: tx.order_id, inline: true })
    fields.push({ name: "Terdeteksi dari", value: tx.transaction?.issuer || "-", inline: true })
    try {
      const response = await fetch(discordWebhook, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          username: merchant.name || "AOKI Market",
          embeds: [{ title: "Pembayaran QRIS lunas", description: tx.description || undefined, color: 0x22c55e, fields, footer: { text: "Token " + tx.token }, timestamp: tx.paid_at }],
        }),
      })
      if (!response.ok) console.warn("[Discord] ditolak:", response.status)
    } catch (error) {
      console.warn("[Discord] gagal kirim:", error.message)
    }
  }

  function dispatchCallback(tx) {
    const target = tx.callback_url || callbackUrl
    if (!target) return
    const body = JSON.stringify({ event: "payment.success", data: { ...gatewayTx(tx), transaction: mutation(tx) } })
    const headers = {
      "content-type": "application/json",
      "x-karuhun-event": "payment.success",
      "x-karuhun-delivery": crypto.randomUUID(),
    }
    if (webhookSecret) headers["x-karuhun-signature"] = "sha256=" + crypto.createHmac("sha256", webhookSecret).update(body).digest("hex")
    fetch(target, { method: "POST", headers, body }).then((response) => {
      if (!response.ok) console.warn("[QRIS] callback ditolak:", response.status)
    }).catch((error) => console.warn("[QRIS] callback gagal:", error.message))
  }

  function markPaid(tx, transaction = {}) {
    if (!tx) throw makeError(404, "Transaksi tidak ditemukan")
    if (expire(tx).status !== "pending") throw makeError(409, "Transaksi sudah " + tx.status)
    tx.status = "paid"
    tx.paid_at = new Date().toISOString()
    tx.transaction = { transactionId: "AOKI-" + Date.now().toString(36).toUpperCase(), amount: tx.amount, ...transaction }
    if (tx.kind === "topup") {
      const user = getUsers?.().get(tx.user_id)
      if (user) moveBalance(user, tx.credit, "topup", tx.token, `Isi saldo QRIS Rp${tx.amount}`)
    }
    delete tx.review
    save()
    console.log(`[QRIS] LUNAS ${tx.order_id || tx.token} Rp${tx.amount} via ${tx.transaction.issuer || "-"}`)
    dispatchCallback(tx)
    notifyDiscord(tx)
    return tx
  }

  function ingest(payload = {}) {
    const app_name = payload.app_name || payload.app || payload.package || ""
    const notification_title = payload.notification_title || payload.title || ""
    const notification_text = payload.notification_text || payload.text || payload.message || payload.body || ""
    const text = `${notification_title} ${notification_text}`.trim()
    const amounts = amountsIn(text)
    const explicitAmount = Number(payload.amount || payload.amount_paid || payload.total_amount)
    if (Number.isSafeInteger(explicitAmount) && explicitAmount > 0) amounts.push(explicitAmount)
    const uniqueAmounts = [...new Set(amounts)]
    const log = { at: new Date().toISOString(), app_name, text: text.slice(0, 500), amounts: uniqueAmounts, matched: null }
    notifications.push(log)
    let when = Number(payload.timestamp_ms || payload.timestamp)
    if (!Number.isFinite(when) || when <= 0) when = Date.now()
    // MacroDroid kadang mengirim Unix timestamp dalam detik, bukan milidetik.
    if (when < 100_000_000_000) when *= 1000
    // Toleransi 10 menit untuk jam HP yang tidak sinkron dengan server. Notifikasi yang
    // lebih tua atau terlalu jauh di masa depan tidak boleh melunasi tagihan baru.
    const now = Date.now()
    const match = pending().find(
      (tx) =>
        uniqueAmounts.includes(tx.amount) &&
        when >= Date.parse(tx.created_at) - 600_000 &&
        when <= now + 600_000,
    )
    if (match) {
      if (approvedAmounts.length && !uniqueAmounts.some((value) => approvedAmounts.includes(value))) {
        match.review = { at: new Date().toISOString(), amounts: uniqueAmounts, text: log.text.slice(0, 200) }
        log.review = true
      } else {
        markPaid(match, { issuer: app_name || "Notifikasi", time: new Date(when).toISOString(), source: "ingest", note: log.text })
        log.matched = match.token
      }
    }
    save()
    return { matched: !!log.matched, review: !!log.review, token: match?.token || null, amounts: uniqueAmounts }
  }

  async function publicTx(tx) {
    expire(tx)
    const { review, ...data } = tx
    const qr_svg = tx.status === "pending" ? await QRCode.toString(tx.qris_string, { type: "svg", margin: 1, errorCorrectionLevel: "M" }) : null
    return { ...data, qr_svg, simulate, expires_in_seconds: Math.max(0, Math.round((Date.parse(tx.expires_at) - Date.now()) / 1000)) }
  }

  return {
    qrisError,
    merchant,
    provider,
    txs,
    notifications,
    load,
    snapshot,
    expire,
    pending,
    createTx,
    markPaid,
    ingest,
    publicTx,
    gatewayTx,
    mutation,
    paymentStatus,
    findByIdempotency,
    get: (token) => txs.get(token),
    getPaid: () => [...txs.values()].filter((tx) => tx.status === "paid"),
    toDynamic: (amount) => toDynamic(staticPayload, amount),
    rawQr: (token) => txs.get(token)?.qris_string || null,
    qrisToPng: (token) => {
      const tx = txs.get(token)
      return tx ? QRCode.toBuffer(tx.qris_string, { margin: 1, width: 400 }) : null
    },
  }
}

module.exports = {
  crc16,
  parseTLV,
  validateQris,
  toDynamic,
  merchantInfo,
  amountsIn,
  createQrisService,
}
