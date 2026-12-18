// Keep model data, HTML elements and form values intact. The English text
// is the key. Newly rendered map, calculator and walkthrough labels use the
// same catalogue as static UI. Only plain text and accessible names change.
(() => {
  const ar = window.sabkhaArabic;
  const root = document.documentElement;
  const arabic = () => root.lang === "ar";
  const normalize = value => value.trim().replace(/\s+/g, " ");
  const templates = Object.keys(ar).filter(key => key.includes("{0}"))
    .map(key => ({ parts: key.split(/\{\d+\}/), translation: ar[key] }))
    .sort((a,b) => b.parts.join("").length - a.parts.join("").length);

  // Match literal separators rather than interpolating data into a RegExp.
  function fields(text, parts) {
    if (!text.startsWith(parts[0]) || !text.endsWith(parts.at(-1))) return null;
    const values = [];
    let start = parts[0].length;
    for (let i = 1; i < parts.length; i++) {
      const stop = i === parts.length - 1 ? text.length - parts[i].length : text.indexOf(parts[i], start);
      if (stop < start) return null;
      values.push(text.slice(start, stop));
      start = stop + parts[i].length;
    }
    return values;
  }

  function lookup(value, depth = 0) {
    if (Object.hasOwn(ar, value)) return ar[value];
    if (depth > 4 || !/[a-z]/i.test(value)) return value;
    // Both the WebGL scene and the text walkthrough number their steps.
    const step = value.match(/^([1-8]) ([A-Z][a-z ]+)$/);
    if (step && Object.hasOwn(ar, step[2])) return step[1] + " · " + ar[step[2]];
    for (const {parts, translation} of templates) {
      if (parts.length === 3 && !parts[0] && !parts[2] && parts[1] === " of " && !/^[\d,]+ of [\d,]+$/.test(value)) continue;
      const values = fields(value, parts);
      if (!values) continue;
      return translation.replace(/\{(\d+)\}/g, (_, i) => lookup(values[i].trim(), depth + 1));
    }
    return value;
  }
  function text(source) {
    if (!arabic() || typeof source !== "string") return source;
    const key = normalize(source);
    const translated = lookup(key);
    return translated === key ? source : source.replace(source.trim(), () => translated);
  }
  window.sabkhaLocale = { text };

  const memory = new WeakMap();
  const attributes = ["title", "aria-label", "aria-valuetext", "placeholder", "alt"];
  const skip = "script,style,noscript,textarea,[data-original],.maplibregl-ctrl-attrib-inner";
  function localize(node, name, current) {
    if (!current) return;
    const saved = memory.get(node)?.[name];
    const source = saved?.translated === current ? saved.source : current;
    const translated = arabic() && name === "data" && node.parentElement.dataset?.ar || text(source);
    if (translated === current) return;
    if (!memory.has(node)) memory.set(node, {});
    memory.get(node)[name] = {source, translated};
    if (name === "data") node.data = translated;
    else node.setAttribute(name, translated);
  }
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.parentElement && !node.parentElement.closest(skip)) localize(node, "data", node.data);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE || node.matches(skip)) return;
    for (const name of attributes) {
      if (node.hasAttribute(name)) localize(node, name, node.getAttribute(name));
    }
    for (const child of node.childNodes) visit(child);
  }

  const updates = new MutationObserver(records => {
    for (const record of records) {
      if (!record.target.isConnected) continue;
      if (record.type === "attributes") {
        localize(record.target, record.attributeName, record.target.getAttribute(record.attributeName));
      } else if (record.type === "characterData") visit(record.target);
      else for (const node of record.addedNodes) if (node.isConnected) visit(node);
    }
  });

  function update() {
    updates.disconnect();
    const toggle = document.getElementById("language");
    toggle.textContent = arabic() ? "English" : "العربية";
    toggle.lang = arabic() ? "en" : "ar";
    visit(document.body);
    const crumb = document.querySelector("[data-page]:not([hidden]) .breadcrumb span");
    document.title = crumb ? crumb.textContent + " · SabkhaGuard" : text(title);
    if (arabic()) updates.observe(document.body, {
      subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:attributes
    });
  }
  const title = document.querySelector(".site-header") ? "SabkhaGuard · Sustainable farming in Liwa" : document.title;
  document.getElementById("language").addEventListener("click", () => {
    window.sabkhaLanguage.set(arabic() ? "en" : "ar", true);
    window.dispatchEvent(new Event("resize"));
  });
  window.addEventListener("sabkha:language", update);
  document.addEventListener("DOMContentLoaded", update, {once:true});
})();
