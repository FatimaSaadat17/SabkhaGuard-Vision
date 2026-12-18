"use strict";

// Page behaviour added in the December redesign: the slide-out guide and the
// plain-language salt labels in the water calculator.
(() => {
  const byId = (id) => document.getElementById(id);

  // Guide drawer ---------------------------------------------------------
  const drawer = byId("agent-guide");
  const backdrop = byId("guide-backdrop");
  const openers = [...document.querySelectorAll("[data-guide-open]")];
  let lastFocus = null;

  function setGuide(open) {
    if (!drawer) return;
    drawer.dataset.open = String(open);
    backdrop.hidden = !open;
    document.body.classList.toggle("guide-locked", open);
    openers.forEach((button) => button.setAttribute("aria-expanded", String(open)));
    if (open) {
      lastFocus = document.activeElement;
      byId("agent-question")?.focus({ preventScroll: true });
    } else if (lastFocus && typeof lastFocus.focus === "function") {
      lastFocus.focus({ preventScroll: true });
    }
  }

  openers.forEach((button) => button.addEventListener("click", () => setGuide(drawer.dataset.open !== "true")));
  byId("guide-close")?.addEventListener("click", () => setGuide(false));
  document.querySelectorAll("[data-guide-close]").forEach((link) => link.addEventListener("click", () => setGuide(false)));
  backdrop?.addEventListener("click", () => setGuide(false));
  document.addEventListener("keydown", (event) => {
    if (drawer?.dataset.open !== "true") return;
    if (event.key === "Escape") setGuide(false);
    if (event.key !== "Tab") return;
    const first = byId("guide-close");
    const last = drawer.querySelector("[data-guide-close]");
    if (document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  });

  // Salt labels in the water calculator ------------------------------------
  // FAO Water Quality for Agriculture, table 1. General restrictions on use.
  function bandFor(value) {
    if (value < 0.7 - 1e-9) return { level: "none", label: "no restriction" };
    if (value <= 3 + 1e-9) return { level: "moderate", label: "slight to moderate restriction" };
    return { level: "severe", label: "severe restriction" };
  }
  const capitalise = (text) => text.charAt(0).toUpperCase() + text.slice(1);

  function updateHazards(inputs) {
    if (!inputs) return;
    const well = bandFor(inputs.well);
    const wellTag = byId("well-hazard");
    if (wellTag) {
      wellTag.dataset.level = well.level;
      wellTag.textContent = capitalise(well.label);
    }
    const mixValue = inputs.share * inputs.awg + (1 - inputs.share) * inputs.well;
    const mix = bandFor(mixValue);
    const mixTag = byId("mix-hazard");
    if (mixTag) {
      mixTag.dataset.level = mix.level;
      mixTag.textContent = `${mixValue.toFixed(2)} dS/m, ${mix.label}`;
    }
  }

  window.addEventListener("sabkha:blend", (event) => updateHazards(event.detail));
  updateHazards(window.sabkhaInputs);

  // Slider fill ------------------------------------------------------------
  // The calculator sliders already set their fill. Do the same for every other
  // slider so the coloured part always ends at the handle.
  function setFill(input) {
    const min = Number(input.min || 0);
    const max = Number(input.max || 100);
    const share = max > min ? (Number(input.value) - min) / (max - min) : 0;
    input.style.setProperty("--range", `${share * 100}%`);
  }
  document.querySelectorAll('input[type="range"]').forEach((input) => {
    setFill(input);
    input.addEventListener("input", () => setFill(input));
  });
})();
