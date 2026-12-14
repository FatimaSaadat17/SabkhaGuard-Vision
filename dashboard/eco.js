"use strict";

// Page motion for the redesign: one entrance for the opening view, and the salt steps that
// follow the 3D animation beside them.
(() => {
  requestAnimationFrame(() => document.body.classList.add("is-loaded"));

  const steps = [...document.querySelectorAll(".salt-cycle li")];
  const scene = document.querySelector('.eco-scene[data-scene="salt"]');
  if (!scene || !steps.length) return;
  scene.addEventListener("eco:phase", (event) => {
    steps[0].parentElement.classList.add("is-synced");
    steps.forEach((step, index) => step.classList.toggle("is-active", index === event.detail));
  });
})();
