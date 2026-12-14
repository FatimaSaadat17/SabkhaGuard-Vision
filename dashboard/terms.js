"use strict";

// Plain-language tips for jargon. The first use in each section gets a dotted underline;
// hover, tap or keyboard focus shows one line of explanation.
(() => {
  const terms = {
    "dS/m": "Unit for how salty water or soil is. Higher means saltier.",
    "macro F1": "A score that counts the rare high-salt squares as much as the common low ones.",
    "U-Net": "A type of AI model that labels each small square of a satellite image.",
    EAD: "Environment Agency – Abu Dhabi.",
    ADAFSA: "Abu Dhabi Agriculture and Food Safety Authority.",
    "Ma Hawa": "A company whose machines make water from the air.",
  };
  const pattern = new RegExp(`\\b(${Object.keys(terms).join("|")})(?![\\w-])`);
  const skip = "a, button, label, summary, option, select, script, style, output, h1, h2, table, .term";

  const tip = Object.assign(document.createElement("div"), { id: "term-tip", hidden: true });
  tip.setAttribute("role", "tooltip");
  document.body.append(tip);

  let shownAt = 0;
  function show(term) {
    shownAt = scrollY;
    tip.textContent = terms[term.textContent];
    tip.hidden = false;
    const box = term.getBoundingClientRect();
    const left = Math.min(Math.max(8, box.left + box.width / 2 - tip.offsetWidth / 2), innerWidth - tip.offsetWidth - 8);
    const above = box.top - tip.offsetHeight - 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${above > 8 ? above : box.bottom + 8}px`;
  }
  const hide = () => { tip.hidden = true; };

  document.querySelectorAll("main > section, main > details, dialog").forEach((section) => {
    const seen = new Set();
    const walker = document.createTreeWalker(section, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((start) => {
      let node = start;
      while (node && node.parentElement && !node.parentElement.closest(skip)) {
        const match = pattern.exec(node.data);
        if (!match) break;
        const word = node.splitText(match.index);
        const rest = word.splitText(match[0].length);
        if (!seen.has(match[0])) {
          seen.add(match[0]);
          const term = Object.assign(document.createElement("span"), { className: "term", tabIndex: 0, textContent: match[0] });
          term.setAttribute("aria-describedby", "term-tip");
          word.replaceWith(term);
          ["mouseenter", "focus", "click"].forEach((name) => term.addEventListener(name, () => show(term)));
          term.addEventListener("blur", hide);
          // A tap keeps the tip open until the reader taps elsewhere.
          term.addEventListener("mouseleave", () => { if (document.activeElement !== term) hide(); });
        }
        node = rest;
      }
    });
  });
  // Small settling scrolls (a tap can cause one) should not close the tip.
  addEventListener("scroll", () => { if (Math.abs(scrollY - shownAt) > 40) hide(); }, { passive: true });
  addEventListener("keydown", (event) => { if (event.key === "Escape") hide(); });
})();
