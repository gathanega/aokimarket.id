;(function () {
  const { t } = window.I18N
  const listeners = []

  async function call(url, body) {
    if (location.protocol === "file:") throw new Error(t("qris.offline") + " → http://localhost:8080")
    let res
    try {
      res = await fetch(url, body === undefined ? { credentials: "same-origin" } : { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    } catch {
      throw new Error(t("qris.offline"))
    }
    const json = await res.json().catch(() => ({}))
    if (!res.ok || !json.success) throw Object.assign(new Error(json.error || t("auth.failed")), { status: res.status })
    return json.data
  }

  const Auth = {
    user: null,
    ready: null,
    onChange(fn) {
      listeners.push(fn)
    },
    set(user) {
      Auth.user = user
      paintHeader()
      listeners.forEach((fn) => fn(user))
      return user
    },
    async refresh() {
      try {
        return Auth.set(await call("/api/auth/me"))
      } catch {
        return Auth.set(null)
      }
    },
    login: async (email, password) => Auth.set(await call("/api/auth/login", { email, password })),
    register: async (name, email, password) => Auth.set(await call("/api/auth/register", { name, email, password })),
    async logout() {
      await call("/api/auth/logout", {}).catch(() => {})
      Auth.set(null)
    },
    wallet: () => call("/api/wallet"),
    async pay(amount, orderId, description) {
      return Auth.set(await call("/api/wallet/pay", { amount, orderId, description }))
    },
    topup: (amount) => call("/api/wallet/topup", { amount }),
    call,
  }

  function paintHeader() {
    const base = document.body?.dataset.base || ""
    document.querySelectorAll("a[data-auth-link], a[href$='signin.html']").forEach((a) => {
      a.dataset.authLink = ""
      a.removeAttribute("data-i18n")
      if (Auth.user) {
        a.textContent = Auth.user.name.split(" ")[0]
        a.href = base + "saldo.html"
        a.title = Auth.user.email
      } else {
        a.textContent = t("nav.signin")
        a.href = base + "signin.html"
        a.removeAttribute("title")
      }
    })
  }

  document.addEventListener("langchange", paintHeader)
  window.Auth = Auth
  Auth.ready = new Promise((resolve) => document.addEventListener("DOMContentLoaded", () => Auth.refresh().then(resolve)))
})()
