;(function () {
  const { t, pick, rp, esc, apply } = window.I18N
  const { Cart, unitPrice, nextTier } = window.Shop
  const slug = new URLSearchParams(location.search).get("slug")
  const p = Shop.product(slug)
  const s = { qty: 1, variant: p && p.variants && p.variants.length ? p.variants[0].id : null }

  function render() {
    const root = document.getElementById("pd")
    if (!p) {
      root.innerHTML = `<p class="lead">${t("pd.notfound")}</p><p style="margin-top:1rem"><a class="btn" href="index.html#produk">${t("pd.back")}</a></p>`
      return
    }
    document.title = p.name + " · AOKI Market"
    const unit = unitPrice(p, s.qty, s.variant)
    const next = nextTier(p, s.qty)
    const hasVar = p.variants && p.variants.length
    const out = p.stock != null && p.stock <= 0
    root.innerHTML = `
      <a class="back-link" href="index.html#produk">← ${t("pd.back")}</a>
      <div class="pd-grid">
        <div class="pd-art" aria-hidden="true">${UI.logo()}</div>
        <div class="pd-info">
          <div class="card-top">${Catalog.stockBadge(p)}<span class="cat-label">${esc(Catalog.catLabel(p.category))}</span></div>
          <h1>${esc(p.name)}</h1>
          ${p.sample ? `<p class="notice">${t("catalog.sample")}</p>` : ""}
          <p class="lead">${esc(pick(p.desc))}</p>
          ${
            hasVar
              ? `<fieldset class="variants"><legend class="label">${t("modal.variant")}</legend>${p.variants
                  .map((v) => `<label class="variant"><input type="radio" name="variant" value="${v.id}" ${v.id === s.variant ? "checked" : ""}/><span>${esc(pick(v.label))}<strong>${rp(v.price)}</strong></span></label>`)
                  .join("")}</fieldset>`
              : `<div class="row-wrap">${Catalog.priceChip(p)}<span class="muted small">/ ${esc(pick(p.unit))}</span></div>
                 ${p.tiers && p.tiers.length ? `<div><p class="label" style="margin-bottom:.5rem">${t("pd.tiers")}</p>${Catalog.tierChips(p)}</div>` : ""}`
          }
          <div class="qty-row">
            <span class="label" id="pq-l">${t("modal.qty")}</span>
            <div class="stepper" role="group" aria-labelledby="pq-l">
              <button type="button" data-step="-1" aria-label="${t("modal.dec")}">−</button>
              <input type="number" min="1" value="${s.qty}" id="pd-qty" aria-labelledby="pq-l"/>
              <button type="button" data-step="1" aria-label="${t("modal.inc")}">+</button>
            </div>
          </div>
          ${!hasVar && p.tiers && p.tiers.length ? `<p class="hint">${next ? t("modal.more", { n: next.min - s.qty, p: rp(next.price) }) : t("modal.best")}</p>` : ""}
          <p class="running" aria-live="polite">${s.qty} × ${rp(unit)} = <strong>${rp(unit * s.qty)}</strong></p>
          <div class="row-wrap" style="gap:1rem">
            <button type="button" class="btn" data-add ${out ? "disabled" : ""}>${t("modal.add")}</button>
            <button type="button" class="btn btn-ghost" data-now ${out ? "disabled" : ""}>${t("modal.buynow")}</button>
          </div>
        </div>
      </div>`
  }

  function setQty(n, focusInput) {
    s.qty = Math.max(1, Math.min(p.stock || Infinity, n || 1))
    render()
    if (focusInput) document.getElementById("pd-qty").focus()
  }

  document.addEventListener("DOMContentLoaded", () => {
    render()
    const root = document.getElementById("pd")
    root.addEventListener("click", (e) => {
      const step = e.target.closest("[data-step]")
      if (step) {
        setQty(s.qty + +step.dataset.step)
        root.querySelector(`[data-step="${step.dataset.step}"]`).focus()
      }
      if (e.target.closest("[data-add]")) {
        Cart.add(p.slug, s.qty, s.variant)
        UI.toast(t("toast.added"))
      }
      if (e.target.closest("[data-now]")) {
        Cart.add(p.slug, s.qty, s.variant)
        location.href = "checkout.html"
      }
    })
    root.addEventListener("change", (e) => {
      if (e.target.id === "pd-qty") setQty(parseInt(e.target.value, 10), true)
      if (e.target.name === "variant") {
        s.variant = e.target.value
        render()
        root.querySelector(`input[value="${s.variant}"]`).focus()
      }
    })
    document.addEventListener("langchange", render)
  })
})()
