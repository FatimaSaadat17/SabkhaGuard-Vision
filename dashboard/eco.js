"use strict";
(() => {
  const story = document.querySelector('[data-page="story"]');
  const descent = document.querySelector(".descent");
  const cover = document.querySelector(".cover");
  const orbit = document.querySelector(".orbit");
  const still = matchMedia("(prefers-reduced-motion: reduce), (max-height:500px)");
  const clamp = value => Math.min(1, Math.max(0, value));
  let frame;
  function draw() {
    frame = null;
    if (story.hidden) return;
    const box = descent.getBoundingClientRect();
    const flight = orbit.getBoundingClientRect();
    const progress = still.matches ? 0 : clamp(-box.top / Math.max(1, innerHeight * .83));
    const zoom = still.matches ? 0 : clamp((innerHeight * .28 - flight.top) / Math.max(1, flight.height - innerHeight));
    cover.inert = progress > .51;
    descent.style.setProperty("--zoom", 1 + progress ** 2 * 2.5);
    descent.style.setProperty("--fall", progress);
    descent.style.setProperty("--fade", clamp(1 - progress * 1.9));
    descent.style.setProperty("--ground", clamp((progress - .35) / .65));
    // earth.js flies the camera down to Liwa by zoom 0.7; the photo takes over from there.
    orbit.style.setProperty("--map", clamp((zoom - .58) * 4));
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }
  window.addEventListener("scroll", schedule, {passive: true});
  window.addEventListener("resize", schedule);
  still.addEventListener("change", schedule);
  draw();

  const steps = document.querySelectorAll(".salt-cycle li");
  document.querySelector('[data-scene="salt"]').addEventListener("eco:phase", event => {
    steps.forEach((step, index) => step.classList.toggle("is-active", index === event.detail));
  });
})();
