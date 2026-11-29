;(function () {
  const KEY = "aoki.lang"
  let lang = localStorage.getItem(KEY) || "id"
  if (!window.STRINGS[lang]) lang = "id"

  function t(key, vars) {
    let s = window.STRINGS[lang][key] ?? window.STRINGS.id[key] ?? key
    if (vars) for (const k in vars) s = s.replace("{" + k + "}", vars[k])
    return s
  }

  function pick(obj) {
    if (obj == null || typeof obj === "string") return obj || ""
    return obj[lang] ?? obj.id
  }

  function rp(n) {
    return "Rp" + Math.round(n).toLocaleString(lang === "en" ? "en-US" : "id-ID")
  }

  function apply(root = document) {
    document.documentElement.lang = lang
    root.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.dataset.i18n)
    })
    root.querySelectorAll("[data-i18n-ph]").forEach((el) => {
      el.placeholder = t(el.dataset.i18nPh)
    })
    root.querySelectorAll("[data-i18n-label]").forEach((el) => {
      el.setAttribute("aria-label", t(el.dataset.i18nLabel))
    })
  }

  function setLang(next) {
    lang = next
    localStorage.setItem(KEY, lang)
    apply()
    document.dispatchEvent(new CustomEvent("langchange"))
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    )
  }

  window.I18N = {
    t,
    pick,
    rp,
    apply,
    esc,
    setLang,
    get lang() {
      return lang
    },
  }
})()
