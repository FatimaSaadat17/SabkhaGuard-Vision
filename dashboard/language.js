// Runs before first paint on all three pages. Explicit links take precedence
// over the saved choice, including when the site is served under /dashboard/.
(() => {
  const key = "sabkha.language";
  const root = document.documentElement;
  const requested = new URL(location.href).searchParams.get("lang");
  const valid = lang => lang === "ar" || lang === "en";
  function preference() {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function set(lang, updateUrl = false) {
    if (!valid(lang)) return;
    root.lang = lang;
    root.dir = lang === "ar" ? "rtl" : "ltr";
    try { localStorage.setItem(key, lang); } catch { /* Private storage may be unavailable. */ }
    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.set("lang", lang);
      history.replaceState(history.state, "", url);
    }
    window.dispatchEvent(new Event("sabkha:language"));
  }
  const saved = preference();
  set(valid(requested) ? requested : valid(saved) ? saved : "en");
  window.sabkhaLanguage = { set };
  function updateIllustrations() {
    for (const element of document.querySelectorAll("[data-src-ar]")) {
      const attr = element.tagName === "IMG" ? "src" : "href";
      element.dataset.srcEn ??= element.getAttribute(attr);
      element.setAttribute(attr, root.lang === "ar" ? element.dataset.srcAr : element.dataset.srcEn);
    }
  }
  document.addEventListener("DOMContentLoaded", updateIllustrations, {once:true});
  addEventListener("sabkha:language", updateIllustrations);
  addEventListener("pageshow", event => {
    const lang = preference();
    if (event.persisted && valid(lang) && root.lang !== lang) set(lang, true);
  });
  // Carry the choice between HTML pages even if persistent storage is disabled.
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href]");
    if (!link || link.hasAttribute("download") || link.getAttribute("href").startsWith("#")) return;
    const url = new URL(link.href);
    if (url.origin !== location.origin || !/(?:\/|\.html)$/.test(url.pathname) || link.hasAttribute("hreflang")) return;
    url.searchParams.set("lang", root.lang);
    link.href = url.href;
  }, true);
})();
