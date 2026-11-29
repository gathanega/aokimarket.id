;(function () {
  const { t, pick, rp, esc } = window.I18N
  const CART_KEY = "aoki.cart"
  const ORDERS_KEY = "aoki.orders"

  const read = (k, d) => {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d
    } catch {
      return d
    }
  }
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v))

  function product(slug) {
    return window.PRODUCTS.find((p) => p.slug === slug)
  }

  function unitPrice(p, qty, variantId) {
    if (p.variants && p.variants.length) {
      const v = p.variants.find((x) => x.id === variantId) || p.variants[0]
      return v.price
    }
    let price = p.price
    for (const tier of p.tiers || []) if (qty >= tier.min) price = tier.price
    return price
  }

  function nextTier(p, qty) {
    if (p.variants && p.variants.length) return null
    return (p.tiers || []).find((tier) => tier.min > qty) || null
  }

  function minPrice(p) {
    const list = [p.price]
    ;(p.tiers || []).forEach((x) => list.push(x.price))
    ;(p.variants || []).forEach((x) => list.push(x.price))
    return Math.min(...list)
  }

  function variantLabel(p, variantId) {
    const v = (p.variants || []).find((x) => x.id === variantId)
    return v ? pick(v.label) : ""
  }

  /* ---------- keranjang ---------- */
  const listeners = []
  const Cart = {
    items() {
      return read(CART_KEY, []).filter((i) => product(i.slug))
    },
    save(items) {
      write(CART_KEY, items)
      listeners.forEach((fn) => fn())
    },
    onChange(fn) {
      listeners.push(fn)
    },
    add(slug, qty, variant) {
      const p = product(slug)
      const items = Cart.items()
      const found = items.find((i) => i.slug === slug && i.variant === (variant || null))
      const max = p.stock ?? Infinity
      if (found) found.qty = Math.min(max, found.qty + qty)
      else items.push({ slug, variant: variant || null, qty: Math.min(max, qty) })
      Cart.save(items)
    },
    setQty(index, qty) {
      const items = Cart.items()
      if (!items[index]) return
      const max = product(items[index].slug).stock ?? Infinity
      items[index].qty = Math.max(1, Math.min(max, qty))
      Cart.save(items)
    },
    remove(index) {
      const items = Cart.items()
      items.splice(index, 1)
      Cart.save(items)
    },
    clear() {
      Cart.save([])
    },
    lines() {
      return Cart.items().map((i) => {
        const p = product(i.slug)
        const unit = unitPrice(p, i.qty, i.variant)
        return { ...i, product: p, unit, total: unit * i.qty }
      })
    },
    count() {
      return Cart.items().reduce((s, i) => s + i.qty, 0)
    },
    total() {
      return Cart.lines().reduce((s, l) => s + l.total, 0)
    },
  }

  /* ---------- saldo (di server, lewat Auth) & pesanan ---------- */
  const Wallet = {
    get: () => window.Auth?.user?.balance ?? 0,
  }

  const Orders = {
    all: () => read(ORDERS_KEY, []),
    add(order) {
      const list = Orders.all()
      list.unshift(order)
      write(ORDERS_KEY, list)
    },
    fileText(o) {
      const lines = [
        "AOKI Market - " + o.id,
        new Date(o.date).toISOString(),
        "Discord: " + o.discord,
        "",
        ...o.lines.map(
          (l) => `${l.qty} x ${l.name}${l.variant ? " (" + l.variant + ")" : ""} @ ${l.unit}`,
        ),
        "",
        "Total: " + o.total,
        "",
        "CONTOH: isi produk asli dikirim oleh backend setelah gateway tersambung.",
      ]
      return lines.join("\r\n")
    },
    download(o) {
      const blob = new Blob([Orders.fileText(o)], { type: "text/plain" })
      const a = document.createElement("a")
      a.href = URL.createObjectURL(blob)
      a.download = o.file
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      window.UI && UI.toast(t("toast.download"))
    },
  }

  /* ---------- drawer ---------- */
  function renderDrawer() {
    const body = document.getElementById("cart-body")
    const foot = document.getElementById("cart-foot")
    if (!body) return
    const lines = Cart.lines()
    document.querySelectorAll("[data-cart-count]").forEach((el) => {
      const n = Cart.count()
      el.textContent = n
      el.hidden = n === 0
    })
    if (!lines.length) {
      body.innerHTML = `<p class="muted cart-empty">${t("cart.empty")}</p>`
      foot.hidden = true
      return
    }
    foot.hidden = false
    body.innerHTML = lines
      .map(
        (l, i) => `
      <div class="cart-line">
        <div>
          <p class="cart-name">${esc(l.product.name)}</p>
          <p class="muted small">${l.variant ? esc(variantLabel(l.product, l.variant)) + " · " : ""}${rp(l.unit)} / item</p>
        </div>
        <div class="cart-line-right">
          <div class="stepper sm">
            <button type="button" data-cart-dec="${i}" aria-label="${t("modal.dec")}">−</button>
            <input type="number" min="1" value="${l.qty}" data-cart-qty="${i}" aria-label="${t("modal.qty")}" />
            <button type="button" data-cart-inc="${i}" aria-label="${t("modal.inc")}">+</button>
          </div>
          <p class="cart-price">${rp(l.total)}</p>
          <button type="button" class="link-btn" data-cart-remove="${i}">${t("cart.remove")}</button>
        </div>
      </div>`,
      )
      .join("")
    document.getElementById("cart-total").textContent = rp(Cart.total())
  }

  let lastFocus = null
  function openDrawer() {
    const d = document.getElementById("cart-drawer")
    lastFocus = document.activeElement
    renderDrawer()
    d.hidden = false
    requestAnimationFrame(() => d.classList.add("open"))
    document.body.classList.add("no-scroll")
    d.querySelector(".drawer-close").focus()
  }
  function closeDrawer() {
    const d = document.getElementById("cart-drawer")
    if (!d || d.hidden) return
    d.classList.remove("open")
    document.body.classList.remove("no-scroll")
    const done = () => (d.hidden = true)
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ? done() : setTimeout(done, 220)
    lastFocus && lastFocus.focus()
  }

  function bindDrawer() {
    document.addEventListener("click", (e) => {
      const el = e.target.closest("[data-cart-open],[data-cart-close],[data-cart-inc],[data-cart-dec],[data-cart-remove]")
      if (!el) return
      const items = Cart.items()
      if (el.matches("[data-cart-open]")) openDrawer()
      else if (el.matches("[data-cart-close]")) closeDrawer()
      else if (el.dataset.cartInc != null) Cart.setQty(+el.dataset.cartInc, items[+el.dataset.cartInc].qty + 1)
      else if (el.dataset.cartDec != null) Cart.setQty(+el.dataset.cartDec, items[+el.dataset.cartDec].qty - 1)
      else if (el.dataset.cartRemove != null) {
        Cart.remove(+el.dataset.cartRemove)
        UI.toast(t("toast.removed"))
      }
    })
    document.addEventListener("change", (e) => {
      if (e.target.dataset.cartQty != null) Cart.setQty(+e.target.dataset.cartQty, parseInt(e.target.value, 10) || 1)
    })
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeDrawer()
    })
    Cart.onChange(renderDrawer)
    document.addEventListener("langchange", renderDrawer)
    window.addEventListener("storage", renderDrawer)
    renderDrawer()
  }

  window.Shop = { product, unitPrice, nextTier, minPrice, variantLabel, Cart, Wallet, Orders, openDrawer, closeDrawer, bindDrawer, renderDrawer }
})()
