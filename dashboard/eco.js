"use strict";

// Page motion for the redesign: one entrance for the opening view, and the salt steps that
// follow the 3D animation beside them.
(() => {
  const opening = document.querySelector(".oasis");
  const view = opening.querySelector(".oasis-view");
  const survey = opening.querySelector(".survey");
  const intro = opening.querySelectorAll(".oasis-copy, .oasis-foot");
  const staticLayout = matchMedia("(prefers-reduced-motion: reduce), (max-height: 480px)");
  const clamp = (value) => Math.max(0, Math.min(1, value));
  let pending = false;

  function updateOpening() {
    pending = false;
    const fixed = staticLayout.matches;
    const distance = Math.max(1, opening.offsetHeight - view.offsetHeight);
    const progress = fixed ? 0 : clamp(-opening.getBoundingClientRect().top / distance);
    const showingMap = progress >= .45;
    view.style.setProperty("--magnify", 1 + progress * .19);
    view.style.setProperty("--opening", 1 - clamp((progress - .08) / .37));
    view.style.setProperty("--survey", clamp((progress - .36) / .4));
    view.style.setProperty("--lift", -progress * 130 + "px");
    view.style.setProperty("--rise", (1 - clamp(progress / .8)) * 90 + "px");
    view.classList.toggle("show-survey", showingMap);
    survey.inert = !fixed && !showingMap;
    intro.forEach((element) => { element.inert = showingMap; });
  }

  function scheduleOpening() {
    if (!pending) requestAnimationFrame(updateOpening);
    pending = true;
  }
  window.addEventListener("scroll", scheduleOpening, { passive: true });
  window.addEventListener("resize", scheduleOpening);
  staticLayout.addEventListener("change", scheduleOpening);
  updateOpening();

  const steps = [...document.querySelectorAll(".salt-cycle li")];
  const scene = document.querySelector('.eco-scene[data-scene="salt"]');
  if (!scene || !steps.length) return;
  scene.addEventListener("eco:phase", (event) => {
    steps[0].parentElement.classList.add("is-synced");
    steps.forEach((step, index) => step.classList.toggle("is-active", index === event.detail));
  });
})();
