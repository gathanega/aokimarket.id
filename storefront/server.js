// Server lokal AOKI Market: file statis + sistem QRIS dinamis mandiri (tanpa layanan pihak ketiga).
// - QRIS statis (QRIS_STATIC) diubah jadi dinamis: nominal (tag 54) + kode unik, CRC16 dihitung ulang.
// - Pembayaran terdeteksi lewat POST /api/ingest (notifikasi aplikasi merchant dari HP Android),
//   konfirmasi manual di /admin-qris.html, atau tombol simulasi (QRIS_SIMULATE=true).
// - Transaksi disimpan di data/qris-transactions.json.
const http = require("node:http")
const fs = require("node:fs")
const os = require("node:os")
const path = require("node:path")
const crypto = require("node:crypto")
const { createQrisService, merchantInfo } = require("./qris")

loadEnv(path.join(__dirname, ".env"))

const PORT = Number(process.env.PORT) || 8080
const HOST = process.env.HOST || "0.0.0.0"
const QRIS_STATIC = (process.env.QRIS_STATIC || "").trim()
const EXPIRE_SEC = Number(process.env.QRIS_EXPIRE_SECONDS) || 900
const UNIQUE_MAX = Math.max(0, Number(process.env.QRIS_UNIQUE_MAX ?? 99))
const SIMULATE = process.env.QRIS_SIMULATE !== "false"
const ADMIN_KEY = process.env.ADMIN_KEY || ""
const INGEST_KEY = process.env.INGEST_KEY || ""
const CALLBACK_URL = process.env.QRIS_CALLBACK_URL || ""
const DISCORD_WEBHOOK = (process.env.DISCORD_WEBHOOK_URL || "").trim()
const API_KEY = process.env.QRIS_API_KEY || ""
const WEBHOOK_SECRET = process.env.QRIS_WEBHOOK_SECRET || ""
const PUBLIC_URL = (process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 8080}`).replace(/\/$/, "")
const FEE_PERCENT = Number(process.env.QRIS_FEE_PERCENT ?? 0.7)
const MIN_TOPUP = Number(process.env.MIN_TOPUP) || 10000
const TRUST_PROXY = process.env.TRUST_PROXY === "true"
// Nominal yang sudah dipastikan benar-benar masuk ke GoPay Merchant. Selama daftar ini
// diisi, notifikasi hanya boleh menandai lunas untuk nominal yang ada di sini; nominal
// lain tetap dicatat sebagai "perlu dicek" dan menunggu konfirmasi admin.
const APPROVED_AMOUNTS = String(process.env.APPROVED_AMOUNTS || "")
  .split(/[\s,;]+/)
  .map((value) => Number(value))
  .filter((value) => Number.isSafeInteger(value) && value > 0)
const DB_FILE = path.join(__dirname, "data", "qris-transactions.json")

function loadEnv(file) {
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/)
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "")
  }
}

/* ================= penyimpanan ================= */
const users = new Map() // id -> user
const sessions = new Map() // sha256(token) -> { user_id, expires_at }
const ledger = [] // mutasi saldo

function loadDb() {
  let raw = {}
  try {
    raw = JSON.parse(fs.readFileSync(DB_FILE, "utf8"))
  } catch {}
  QRIS.load(raw)
  for (const u of raw.users || []) users.set(u.id, u)
  for (const [k, v] of Object.entries(raw.sessions || {})) if (Date.parse(v.expires_at) > Date.now()) sessions.set(k, v)
  ledger.push(...(raw.ledger || []))
}

/* ================= modul QRIS (qris/) ================= */
const QRIS = createQrisService({
  staticPayload: QRIS_STATIC,
  expireSeconds: EXPIRE_SEC,
  uniqueMax: UNIQUE_MAX,
  simulate: SIMULATE,
  publicUrl: PUBLIC_URL,
  callbackUrl: CALLBACK_URL,
  webhookSecret: WEBHOOK_SECRET,
  discordWebhook: DISCORD_WEBHOOK,
  merchant: merchantInfo(QRIS_STATIC),
  getUsers: () => users,
  moveBalance: (user, delta, type, ref, note) => moveBalance(user, delta, type, ref, note),
  persist: () => saveDb(),
  approvedAmounts: APPROVED_AMOUNTS,
})
const { txs, notifications, expire, pending, createTx, markPaid, ingest, publicTx, gatewayTx, mutation: gatewayMutation, paymentStatus: checkPayment } = QRIS
const QRIS_ERROR = QRIS.qrisError
const MERCHANT = QRIS.merchant
const PROVIDER = QRIS.provider

let saveTimer = 0
function saveDb() {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(flushDb, 50)
}

function flushDb() {
  clearTimeout(saveTimer)
  saveTimer = 0
  try {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true })
    const qris = QRIS.snapshot()
    const data = {
      transactions: qris.transactions,
      notifications: qris.notifications,
      users: [...users.values()],
      sessions: Object.fromEntries(sessions),
      ledger,
    }
    fs.writeFileSync(DB_FILE + ".tmp", JSON.stringify(data, null, 2))
    fs.renameSync(DB_FILE + ".tmp", DB_FILE)
  } catch (error) {
    console.error("[DB] gagal menyimpan:", error.message)
  }
}

/* ================= akun & saldo ================= */
const SESSION_DAYS = 30
const COOKIE = "aoki_sid"
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex")

function hashPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  return { salt, hash: crypto.scryptSync(password, salt, 64).toString("hex") }
}

function checkPassword(user, password) {
  const { hash } = hashPassword(password, user.salt)
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(user.hash, "hex"))
}

const findByEmail = (email) => [...users.values()].find((u) => u.email === email)
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, balance: u.balance, created_at: u.created_at })

// Batas percobaan login: 10 kali per 15 menit per IP+email.
const attempts = new Map()
function throttle(key) {
  const now = Date.now()
  const a = (attempts.get(key) || []).filter((t) => now - t < 15 * 60_000)
  if (a.length >= 10) throw httpError(429, "Terlalu banyak percobaan, coba lagi 15 menit lagi")
  a.push(now)
  attempts.set(key, a)
}

function cookieValue(req, name) {
  for (const part of String(req.headers.cookie || "").split(";")) {
    const [k, ...v] = part.trim().split("=")
    if (k === name) return decodeURIComponent(v.join("="))
  }
  return ""
}

function sessionCookie(req, token, maxAge) {
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : ""
  return `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`
}

function startSession(req, res, user) {
  const token = crypto.randomBytes(32).toString("hex")
  sessions.set(sha(token), { user_id: user.id, expires_at: new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString() })
  saveDb()
  res.setHeader("set-cookie", sessionCookie(req, token, SESSION_DAYS * 86400))
}

function currentUser(req) {
  const token = cookieValue(req, COOKIE)
  if (!token) return null
  const s = sessions.get(sha(token))
  if (!s || Date.parse(s.expires_at) < Date.now()) return null
  return users.get(s.user_id) || null
}

function requireUser(req) {
  const u = currentUser(req)
  if (!u) throw httpError(401, "Silakan masuk dulu")
  return u
}

function moveBalance(user, delta, type, ref, note) {
  if (user.balance + delta < 0) throw httpError(402, "Saldo tidak cukup")
  user.balance += delta
  ledger.push({ id: crypto.randomUUID(), user_id: user.id, type, amount: delta, balance_after: user.balance, ref: ref || "", note: note || "", at: new Date().toISOString() })
  saveDb()
}

/* ================= HTTP ================= */
function httpError(status, message) {
  return Object.assign(new Error(message), { status })
}

function send(res, status, data) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "same-origin",
  })
  res.end(JSON.stringify(data))
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = ""
    let failed = false
    const fail = (error) => {
      if (failed) return
      failed = true
      reject(error)
    }
    req.on("data", (chunk) => {
      if (failed) return
      raw += chunk
      if (raw.length > 1e5) fail(httpError(413, "Body terlalu besar"))
    })
    req.on("end", () => {
      if (failed) return
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch {
        fail(httpError(400, "JSON tidak valid"))
      }
    })
    req.on("error", fail)
  })
}

// Di belakang Nginx semua permintaan berasal dari 127.0.0.1. Aktifkan TRUST_PROXY=true
// agar pembatasan login memakai IP asli dari X-Forwarded-For.
function clientIp(req) {
  if (TRUST_PROXY) {
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim()
    if (forwarded) return forwarded
  }
  return req.socket.remoteAddress || ""
}

const safeEqual = (a, b) => !!a && !!b && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))

function requireKey(req, key, name) {
  if (!key) throw httpError(503, `${name} belum diatur di .env`)
  const auth = req.headers["x-api-key"] || String(req.headers.authorization || "").replace(/^Bearer\s+/i, "")
  if (!safeEqual(String(auth), key)) throw httpError(401, "Kunci tidak valid")
}

async function api(req, res, url) {
  const { pathname: p } = url
  if (req.method === "GET" && p === "/api/qris/config")
    return send(res, 200, { success: true, data: { ready: !QRIS_ERROR, error: QRIS_ERROR, merchant: MERCHANT, simulate: SIMULATE, expire_seconds: EXPIRE_SEC } })

  if (req.method === "POST" && p === "/api/qris/create") {
    const b = await readJson(req)
    const amount = Number(b.amount)
    if (!Number.isInteger(amount) || amount < 1 || amount > 10_000_000) throw httpError(400, "amount harus bilangan bulat 1 - 10.000.000")
    const tx = createTx({ amount, description: String(b.description || "").slice(0, 500), orderId: String(b.orderId || "").slice(0, 100) })
    return send(res, 201, { success: true, data: await publicTx(tx) })
  }

  if (req.method === "POST" && p === "/api/ingest") {
    if (!req.headers["x-api-key"] && url.searchParams.get("key")) req.headers["x-api-key"] = url.searchParams.get("key")
    requireKey(req, INGEST_KEY, "INGEST_KEY")
    const b = await readJson(req)
    const r = ingest({
      app_name: b.app_name || b.app || b.package || "",
      notification_title: b.notification_title || b.title || "",
      notification_text: b.notification_text || b.text || b.message || b.body || "",
      amount: b.amount || b.amount_paid || b.total_amount,
      timestamp_ms: b.timestamp_ms || b.timestamp,
    })
    const message = r.matched ? "Pembayaran cocok" : r.review ? "Nominal cocok, menunggu cek admin" : "Tidak ada transaksi yang cocok"
    return send(res, 200, { success: true, ...r, message })
  }

  /* ---------- akun ---------- */
  if (req.method === "POST" && p === "/api/auth/register") {
    const b = await readJson(req)
    const name = String(b.name || "").trim().slice(0, 60)
    const email = String(b.email || "").trim().toLowerCase()
    const password = String(b.password || "")
    throttle("reg:" + clientIp(req))
    if (!name) throw httpError(400, "Nama wajib diisi")
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) throw httpError(400, "Email tidak valid")
    if (password.length < 8 || password.length > 200) throw httpError(400, "Kata sandi minimal 8 karakter")
    if (findByEmail(email)) throw httpError(409, "Email sudah terdaftar, silakan masuk")
    const { salt, hash } = hashPassword(password)
    const user = { id: crypto.randomUUID(), name, email, salt, hash, balance: 0, created_at: new Date().toISOString() }
    users.set(user.id, user)
    startSession(req, res, user)
    return send(res, 201, { success: true, data: publicUser(user) })
  }

  if (req.method === "POST" && p === "/api/auth/login") {
    const b = await readJson(req)
    const email = String(b.email || "").trim().toLowerCase()
    throttle("login:" + clientIp(req) + ":" + email)
    const user = findByEmail(email)
    if (!user || !checkPassword(user, String(b.password || ""))) throw httpError(401, "Email atau kata sandi salah")
    startSession(req, res, user)
    return send(res, 200, { success: true, data: publicUser(user) })
  }

  if (req.method === "POST" && p === "/api/auth/logout") {
    const token = cookieValue(req, COOKIE)
    if (token) sessions.delete(sha(token))
    saveDb()
    res.setHeader("set-cookie", sessionCookie(req, "", 0))
    return send(res, 200, { success: true })
  }

  if (req.method === "GET" && p === "/api/auth/me") {
    const user = currentUser(req)
    return send(res, 200, { success: true, data: user ? publicUser(user) : null })
  }

  /* ---------- saldo ---------- */
  if (req.method === "GET" && p === "/api/wallet") {
    const user = requireUser(req)
    const history = ledger.filter((l) => l.user_id === user.id).slice(-50).reverse()
    return send(res, 200, { success: true, data: { balance: user.balance, history, fee_percent: FEE_PERCENT, min_topup: MIN_TOPUP } })
  }

  if (req.method === "POST" && p === "/api/wallet/topup") {
    const user = requireUser(req)
    const credit = Number((await readJson(req)).amount)
    if (!Number.isInteger(credit) || credit < MIN_TOPUP || credit > 10_000_000) throw httpError(400, `Nominal isi saldo minimal Rp${MIN_TOPUP.toLocaleString("id-ID")}`)
    const fee = Math.ceil((credit * FEE_PERCENT) / 100)
    const tx = createTx({ amount: credit + fee, description: `Isi saldo ${user.email}`, kind: "topup", userId: user.id, credit })
    return send(res, 201, { success: true, data: await publicTx(tx) })
  }

  if (req.method === "POST" && p === "/api/wallet/pay") {
    const user = requireUser(req)
    const b = await readJson(req)
    const amount = Number(b.amount)
    const orderId = String(b.orderId || "").slice(0, 100)
    if (!Number.isInteger(amount) || amount < 1) throw httpError(400, "Nominal tidak valid")
    if (!orderId) throw httpError(400, "orderId wajib")
    if (ledger.some((l) => l.user_id === user.id && l.type === "purchase" && l.ref === orderId)) throw httpError(409, "Pesanan ini sudah dibayar")
    moveBalance(user, -amount, "purchase", orderId, String(b.description || "").slice(0, 200))
    return send(res, 200, { success: true, data: publicUser(user) })
  }

  if (p.startsWith("/api/admin/")) {
    requireKey(req, ADMIN_KEY, "ADMIN_KEY")
    if (req.method === "GET" && p === "/api/admin/transactions") {
      const list = [...txs.values()].map(expire).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 200).map(({ qris_string, ...t }) => ({ ...t, user_email: users.get(t.user_id)?.email || "" }))
      return send(res, 200, { success: true, data: { transactions: list, notifications: notifications.slice(-50).reverse() } })
    }
    const m = p.match(/^\/api\/admin\/transactions\/([a-f0-9]{32})\/(paid|cancel)$/)
    if (req.method === "POST" && m) {
      const tx = txs.get(m[1])
      if (!tx) throw httpError(404, "Transaksi tidak ditemukan")
      if (m[2] === "paid") markPaid(tx, { issuer: "Konfirmasi manual", time: new Date().toISOString(), source: "admin" })
      else {
        if (expire(tx).status !== "pending") throw httpError(409, "Transaksi sudah " + tx.status)
        tx.status = "cancelled"
        saveDb()
      }
      return send(res, 200, { success: true, data: tx })
    }
  }

  const m = p.match(/^\/api\/qris\/([a-f0-9]{32})(\/simulate-paid)?$/)
  if (m) {
    const tx = txs.get(m[1])
    if (!tx) throw httpError(404, "Transaksi tidak ditemukan")
    if (req.method === "GET" && !m[2]) return send(res, 200, { success: true, data: await publicTx(tx) })
    if (req.method === "POST" && m[2]) {
      if (!SIMULATE) throw httpError(403, "Simulasi dimatikan (QRIS_SIMULATE=false)")
      markPaid(tx, { issuer: "Simulasi", time: new Date().toISOString(), source: "simulate" })
      return send(res, 200, { success: true, data: await publicTx(tx) })
    }
  }
  throw httpError(404, "Endpoint tidak ditemukan")
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const GATEWAY = /^\/(v1\/|qr\/|transactions(\/all)?$|token-status$|update-token$|api\/health$|api\/ready$)/

async function gateway(req, res, url) {
  const p = url.pathname
  if (p === "/api/health") return send(res, 200, { success: true, status: "ok" })
  if (p === "/api/ready") return send(res, 200, { success: true, status: "ready", database: "json" })

  const qr = p.match(/^\/qr\/([a-f0-9]{32})$/)
  if (req.method === "GET" && qr) {
    const tx = txs.get(qr[1])
    if (!tx) return res.writeHead(404, { "content-type": "text/plain" }).end("QR not found")
    if (expire(tx).status === "expired") return res.writeHead(410, { "content-type": "text/plain" }).end("QR expired")
    if (url.searchParams.get("format") === "raw") return res.writeHead(200, { "content-type": "text/plain" }).end(tx.qris_string)
    const png = await QRIS.qrisToPng(qr[1])
    return res.writeHead(200, { "content-type": "image/png", "cache-control": "no-store" }).end(png)
  }

  if (req.method === "POST" && p === "/v1/ingest") {
    requireKey(req, INGEST_KEY || API_KEY, "INGEST_KEY")
    const r = ingest(await readJson(req))
    return send(res, 200, { success: true, matched: r.matched, message: r.matched ? "Pembayaran cocok" : "Tidak ada transaksi yang cocok" })
  }

  requireKey(req, API_KEY, "QRIS_API_KEY")

  if (req.method === "GET" && p === "/v1/account") {
    return send(res, 200, {
      success: true,
      data: {
        user_id: "local", username: "aokimarket", first_name: MERCHANT.name, api_key: API_KEY,
        has_shopee_token: false, has_qris_static: !QRIS_ERROR, token_valid: true,
        active_provider: "gopay", active_provider_label: "default", active_provider_selector: "gopay:default",
        providers: [{ id: 1, ...PROVIDER, active: true, configured: !QRIS_ERROR, has_qris_static: !QRIS_ERROR, status: "configured", merchant_name: MERCHANT.name, merchant_city: MERCHANT.city }],
        is_active: true, balance: 0, qris_creation_fee: 0,
      },
    })
  }

  if (req.method === "POST" && (p === "/v1/transaction" || p === "/v1/qris/create")) {
    const b = await readJson(req)
    const amount = Number(b.amount)
    if (!Number.isInteger(amount) || amount < 1 || amount > 10_000_000) throw httpError(400, "amount harus bilangan bulat 1 - 10.000.000")
    if (b.provider && !/^gopay(:default)?$/.test(b.provider)) throw httpError(400, "Provider lokal hanya gopay:default")
    if (Array.isArray(b.products) && b.products.length && b.products.reduce((s, x) => s + x.price * x.qty, 0) !== amount) throw httpError(400, "Total products harus sama dengan amount")
    const key = String(req.headers["idempotency-key"] || "").slice(0, 200)
    const prev = QRIS.findByIdempotency(key)
    if (prev && prev.requested_amount === amount) return send(res, 200, { success: true, data: { ...gatewayTx(prev), idempotent_replay: true } })
    const tx = createTx({ amount, description: String(b.description || "").slice(0, 500), callbackUrl: String(b.callback_url || "").slice(0, 500), products: Array.isArray(b.products) ? b.products : undefined, idempotencyKey: key })
    return send(res, 201, { success: true, data: gatewayTx(tx) })
  }

  if (req.method === "POST" && p === "/v1/payment/check") {
    const b = await readJson(req)
    const tx = txs.get(String(b.token || ""))
    if (!tx) throw httpError(404, "Token QRIS tidak ditemukan")
    if (b.wait) {
      const end = Date.now() + Math.min(300, Math.max(1, Number(b.timeout) || 120)) * 1000
      const step = Math.max(2, Number(b.polling_interval) || 3) * 1000
      while (expire(tx).status === "pending" && Date.now() < end && !req.socket.destroyed) await sleep(Math.min(step, end - Date.now()))
    }
    return send(res, 200, checkPayment(tx))
  }

  if (req.method === "GET" && (p === "/transactions" || p === "/transactions/all")) {
    const from = Number(url.searchParams.get("startTime")) * 1000 || 0
    const to = Number(url.searchParams.get("endTime")) * 1000 || Infinity
    const size = Math.min(100, Number(url.searchParams.get("page_size")) || 20)
    const all = [...txs.values()].filter((t) => t.status === "paid").map(gatewayMutation).filter((m) => m.timestamp * 1000 >= from && m.timestamp * 1000 <= to).sort((a, b) => b.timestamp - a.timestamp)
    const start = Number(url.searchParams.get("next_position")) || 0
    const list = p === "/transactions/all" ? all : all.slice(start, start + size)
    const next = p === "/transactions/all" || start + size >= all.length ? "" : String(start + size)
    const total_amount = String(list.reduce((s, m) => s + m.amount, 0))
    return send(res, 200, { success: true, ...PROVIDER, total_amount, data: { ...PROVIDER, transactions: list, next_position: next, total: list.length } })
  }

  if (req.method === "GET" && p === "/token-status")
    return send(res, 200, { success: true, data: { ...PROVIDER, token_status: "valid", message: "Mode lokal: deteksi lewat notifikasi GoPay Merchant / konfirmasi admin" } })

  if (req.method === "POST" && p === "/update-token") throw httpError(400, "Mode lokal tidak memakai token ShopeePay")

  throw httpError(404, "Endpoint tidak ditemukan")
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8" }
const HIDDEN = /(^|[\\/])(\.|node_modules|qris(?:[\\/]|$)|deploy(?:[\\/]|$)|server\.js$|package(-lock)?\.json$|qris-transactions\.json$|README\.md$|AGENTS\.md$)/i

function serveStatic(req, res, url) {
  let p
  try {
    p = decodeURIComponent(url.pathname)
  } catch {
    p = "/"
  }
  if (p.endsWith("/")) p += "index.html"
  const file = path.normalize(path.join(__dirname, p))
  if (!file.startsWith(__dirname + path.sep) || HIDDEN.test(path.relative(__dirname, file))) {
    res.writeHead(404, { "content-type": "text/plain" })
    return res.end("404")
  }
  fs.readFile(file, (err, buf) => {
    if (err) {
      res.writeHead(404, { "content-type": "text/plain" })
      return res.end("404")
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-cache" })
    res.end(buf)
  })
}

loadDb()
setInterval(() => {
  for (const tx of txs.values()) expire(tx)
}, 60_000).unref?.()

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    flushDb()
    process.exit(0)
  })
}

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, "http://localhost")
    const gw = GATEWAY.test(url.pathname)
    if (!gw && !url.pathname.startsWith("/api/")) return serveStatic(req, res, url)
    try {
      await (gw ? gateway : api)(req, res, url)
    } catch (e) {
      if (!e.status) console.error(e)
      send(res, e.status || 500, { success: false, error: e.message || "Server error" })
    }
  })
  .listen(PORT, HOST, () => {
    const lan = Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === "IPv4" && !i.internal).map((i) => i.address)
    console.log(`AOKI Market  -> http://localhost:${PORT}`)
    for (const ip of lan) console.log(`Dari HP (LAN) -> http://${ip}:${PORT}   ingest: http://${ip}:${PORT}/api/ingest`)
    console.log(`Merchant: ${MERCHANT.name || "-"}  simulasi: ${SIMULATE ? "ON" : "OFF"}  kode unik: ${UNIQUE_MAX ? "1-" + UNIQUE_MAX : "mati"}`)
    if (QRIS_ERROR) console.warn("PERINGATAN QRIS: " + QRIS_ERROR)
    if (!ADMIN_KEY) console.warn("PERINGATAN: ADMIN_KEY kosong, halaman admin-qris.html tidak bisa dipakai")
    if (!INGEST_KEY) console.warn("PERINGATAN: INGEST_KEY kosong, deteksi otomatis lewat notifikasi nonaktif")
  })
