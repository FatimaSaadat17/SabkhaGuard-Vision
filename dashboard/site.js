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
    if (event.key === "Escape" && drawer?.dataset.open === "true") setGuide(false);
  });

  // Salt labels in the water calculator ------------------------------------
  // Irrigation-water salinity hazard bands used by the project (FAO):
  // below 0.75 dS/m none, 0.75–1.5 slight, 1.5–3 moderate, above 3 severe.
  const bands = [
    { max: 0.75, level: "none", label: "low risk" },
    { max: 1.5001, level: "slight", label: "slight risk" },
    { max: 3.0001, level: "moderate", label: "moderate risk" },
    { max: Infinity, level: "severe", label: "severe risk" },
  ];
  const bandFor = (value) => bands.find((band) => value < band.max);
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
