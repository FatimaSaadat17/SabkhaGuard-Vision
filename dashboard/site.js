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
  // Irrigation-water salt bands: below 0.75 dS/m fine, 0.75–3 harms sensitive crops, above 3 severe.
  const bands = [
    { max: 0.75, level: "none", label: "fine" },
    { max: 3.0001, level: "moderate", label: "sensitive crops at risk" },
    { max: Infinity, level: "severe", label: "severe" },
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

  // Each third of the bar is one band, so the pointers are placed band by band.
  const barPosition = (value) => value <= 0.75 ? value / 0.75 / 3 : value <= 3 ? (1 + (value - 0.75) / 2.25) / 3 : (2 + Math.min((value - 3) / 22, 1)) / 3;
  function placeMarks(inputs) {
    if (!inputs) return;
    const mix = inputs.share * inputs.awg + (1 - inputs.share) * inputs.well;
    [["mark-well", inputs.well], ["mark-mix", mix]].forEach(([id, value]) => byId(id)?.style.setProperty("left", `${barPosition(value) * 100}%`));
  }
  window.addEventListener("sabkha:blend", (event) => placeMarks(event.detail));
  placeMarks(window.sabkhaInputs);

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
