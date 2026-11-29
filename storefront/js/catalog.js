;(function () {
  const { t, pick, rp, esc, apply } = window.I18N
  const { Cart, unitPrice, nextTier, minPrice } = window.Shop
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
  const state = { cat: "all", q: "", sort: "default" }

  function catLabel(id) {
    const c = window.CATEGORIES.find((x) => x.id === id)
    return c ? pick(c.label) : id
  }

  function stockBadge(p) {
    if (p.stock == null) return ""
    if (p.stock <= 0) return `<span class="badge badge-out">${t("catalog.out")}</span>`
    return `<span class="badge"><span class="badge-dot" aria-hidden="true"></span>${p.stock.toLocaleString()} ${t("catalog.left")}</span>`
  }

  function tierChips(p) {
    if (!p.tiers || !p.tiers.length) return ""
    return `<ul class="tiers" aria-label="${t("pd.tiers")}">${p.tiers
      .map((x) => `<li class="tier"><span>${x.min}+</span>${rp(x.price)}</li>`)
      .join("")}</ul>`
  }

  function priceChip(p) {
    const hasVar = p.variants && p.variants.length
    const old = p.oldPrice ? `<s class="old">${rp(p.oldPrice)}</s>` : ""
    const from = hasVar ? `<span class="from">${t("catalog.from")}</span> ` : ""
    return `<span class="price ${p.oldPrice ? "price-sale" : ""}">${old}${from}${rp(hasVar ? minPrice(p) : p.price)}</span>`
  }

  function card(p) {
    const out = p.stock != null && p.stock <= 0
    return `
    <article class="card product-card">
      <div class="card-top">
        ${stockBadge(p)}
        <span class="cat-label">${esc(catLabel(p.category))}</span>
      </div>
      <h3 class="product-name"><a href="produk.html?slug=${encodeURIComponent(p.slug)}">${esc(p.name)}</a></h3>
      <p class="muted product-desc">${esc(pick(p.desc))}</p>
      ${tierChips(p)}
      <div class="card-bottom">
        <div>${priceChip(p)}<span class="unit muted small">/ ${esc(pick(p.unit))}</span></div>
        <button type="button" class="btn btn-sm" data-buy="${esc(p.slug)}" ${out ? "disabled" : ""}>${out ? t("catalog.out") : t("catalog.buy")}</button>
      </div>
      ${p.sample ? `<span class="sample-tag">${t("catalog.sample")}</span>` : ""}
    </article>`
  }

  function soonCard(c) {
    return `
    <article class="card soon-card">
      <span class="cat-label">${esc(pick(c.label))}</span>
      <h3 class="product-name">${t("catalog.soon")}</h3>
      <p class="muted">${t("catalog.soonText")}</p>
    </article>`
  }

  function renderChips() {
    const box = document.getElementById("cat-chips")
    const cats = [{ id: "all", label: { id: t("catalog.all"), en: t("catalog.all") } }, ...window.CATEGORIES]
    box.innerHTML = cats
      .map((c) => `<button type="button" class="chip" aria-pressed="${state.cat === c.id}" data-cat="${c.id}">${esc(pick(c.label))}</button>`)
      .join("")
  }

  function filtered() {
    const q = state.q.trim().toLowerCase()
    let list = window.PRODUCTS.filter((p) => {
      if (state.cat !== "all" && p.category !== state.cat) return false
      if (!q) return true
      return (p.name + " " + pick(p.desc) + " " + catLabel(p.category)).toLowerCase().includes(q)
    })
    if (state.sort === "asc") list = [...list].sort((a, b) => minPrice(a) - minPrice(b))
    if (state.sort === "desc") list = [...list].sort((a, b) => minPrice(b) - minPrice(a))
    return list
  }

  function renderGrid(animate) {
    const grid = document.getElementById("product-grid")
    const draw = () => {
      const list = filtered()
      const soon = state.q
        ? []
        : window.CATEGORIES.filter((c) => c.soon && (state.cat === "all" || state.cat === c.id) && !window.PRODUCTS.some((p) => p.category === c.id))
      grid.innerHTML =
        list.map(card).join("") + soon.map(soonCard).join("") ||
        `<p class="muted empty">${t("catalog.empty")}</p>`
      grid.classList.remove("swap")
    }
    if (animate && !reduce.matches) {
      grid.classList.add("swap")
      setTimeout(draw, 140)
    } else draw()
  }

  /* ---------- modal beli ---------- */
  let current = null
  function modalRender() {
    const m = document.getElementById("buy-modal")
    const { p, qty, variant } = current
    const unit = unitPrice(p, qty, variant)
    const next = nextTier(p, qty)
    const hasVar = p.variants && p.variants.length
    m.querySelector(".modal-body").innerHTML = `
      <div class="card-top">${stockBadge(p)}<span class="cat-label">${esc(catLabel(p.category))}</span></div>
      <h2 class="modal-title" id="buy-title">${esc(p.name)}</h2>
      <p class="muted">${esc(pick(p.desc))}</p>
      ${
        hasVar
          ? `<fieldset class="variants"><legend class="label">${t("modal.variant")}</legend>${p.variants
              .map(
                (v) => `<label class="variant"><input type="radio" name="variant" value="${v.id}" ${v.id === variant ? "checked" : ""}/><span>${esc(pick(v.label))}<strong>${rp(v.price)}</strong></span></label>`,
              )
              .join("")}</fieldset>`
          : `<div class="row-wrap">${priceChip(p)}${tierChips(p)}</div>`
      }
      <div class="qty-row">
        <span class="label" id="qty-l">${t("modal.qty")}</span>
        <div class="stepper" role="group" aria-labelledby="qty-l">
          <button type="button" data-step="-1" aria-label="${t("modal.dec")}">−</button>
          <input type="number" min="1" ${p.stock ? `max="${p.stock}"` : ""} value="${qty}" id="modal-qty" aria-labelledby="qty-l"/>
          <button type="button" data-step="1" aria-label="${t("modal.inc")}">+</button>
        </div>
      </div>
      ${
        hasVar || !(p.tiers && p.tiers.length)
          ? ""
          : `<p class="hint">${next ? t("modal.more", { n: next.min - qty, p: rp(next.price) }) : t("modal.best")}</p>`
      }
      <p class="running" aria-live="polite">${qty} × ${rp(unit)} = <strong>${rp(unit * qty)}</strong></p>`
  }

  function openModal(slug) {
    const p = Shop.product(slug)
    if (!p) return
    current = { p, qty: 1, variant: p.variants && p.variants.length ? p.variants[0].id : null }
    const m = document.getElementById("buy-modal")
    modalRender()
    m.showModal()
    m.querySelector("#modal-qty").focus()
  }

  function setQty(n) {
    const max = current.p.stock || Infinity
    current.qty = Math.max(1, Math.min(max, n || 1))
    modalRender()
  }

  function bindModal() {
    const m = document.getElementById("buy-modal")
    m.addEventListener("click", (e) => {
      if (e.target === m) m.close()
      const step = e.target.closest("[data-step]")
      if (step) setQty(current.qty + +step.dataset.step)
      if (e.target.closest("[data-modal-close]")) m.close()
      const act = e.target.closest("[data-modal-act]")
      if (act) {
        Cart.add(current.p.slug, current.qty, current.variant)
        m.close()
        if (act.dataset.modalAct === "now") location.href = "checkout.html"
        else UI.toast(t("toast.added"))
      }
    })
    m.addEventListener("change", (e) => {
      if (e.target.id === "modal-qty") setQty(parseInt(e.target.value, 10))
      if (e.target.name === "variant") {
        current.variant = e.target.value
        modalRender()
        m.querySelector(`input[value="${current.variant}"]`).focus()
      }
    })
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!document.getElementById("product-grid")) return
    renderChips()
    renderGrid()
    bindModal()
    document.getElementById("cat-chips").addEventListener("click", (e) => {
      const b = e.target.closest("[data-cat]")
      if (!b) return
      state.cat = b.dataset.cat
      renderChips()
      renderGrid(true)
    })
    let tm
    document.getElementById("search").addEventListener("input", (e) => {
      state.q = e.target.value
      clearTimeout(tm)
      tm = setTimeout(() => renderGrid(true), 120)
    })
    document.getElementById("sort").addEventListener("change", (e) => {
      state.sort = e.target.value
      renderGrid(true)
    })
    document.getElementById("product-grid").addEventListener("click", (e) => {
      const b = e.target.closest("[data-buy]")
      if (b) openModal(b.dataset.buy)
    })
    document.addEventListener("langchange", () => {
      renderChips()
      renderGrid()
      if (current && document.getElementById("buy-modal").open) modalRender()
    })
  })

  window.Catalog = { card, stockBadge, tierChips, priceChip, catLabel }
})()
