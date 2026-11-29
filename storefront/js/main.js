;(function () {
  const { t, apply, setLang } = window.I18N
  const base = document.body.dataset.base || ""
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")

  /* Logo: digambar ulang dari logo referensi pemilik. Ganti path ini jika file SVG asli tersedia. */
  const LOGO_PATH =
    "M80 0 L101 34 L90 34 L160 184 L114 184 C110 164 101 150 88 145 L88 134 L95 134 L80 104 L65 134 L72 134 L72 145 C59 150 50 164 46 184 L0 184 L70 34 L59 34 Z"
  function logo(cls = "") {
    return `<svg class="${cls}" viewBox="0 0 160 184" aria-hidden="true" focusable="false"><path d="${LOGO_PATH}" fill="currentColor"/></svg>`
  }

  /* ---------- toast ---------- */
  function toast(msg) {
    const box = document.getElementById("toasts")
    if (!box) return
    const el = document.createElement("div")
    el.className = "toast"
    el.setAttribute("role", "status")
    el.textContent = msg
    box.appendChild(el)
    requestAnimationFrame(() => el.classList.add("show"))
    setTimeout(() => {
      el.classList.remove("show")
      setTimeout(() => el.remove(), 250)
    }, 2200)
  }

  /* ---------- tema ---------- */
  function setTheme(next) {
    document.documentElement.dataset.theme = next
    localStorage.setItem("aoki.theme", next)
  }

  /* ---------- header / footer / drawer ---------- */
  function header() {
    return `
    <a class="skip" href="#main" data-i18n="nav.skip"></a>
    <div class="wrap header-inner">
      <a class="brand" href="${base}index.html" aria-label="AOKI Market">
        ${logo("brand-mark")}<span class="brand-name">AOKI<span class="brand-sub">market</span></span>
      </a>
      <nav class="nav" aria-label="Utama">
        <a href="${base}index.html#produk" data-i18n="nav.products"></a>
        <a href="${base}index.html#cara-kerja" data-i18n="nav.how"></a>
        <a href="${base}orders.html" data-i18n="nav.orders"></a>
        <a href="${base}saldo.html" data-i18n="nav.balance"></a>
      </nav>
      <div class="header-actions">
        <button type="button" class="icon-btn" id="lang-btn" data-i18n-label="nav.lang"><span id="lang-label"></span></button>
        <button type="button" class="icon-btn" id="theme-btn" data-i18n-label="nav.theme">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>
        </button>
        <button type="button" class="icon-btn cart-btn" data-cart-open data-i18n-label="nav.cart">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h2.5l2.2 11h10.6L20.5 7H7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/><circle cx="9" cy="20" r="1.6" fill="currentColor"/><circle cx="17" cy="20" r="1.6" fill="currentColor"/></svg>
          <span class="cart-count" data-cart-count hidden>0</span>
        </button>
        <a class="btn btn-sm" href="${base}signin.html" data-i18n="nav.signin"></a>
      </div>
    </div>`
  }

  function contactLinks() {
    const c = window.STORE_CONTACT
    const out = []
    if (c.discord) out.push(`<a href="${c.discord}" target="_blank" rel="noopener">Discord</a>`)
    if (c.whatsapp) out.push(`<a href="https://wa.me/${c.whatsapp}" target="_blank" rel="noopener">WhatsApp</a>`)
    if (c.email) out.push(`<a href="mailto:${c.email}">${c.email}</a>`)
    return out.map((x) => `<li>${x}</li>`).join("")
  }

  function footer() {
    return `
    <div class="wrap footer-grid">
      <div>
        <a class="brand" href="${base}index.html">${logo("brand-mark")}<span class="brand-name">AOKI<span class="brand-sub">market</span></span></a>
        <p class="muted footer-tag" data-i18n="footer.tag"></p>
      </div>
      <div>
        <h2 class="footer-h" data-i18n="footer.store"></h2>
        <ul>
          <li><a href="${base}index.html#produk" data-i18n="nav.products"></a></li>
          <li><a href="${base}index.html#cara-kerja" data-i18n="nav.how"></a></li>
          <li><a href="${base}index.html#faq" data-i18n="faq.title"></a></li>
        </ul>
      </div>
      <div>
        <h2 class="footer-h" data-i18n="footer.account"></h2>
        <ul>
          <li><a href="${base}signin.html" data-i18n="nav.signin"></a></li>
          <li><a href="${base}orders.html" data-i18n="nav.orders"></a></li>
          <li><a href="${base}saldo.html" data-i18n="nav.balance"></a></li>
          <li><a href="${base}info/contact.html" data-i18n="footer.contact"></a></li>
          ${contactLinks()}
        </ul>
      </div>
      <div>
        <h2 class="footer-h" data-i18n="footer.legal"></h2>
        <ul>
          <li><a href="${base}info/terms.html" data-i18n="footer.terms"></a></li>
          <li><a href="${base}info/refund.html" data-i18n="footer.refund"></a></li>
          <li><a href="${base}info/privacy.html" data-i18n="footer.privacy"></a></li>
        </ul>
      </div>
    </div>
    <div class="wrap footer-bottom">
      <span>© ${new Date().getFullYear()} AOKI Market · aokimarket.id</span>
      <span data-i18n="footer.rights"></span>
    </div>`
  }

  function drawer() {
    return `
    <div class="drawer" id="cart-drawer" hidden>
      <div class="drawer-backdrop" data-cart-close></div>
      <aside class="drawer-panel" role="dialog" aria-modal="true" aria-labelledby="cart-h">
        <div class="drawer-head">
          <h2 id="cart-h" data-i18n="cart.title"></h2>
          <button type="button" class="icon-btn drawer-close" data-cart-close data-i18n-label="modal.close">✕</button>
        </div>
        <div class="drawer-body" id="cart-body"></div>
        <div class="drawer-foot" id="cart-foot" hidden>
          <div class="row-between"><span data-i18n="cart.total"></span><strong id="cart-total"></strong></div>
          <a class="btn btn-block" href="${base}checkout.html" data-i18n="cart.pay"></a>
          <button type="button" class="btn btn-ghost btn-block" data-cart-close data-i18n="cart.continue"></button>
        </div>
      </aside>
    </div>
    <div class="toasts" id="toasts" aria-live="polite"></div>`
  }

  function mountLayout() {
    const h = document.getElementById("site-header")
    const f = document.getElementById("site-footer")
    if (h) h.innerHTML = header()
    if (f) f.innerHTML = footer()
    document.body.insertAdjacentHTML("beforeend", drawer())
    document.querySelectorAll("[data-logo]").forEach((el) => (el.innerHTML = logo(el.dataset.logo)))

    const langLabel = () => (document.getElementById("lang-label").textContent = I18N.lang === "id" ? "EN" : "ID")
    document.getElementById("lang-btn")?.addEventListener("click", () => {
      setLang(I18N.lang === "id" ? "en" : "id")
      langLabel()
      toast(t("toast.lang"))
    })
    document.getElementById("theme-btn")?.addEventListener("click", () => {
      setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark")
      toast(t("toast.theme"))
    })
    if (h) {
      langLabel()
      const here = location.pathname.split("/").pop() || "index.html"
      h.querySelectorAll(".nav a").forEach((a) => {
        if (a.getAttribute("href").endsWith(here) && here !== "index.html") a.setAttribute("aria-current", "page")
      })
    }
    Shop.bindDrawer()
  }

  /* ---------- hero: lensa invert mengikuti kursor ---------- */
  function initHero() {
    const stage = document.getElementById("hero-stage")
    if (!stage) return
    const lens = stage.querySelector(".hero-lens")
    const hint = document.getElementById("hero-hint")
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)")
    const setHint = () => hint && (hint.textContent = t(fine.matches ? "hero.hint" : "hero.hintTouch"))
    setHint()
    document.addEventListener("langchange", setHint)

    let x = 0, y = 0, tx = 0, ty = 0, raf = 0
    const loop = () => {
      x += (tx - x) * (reduce.matches ? 1 : 0.2)
      y += (ty - y) * (reduce.matches ? 1 : 0.2)
      lens.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.5 ? requestAnimationFrame(loop) : 0
    }
    stage.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse") return
      const r = stage.getBoundingClientRect()
      tx = e.clientX - r.left
      ty = e.clientY - r.top
      if (!stage.classList.contains("lens-on")) {
        x = tx
        y = ty
        stage.classList.add("lens-on")
      }
      if (!raf) raf = requestAnimationFrame(loop)
    })
    stage.addEventListener("pointerleave", () => stage.classList.remove("lens-on"))

    const flip = () => stage.classList.toggle("inverted")
    stage.addEventListener("click", (e) => {
      if (e.pointerType !== "mouse") flip()
    })
    stage.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault()
        flip()
      }
    })

    if (!fine.matches && "IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        ([en]) => stage.classList.toggle("inverted", en.intersectionRatio < 0.6 && en.intersectionRatio > 0),
        { threshold: [0, 0.6, 1] },
      )
      io.observe(stage)
    }
    const ready = () => document.querySelector(".hero")?.classList.add("ready")
    requestAnimationFrame(ready)
    setTimeout(ready, 100)
  }

  /* ---------- marquee ---------- */
  function initMarquee() {
    const track = document.getElementById("marquee-track")
    if (!track) return
    const render = () => {
      const words = window.CATEGORIES.map((c) => I18N.pick(c.label)).concat(["QRIS", "Discord DM", ".txt"])
      const group = words.map((w) => `<span>${I18N.esc(w)}</span><span class="marquee-dot" aria-hidden="true">✦</span>`).join("")
      track.innerHTML = `<div class="marquee-group">${group}</div><div class="marquee-group" aria-hidden="true">${group}</div>`
    }
    render()
    document.addEventListener("langchange", render)
  }

  /* ---------- statistik (hanya dari data nyata) ---------- */
  function initStats() {
    const sec = document.getElementById("stats")
    if (!sec) return
    const s = window.STORE_STATS
    const keys = ["orders", "buyers", "items"].filter((k) => typeof s[k] === "number")
    if (!keys.length) return
    sec.hidden = false
    sec.querySelector(".stats-row").innerHTML = keys
      .map((k) => `<div class="stat"><span class="stat-num" data-to="${s[k]}">0</span><span class="stat-label" data-i18n="stats.${k}"></span></div>`)
      .join("")
    apply(sec)
    const run = (el) => {
      const to = +el.dataset.to
      const fmt = (n) => Math.round(n).toLocaleString(I18N.lang === "en" ? "en-US" : "id-ID")
      if (reduce.matches) return (el.textContent = fmt(to))
      const start = performance.now()
      const step = (now) => {
        const p = Math.min(1, (now - start) / 1200)
        el.textContent = fmt(to * (1 - Math.pow(1 - p, 3)))
        if (p < 1) requestAnimationFrame(step)
      }
      requestAnimationFrame(step)
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) {
          run(en.target)
          io.unobserve(en.target)
        }
      })
    })
    sec.querySelectorAll(".stat-num").forEach((el) => io.observe(el))
  }

  /* ---------- tombol bantuan ---------- */
  function initHelp() {
    document.querySelectorAll("[data-help]").forEach((box) => {
      const c = window.STORE_CONTACT
      const btns = []
      if (c.discord) btns.push(`<a class="btn btn-invert" href="${c.discord}" target="_blank" rel="noopener" data-i18n="help.discord"></a>`)
      if (c.whatsapp) btns.push(`<a class="btn btn-invert-ghost" href="https://wa.me/${c.whatsapp}" target="_blank" rel="noopener" data-i18n="help.wa"></a>`)
      if (c.email) btns.push(`<a class="btn btn-invert-ghost" href="mailto:${c.email}" data-i18n="help.email"></a>`)
      box.innerHTML = btns.length ? btns.join("") : `<p class="small" data-i18n="help.none"></p>`
      apply(box)
    })
    document.querySelectorAll("[data-discord-banner]").forEach((el) => {
      if (!window.STORE_CONTACT.discord) el.hidden = true
      else el.querySelector("a").href = window.STORE_CONTACT.discord
    })
  }

  window.UI = { toast, logo, base }

  document.addEventListener("DOMContentLoaded", () => {
    mountLayout()
    initHero()
    initMarquee()
    initStats()
    initHelp()
    apply()
  })
})()
