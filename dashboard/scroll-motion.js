"use strict";

// Scroll-driven motion for the whole page, in the manner of the team's reference site:
// smooth (inertial) scrolling, headings that light up word by word, and panels that rise into
// place in step with the scroll and reverse when you scroll back. Nothing is hidden for good:
// every element ends fully visible, and with reduced motion none of this runs.
(() => {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const clamp = (value) => Math.min(1, Math.max(0, value));
  const ease = (value) => 1 - (1 - value) ** 3;

  // 1. Smooth scrolling --------------------------------------------------------------------
  // Maps, 3D scenes, the guide, dialogs and wide tables keep their own scrolling and dragging.
  const ownScroll = ".map3d, .journey-scene, .water-scene, .guide-drawer, dialog, .table-scroll, [data-lenis-prevent]";
  let lenis = null;
  if (typeof window.Lenis === "function") {
    lenis = new window.Lenis({ lerp: 0.085, wheelMultiplier: 0.9, prevent: (node) => Boolean(node.closest?.(ownScroll)) });
    let locked = false;
    const frame = (time) => {
      // Hold the page still while the guide or a farm's details are open.
      const nowLocked = document.body.classList.contains("guide-locked") || Boolean(document.querySelector("dialog[open]"));
      if (nowLocked !== locked) { locked = nowLocked; if (locked) lenis.stop(); else lenis.start(); }
      lenis.raf(time);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    // Links within the page glide to their target. Other click handlers on the link (opening a
    // section, switching the 3D view) still run, and the address still changes.
    document.addEventListener("click", (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const link = event.target.closest('a[href^="#"]');
      if (!link || link.getAttribute("href") === "#") return;
      const target = document.getElementById(decodeURIComponent(link.hash.slice(1)));
      if (!target) return;
      event.preventDefault();
      requestAnimationFrame(() => lenis.scrollTo(target, { offset: -80, duration: 1.4 }));
      if (location.hash !== link.hash) {
        history.pushState(null, "", link.hash);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      }
    });
  }

  // 2. Headings and lead lines light up word by word ----------------------------------------
  const wordTargets = "main h2, main .section-head > p, .problem-stat, .eco-risks h3";
  function split(element) {
    if (element.querySelector(":scope .w")) return;
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      if (!node.data.trim()) return;
      const pieces = node.data.split(/(\s+)/);
      const fragment = document.createDocumentFragment();
      pieces.forEach((piece) => {
        if (!piece) return;
        if (/^\s+$/.test(piece)) fragment.append(piece);
        else fragment.append(Object.assign(document.createElement("span"), { className: "w", textContent: piece }));
      });
      node.replaceWith(fragment);
    });
  }
  const wordBlocks = [...document.querySelectorAll(wordTargets)].filter((element) => !element.closest(".hero"));
  wordBlocks.forEach(split);
  // Some headings are rewritten when the weather scenario changes; split them again.
  const watcher = new MutationObserver((records) => {
    records.forEach((record) => {
      const block = record.target.nodeType === 1 ? record.target.closest(wordTargets) : record.target.parentElement?.closest(wordTargets);
      if (block && !block.querySelector(".w")) split(block);
    });
  });
  wordBlocks.forEach((block) => watcher.observe(block, { childList: true, characterData: true, subtree: true }));

  // 3. Panels rise into place, a little after their neighbours ------------------------------
  const riseTargets = [
    ".farm-plan-stages > li", ".scenario-cards > button", ".farm-plan-details", ".steps > li", ".compare > div",
    ".how-tour", ".eco-risks > figure", ".honest-note", ".map-stage", ".visit", ".blend-intro .eco-figure",
    ".salt-scale", ".blend-lab", ".reality > div", ".reality-block > details", ".scale-note", ".scene-block", ".journey",
    ".before-trying", ".card-switcher", ".experience-card", ".footer-grid > *", ".runoff-demo",
  ].join(", ");
  const risers = [...document.querySelectorAll(riseTargets)].map((element) => {
    const siblings = [...element.parentElement.children].filter((child) => child.matches(riseTargets));
    return { element, delay: Math.min(siblings.indexOf(element), 4) * 0.08, last: -1 };
  });

  const hero = document.querySelector(".hero");
  const heroCopy = hero?.querySelector(".hero-copy");
  const heroChips = hero?.querySelector(".hero-facts");
  const wordmark = document.querySelector(".footer-wordmark");
  const footer = document.querySelector(".site-footer");
  const wordState = new WeakMap();

  function update() {
    const height = innerHeight;

    wordBlocks.forEach((block) => {
      const words = block.querySelectorAll(".w");
      if (!words.length) return;
      const box = block.getBoundingClientRect();
      if (box.bottom < -50 || box.top > height + 50) return;
      const progress = clamp((height * 0.95 - box.top) / (height * 0.5));
      if (wordState.get(block) === progress) return;
      wordState.set(block, progress);
      words.forEach((word, index) => {
        const start = (index / words.length) * 0.6;
        word.style.opacity = (0.16 + 0.84 * clamp((progress - start) / 0.4)).toFixed(3);
      });
    });

    risers.forEach((item) => {
      const box = item.element.getBoundingClientRect();
      if (!box.height) return;
      const raw = clamp((height - box.top) / (height * 0.42));
      const progress = ease(clamp((raw - item.delay) / (1 - item.delay)));
      const rounded = Math.round(progress * 200) / 200;
      if (rounded === item.last) return;
      item.last = rounded;
      if (rounded >= 1) {
        item.element.style.transform = "";
        item.element.style.opacity = "";
      } else {
        item.element.style.transform = `translate3d(0, ${((1 - rounded) * 70).toFixed(1)}px, 0) scale(${(0.955 + 0.045 * rounded).toFixed(4)})`;
        item.element.style.opacity = (0.12 + 0.88 * rounded).toFixed(3);
      }
    });

    // Leaving the opening scene: the words drift up and fade, the data chips float off faster.
    if (hero && heroCopy) {
      const away = clamp(scrollY / Math.max(1, hero.offsetHeight));
      heroCopy.style.transform = away ? `translate3d(0, ${(-away * 120).toFixed(1)}px, 0)` : "";
      heroCopy.style.opacity = away ? (1 - away * 1.3).toFixed(3) : "";
      if (heroChips) {
        heroChips.style.transform = away ? `translate3d(0, ${(-away * 220).toFixed(1)}px, 0)` : "";
        heroChips.style.opacity = away ? (1 - away * 1.5).toFixed(3) : "";
      }
    }

    // The giant name in the footer slides up into place.
    if (wordmark && footer) {
      const box = footer.getBoundingClientRect();
      const progress = ease(clamp((height - box.top) / (height * 0.7)));
      wordmark.style.transform = `translate3d(0, ${((1 - progress) * 45).toFixed(1)}%, 0)`;
    }
  }

  let pending = false;
  const schedule = () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; update(); });
  };
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule);
  if (lenis) lenis.on("scroll", schedule);
  update();
})();
