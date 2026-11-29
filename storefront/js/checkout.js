;(function () {
  const { t, pick, rp, esc, apply } = window.I18N
  const { Cart, Wallet, Orders, variantLabel } = window.Shop

  function orderId() {
    const d = new Date()
    const pad = (x) => String(x).padStart(2, "0")
    return `AOKI-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
  }

  /* ================= checkout ================= */
  function initCheckout() {
    const root = document.getElementById("checkout")
    if (!root) return
    const saved = JSON.parse(localStorage.getItem("aoki.buyer") || "{}")
    const s = { step: 1, method: "qris", buyer: { name: saved.name || "", email: saved.email || "", discord: saved.discord || "" }, agree: false, order: null, qrShown: false }

    const fee = () => (s.method === "qris" ? Math.ceil((Cart.total() * window.QRIS_FEE) / 100) : 0)

    function summary() {
      const lines = s.order ? s.order.rawLines : Cart.lines()
      const sub = s.order ? s.order.subtotal : Cart.total()
      const f = s.order ? s.order.fee : fee()
      return `
        <aside class="card summary" aria-labelledby="sum-h">
          <h2 id="sum-h">${t("co.summary")}</h2>
          ${lines
            .map(
              (l) => `<div class="summary-line"><span>${l.qty} × ${esc(l.product.name)}${l.variant ? " · " + esc(variantLabel(l.product, l.variant)) : ""}</span><span>${rp(l.total)}</span></div>`,
            )
            .join("")}
          <div class="summary-line"><span>${t("co.subtotal")}</span><span>${rp(sub)}</span></div>
          <div class="summary-line"><span>${t("co.fee")}</span><span>${rp(f)}</span></div>
          <div class="summary-line summary-total"><span>${t("co.total")}</span><span>${rp(sub + f)}</span></div>
        </aside>`
    }

    function bar() {
      return `<ol class="steps-bar">${[1, 2, 3]
        .map((i) => `<li ${i === s.step ? 'aria-current="step"' : ""} class="${i < s.step ? "done" : ""}"><span>${t("co.step" + i)}</span></li>`)
        .join("")}</ol>`
    }

    function field(id, type, extra = "") {
      return `
        <div class="field">
          <label class="label" for="f-${id}">${t("co." + id)}</label>
          <input class="input" id="f-${id}" name="${id}" type="${type}" value="${esc(s.buyer[id])}" aria-describedby="e-${id}${id === "discord" ? " h-discord" : ""}" ${extra}/>
          ${id === "discord" ? `<p class="small muted" id="h-discord">${t("co.discordHelp")}</p>` : ""}
          <p class="field-err" id="e-${id}"></p>
        </div>`
    }

    function step1() {
      return `
        <form class="card co-panel" id="f1" novalidate>
          <h2>${t("co.step1")}</h2>
          ${field("name", "text", 'autocomplete="name"')}
          ${field("email", "email", 'autocomplete="email" inputmode="email"')}
          ${field("discord", "text", 'inputmode="numeric" autocomplete="off"')}
          <div class="field">
            <label class="check"><input type="checkbox" id="f-agree" ${s.agree ? "checked" : ""} aria-describedby="e-agree"/><span>${t("co.agree")} <a href="info/terms.html">${t("footer.terms")}</a> · <a href="info/refund.html">${t("footer.refund")}</a></span></label>
            <p class="field-err" id="e-agree"></p>
          </div>
          <button class="btn" type="submit">${t("co.next")}</button>
        </form>`
    }

    function step2() {
      const bal = Wallet.get()
      const total = Cart.total()
      const signed = !!window.Auth?.user
      const low = !signed || bal < total
      const payTotal = total + fee()
      return `
        <div class="card co-panel">
          <h2>${t("co.step2")}</h2>
          <fieldset class="methods">
            <legend class="label" style="margin-bottom:.5rem">${t("co.method")}</legend>
            <label class="method"><input type="radio" name="method" value="qris" ${s.method === "qris" ? "checked" : ""}/><span><strong>${t("co.qris")}</strong><span class="small muted">${t("co.qrisNote")}</span></span></label>
            <label class="method"><input type="radio" name="method" value="saldo" ${s.method === "saldo" ? "checked" : ""} ${low ? "disabled" : ""}/><span><strong>${t("co.saldo")}</strong><span class="small muted">${signed ? t("co.saldoNote", { b: rp(bal) }) : t("co.saldoSignin")}</span></span></label>
          </fieldset>
          ${!signed ? `<p class="small"><a href="signin.html">${t("nav.signin")} →</a></p>` : low ? `<p class="small">${t("co.saldoLow")} <a href="saldo.html">${t("bal.topup")} →</a></p>` : ""}
          ${
            s.qrShown && s.method === "qris"
              ? `<div id="qris-slot"></div>`
              : `<button type="button" class="btn" data-pay>${t("co.payNow", { t: rp(payTotal) })}</button>`
          }
          <button type="button" class="link-btn" data-back>← ${t("co.back")}</button>
        </div>`
    }

    function step3() {
      const o = s.order
      return `
        <div class="card co-panel done-box">
          <span class="stamp stamp-lg stamp-in">${t("stamp.sent")}</span>
          <h2>${t("co.done")}</h2>
          <p class="muted">${t("co.doneText", { d: esc(o.discord) })}</p>
          <p class="file-name">${esc(o.file)}</p>
          <div class="row-wrap" style="gap:1rem;justify-content:center">
            <button type="button" class="btn" data-dl>${t("co.download")}</button>
            <a class="btn btn-ghost" href="orders.html">${t("co.orders")}</a>
          </div>
        </div>`
    }

    function render(focus) {
      if (!s.order && !Cart.items().length) {
        root.innerHTML = `<p class="lead">${t("co.empty")}</p><p style="margin-top:1rem"><a class="btn" href="index.html#produk">${t("hero.cta")}</a></p>`
        return
      }
      const panel = s.step === 1 ? step1() : s.step === 2 ? step2() : step3()
      root.innerHTML = bar() + `<div class="co-grid"><div>${panel}</div>${summary()}</div>`
      if (focus) root.querySelector(".co-panel h2")?.setAttribute("tabindex", "-1"), root.querySelector(".co-panel h2")?.focus()
      const slot = root.querySelector("#qris-slot")
      if (slot) {
        s.qris?.stop()
        s.pendingId = s.pendingId || orderId()
        s.qris = QRIS.mount(slot, {
          amount: Cart.total() + fee(),
          description: "Order " + s.pendingId,
          orderId: s.pendingId,
          onPaid: (tx) => complete(tx),
          onCancel: () => {
            s.qrShown = false
            s.qris = null
            render()
          },
        })
      }
    }

    function validate(form) {
      const v = {
        name: form.name.value.trim(),
        email: form.email.value.trim(),
        discord: form.discord.value.trim(),
      }
      const err = {}
      if (!v.name) err.name = t("err.required")
      if (!v.email) err.email = t("err.required")
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) err.email = t("err.email")
      if (!v.discord) err.discord = t("err.required")
      else if (!/^\d{17,20}$/.test(v.discord)) err.discord = t("err.discord")
      if (!form.querySelector("#f-agree").checked) err.agree = t("err.agree")
      for (const k of ["name", "email", "discord", "agree"]) {
        const input = form.querySelector("#f-" + k)
        form.querySelector("#e-" + k).textContent = err[k] || ""
        input.setAttribute("aria-invalid", err[k] ? "true" : "false")
      }
      const first = Object.keys(err)[0]
      if (first) form.querySelector("#f-" + first).focus()
      return first ? null : v
    }

    function complete(tx) {
      s.qris = null
      s.qrShown = false
      const lines = Cart.lines()
      const subtotal = Cart.total()
      const f = fee()
      const id = s.pendingId || orderId()
      s.pendingId = null
      const order = {
        id,
        date: Date.now(),
        discord: s.buyer.discord,
        email: s.buyer.email,
        method: s.method,
        payment: tx ? { token: tx.token, amount: tx.amount, uniqueCode: tx.unique_code, mode: tx.mode, ref: tx.transaction?.transactionId || "" } : null,
        file: id.toLowerCase() + ".txt",
        subtotal,
        fee: f,
        total: rp(subtotal + f),
        totalValue: subtotal + f,
        lines: lines.map((l) => ({ qty: l.qty, name: l.product.name, variant: l.variant ? variantLabel(l.product, l.variant) : "", unit: rp(l.unit), total: rp(l.total) })),
      }
      Orders.add(order)
      s.order = { ...order, rawLines: lines }
      Cart.clear()
      s.step = 3
      render(true)
    }

    root.addEventListener("submit", (e) => {
      e.preventDefault()
      const v = validate(e.target)
      if (!v) return
      s.buyer = v
      s.agree = true
      localStorage.setItem("aoki.buyer", JSON.stringify(v))
      s.step = 2
      render(true)
    })
    root.addEventListener("input", (e) => {
      if (e.target.name && e.target.name in s.buyer) s.buyer[e.target.name] = e.target.value
      if (e.target.id === "f-agree") s.agree = e.target.checked
    })
    root.addEventListener("change", (e) => {
      if (e.target.name === "method") {
        s.method = e.target.value
        s.qrShown = false
        s.qris?.stop()
        s.qris = null
        render()
        root.querySelector(`input[value="${s.method}"]`).focus()
      }
    })
    root.addEventListener("click", (e) => {
      if (e.target.closest("[data-back]")) {
        s.qris?.stop()
        s.qris = null
        s.step = 1
        s.qrShown = false
        render(true)
      }
      if (e.target.closest("[data-pay]")) {
        if (s.method === "saldo") {
          const btn = e.target.closest("[data-pay]")
          btn.disabled = true
          s.pendingId = s.pendingId || orderId()
          Auth.pay(Cart.total(), s.pendingId, "Order " + s.pendingId)
            .then(() => complete())
            .catch((err) => {
              btn.disabled = false
              UI.toast(err.message)
            })
        } else {
          s.qrShown = true
          render()
        }
      }
      if (e.target.closest("[data-dl]")) Orders.download(Orders.all().find((o) => o.id === s.order.id))
    })
    document.addEventListener("langchange", () => !s.qris && render())
    Auth.onChange(() => !s.qris && s.step === 2 && render())
    render()
  }

  /* ================= pesanan saya ================= */
  function initOrders() {
    const root = document.getElementById("orders")
    if (!root) return
    const render = () => {
      const list = Orders.all()
      if (!list.length) {
        root.innerHTML = `<p class="muted">${t("orders.empty")}</p><p style="margin-top:1rem"><a class="btn" href="index.html#produk">${t("hero.cta")}</a></p>`
        return
      }
      root.innerHTML = list
        .map(
          (o) => `
        <article class="card order">
          <div>
            <h2>${esc(o.id)}</h2>
            <p class="small muted">${new Date(o.date).toLocaleString(I18N.lang === "en" ? "en-GB" : "id-ID")} · ${t("orders.paidWith")} ${o.method === "saldo" ? t("co.saldo") : "QRIS"} · <strong>${esc(o.total)}</strong></p>
            <ul>${o.lines.map((l) => `<li>${l.qty} × ${esc(l.name)}${l.variant ? " · " + esc(l.variant) : ""}</li>`).join("")}</ul>
          </div>
          <button type="button" class="btn btn-sm" data-dl="${esc(o.id)}">${t("orders.redownload")}</button>
        </article>`,
        )
        .join("")
    }
    root.addEventListener("click", (e) => {
      const b = e.target.closest("[data-dl]")
      if (b) Orders.download(Orders.all().find((o) => o.id === b.dataset.dl))
    })
    document.addEventListener("langchange", render)
    render()
  }

  /* ================= saldo (akun di server) ================= */
  function initBalance() {
    const root = document.getElementById("balance")
    if (!root) return
    const presets = [10000, 25000, 50000, 100000, 250000]
    const s = { amount: 50000, custom: "", qr: false, qris: null, history: [], min: 10000, feePct: window.QRIS_FEE }
    const amount = () => (s.custom ? parseInt(s.custom, 10) || 0 : s.amount)
    const feeOf = (n) => Math.ceil((n * s.feePct) / 100)
    const cancelQr = () => {
      s.qris?.stop()
      s.qris = null
      s.qr = false
    }
    const when = (d) => new Date(d).toLocaleString(I18N.lang === "en" ? "en-GB" : "id-ID")

    async function loadWallet() {
      try {
        const w = await Auth.wallet()
        s.history = w.history
        s.min = w.min_topup
        s.feePct = w.fee_percent
        Auth.user && (Auth.user.balance = w.balance)
      } catch {}
    }

    const render = () => {
      const u = Auth.user
      if (!u) {
        root.innerHTML = `
          <div class="card stack">
            <p>${t("bal.signinFirst")}</p>
            <p><a class="btn" href="signin.html?next=saldo.html">${t("nav.signin")}</a></p>
          </div>`
        return
      }
      root.innerHTML = `
        <div class="card stack">
          <div class="row-wrap" style="justify-content:space-between;gap:1rem;align-items:center">
            <div><p class="label">${t("bal.current")}</p><p class="balance-big">${rp(u.balance)}</p></div>
            <div style="text-align:right"><p><strong>${esc(u.name)}</strong></p><p class="small muted">${esc(u.email)}</p><button type="button" class="link-btn" data-logout>${t("auth.logout")}</button></div>
          </div>
        </div>
        <div class="card stack">
          <fieldset class="amounts">
            <legend class="label" style="margin-bottom:.5rem">${t("bal.amount")}</legend>
            ${presets.map((a) => `<label><input type="radio" name="amt" value="${a}" ${!s.custom && s.amount === a ? "checked" : ""} ${s.qr ? "disabled" : ""}/><span>${rp(a)}</span></label>`).join("")}
          </fieldset>
          <div class="field">
            <label class="label" for="custom-amt">${t("bal.custom")}</label>
            <input class="input" id="custom-amt" type="number" min="${s.min}" step="1000" inputmode="numeric" value="${esc(s.custom)}" aria-describedby="amt-err" ${s.qr ? "disabled" : ""}/>
            <p class="field-err" id="amt-err"></p>
          </div>
          <div class="summary-line"><span>${t("bal.credited")}</span><span>${rp(amount())}</span></div>
          <div class="summary-line"><span>${t("co.fee")} QRIS</span><span>${rp(feeOf(amount()))}</span></div>
          ${s.qr ? `<div id="qris-slot"></div>` : `<button type="button" class="btn" data-topup>${t("bal.topup")} ${rp(amount())}</button>`}
        </div>
        <div class="card stack">
          <h2>${t("bal.history")}</h2>
          ${
            s.history.length
              ? s.history.map((h) => `<div class="summary-line"><span>${esc(h.note || h.type)}<br><span class="small muted">${when(h.at)}</span></span><span><strong>${h.amount > 0 ? "+" : "−"}${rp(Math.abs(h.amount))}</strong></span></div>`).join("")
              : `<p class="muted small">${t("bal.noHistory")}</p>`
          }
        </div>`
      const slot = root.querySelector("#qris-slot")
      if (slot) {
        s.qris?.stop()
        const value = amount()
        s.qris = QRIS.mount(slot, {
          create: () => Auth.topup(value),
          onPaid: async () => {
            s.qris = null
            s.qr = false
            await Auth.refresh()
            await loadWallet()
            render()
            UI.toast(t("toast.topup") + " " + rp(value))
          },
          onCancel: () => {
            s.qris = null
            s.qr = false
            render()
          },
        })
      }
    }

    root.addEventListener("change", (e) => {
      if (e.target.name === "amt") {
        s.amount = +e.target.value
        s.custom = ""
        cancelQr()
        render()
        root.querySelector(`input[value="${s.amount}"]`).focus()
      }
      if (e.target.id === "custom-amt") {
        s.custom = e.target.value
        cancelQr()
        render()
      }
    })
    root.addEventListener("click", async (e) => {
      if (e.target.closest("[data-logout]")) {
        cancelQr()
        await Auth.logout()
        return
      }
      if (e.target.closest("[data-topup]")) {
        if (amount() < s.min) {
          root.querySelector("#amt-err").textContent = t("bal.min")
          root.querySelector("#custom-amt").focus()
          return
        }
        s.qr = true
        render()
      }
    })
    document.addEventListener("langchange", () => !s.qris && render())
    Auth.onChange(() => !s.qris && render())
    root.innerHTML = `<p class="muted">…</p>`
    Auth.ready.then(async () => {
      if (Auth.user) await loadWallet()
      render()
    })
  }

  document.addEventListener("DOMContentLoaded", () => {
    initCheckout()
    initOrders()
    initBalance()
  })
})()
