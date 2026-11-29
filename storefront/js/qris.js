;(function () {
  const { t, rp, esc } = window.I18N

  async function call(url, opts) {
    if (location.protocol === "file:") throw new Error(t("qris.offline") + " → http://localhost:8080")
    let res
    try {
      res = await fetch(url, { headers: { "content-type": "application/json" }, ...opts })
    } catch {
      throw new Error(t("qris.offline"))
    }
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.success) throw new Error(json.error || t("qris.failed"))
    return json.data
  }

  const api = {
    create: (amount, description, orderId) => call("/api/qris/create", { method: "POST", body: JSON.stringify({ amount, description, orderId }) }),
    get: (token) => call("/api/qris/" + token),
    simulate: (token) => call("/api/qris/" + token + "/simulate-paid", { method: "POST" }),
  }

  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`

  /* Menampilkan QRIS dinamis di `box`, polling status sampai lunas/kedaluwarsa. */
  function mount(box, { amount, description, orderId, create, onPaid, onCancel }) {
    let tx = null
    let poll = 0
    let tick = 0
    let dead = false

    const stop = () => {
      dead = true
      clearInterval(poll)
      clearInterval(tick)
    }

    const view = (inner) => {
      if (!dead) box.innerHTML = `<div class="qr-box" aria-live="polite">${inner}</div>`
    }

    function render() {
      if (tx.status === "expired") {
        stop()
        dead = false
        view(`<p><strong>${t("qris.expired")}</strong></p><button type="button" class="btn" data-qris-retry>${t("qris.retry")}</button><button type="button" class="link-btn" data-qris-cancel>← ${t("co.back")}</button>`)
        return
      }
      view(`
        <p class="small muted">${esc(tx.merchant?.name || "AOKIMARKET")}</p>
        <div class="qr qr-real">${tx.qr_svg}</div>
        <p class="qr-amount">${rp(tx.amount)}</p>
        <p class="small muted">${t("qris.unique", { c: rp(tx.unique_code) })}</p>
        <p>${t("co.scan")}</p>
        <p class="small">${t("qris.exactly")}</p>
        <p class="small muted">${t("qris.expiresIn")} <strong data-qris-timer>${fmt(tx.expires_in_seconds)}</strong></p>
        <p class="small muted">${t("qris.waiting")}</p>
        ${tx.simulate ? `<p class="notice">${t("qris.localNote")}</p><button type="button" class="btn" data-qris-sim>${t("co.simulate")}</button>` : ""}
        <button type="button" class="link-btn" data-qris-cancel>← ${t("co.back")}</button>`)
    }

    async function refresh() {
      if (!tx || dead) return
      try {
        tx = await api.get(tx.token)
      } catch {
        return
      }
      if (tx.status === "paid") {
        stop()
        onPaid?.(tx)
      } else if (tx.status === "expired") render()
    }

    async function start() {
      dead = false
      view(`<p>${t("qris.creating")}</p>`)
      try {
        tx = await (create ? create() : api.create(amount, description, orderId))
      } catch (e) {
        view(`<p class="field-err">${esc(e.message)}</p><button type="button" class="btn" data-qris-retry>${t("qris.retry")}</button><button type="button" class="link-btn" data-qris-cancel>← ${t("co.back")}</button>`)
        return
      }
      render()
      box.querySelector("[data-qris-sim], [data-qris-cancel]")?.focus()
      const end = Date.now() + tx.expires_in_seconds * 1000
      tick = setInterval(() => {
        const el = box.querySelector("[data-qris-timer]")
        const left = Math.max(0, Math.round((end - Date.now()) / 1000))
        if (el) el.textContent = fmt(left)
        if (!left) refresh()
      }, 1000)
      poll = setInterval(refresh, 4000)
    }

    box.onclick = async (e) => {
      if (e.target.closest("[data-qris-cancel]")) {
        stop()
        onCancel?.()
      } else if (e.target.closest("[data-qris-retry]")) {
        stop()
        start()
      } else if (e.target.closest("[data-qris-sim]")) {
        e.target.disabled = true
        try {
          tx = await api.simulate(tx.token)
          stop()
          onPaid?.(tx)
        } catch (err) {
          e.target.disabled = false
          UI.toast(err.message)
        }
      }
    }

    start()
    return { stop }
  }

  window.QRIS = { api, mount }
})()
