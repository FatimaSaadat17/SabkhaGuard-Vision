import { camera, createDescent, orbitProgress, smooth } from './descent.mjs';

const story = document.querySelector('[data-page="story"]');
const descent = document.querySelector('.descent');
const landscape = descent.querySelector('.landscape');
const cover = descent.querySelector('.cover');
const mist = descent.querySelector('.mist');
const orbit = document.querySelector('.orbit');
const orbitalView = orbit.querySelector('.orbital-view');
const still = matchMedia('(prefers-reduced-motion: reduce), (max-height:500px)');
const updateFrames = createDescent(descent.querySelector('.islet'));
let scheduled = false;
let playing = false;
let progress = 0;
let previousTime = 0;

function animateMist(active) {
  if (active === playing) return;
  playing = active;
  if (!active) return mist.pause();
  if (!mist.src) mist.src = 'assets/descent/mist.webm';
  mist.play().catch(() => {}); // Autoplay restrictions only affect the mist.
}

function schedule() {
  if (!scheduled) requestAnimationFrame(draw);
  scheduled = true;
}

function draw(time) {
  scheduled = false;
  const box = descent.getBoundingClientRect();
  const flight = orbit.getBoundingClientRect();
  const travel = orbitProgress(flight, orbitalView.offsetHeight);
  const height = landscape.offsetHeight;
  const active = !story.hidden && !still.matches && !document.hidden && box.bottom > 0 && box.top < innerHeight;
  animateMist(active && !navigator.connection?.saveData);

  // Soften wheel detents without capturing any scrolling. Section links,
  // large jumps and accessibility settings take effect immediately.
  const target = still.matches ? 0 : Math.max(0, Math.min(1, -box.top / Math.max(1, height * 1.32)));
  const delta = target - progress;
  if (active && Math.abs(delta) > .001 && Math.abs(delta) < .42) {
    const elapsed = Math.max(1, Math.min(32, time - previousTime));
    progress += delta * (1 - Math.exp(-elapsed / 46));
    schedule();
  } else {
    progress = target;
  }
  previousTime = time;
  const view = camera(progress);
  updateFrames(view, active);
  if (story.hidden) return;
  cover.inert = view.fade < .05;
  for (const name of ['center', 'zoom', 'fade', 'ground', 'mist']) {
    landscape.style.setProperty('--' + name, view[name]);
  }
  landscape.style.setProperty('--fall', progress);

  // Match the flight in earth.js. Its camera reaches Liwa at 70% of the scroll.
  const reveal = still.matches ? 0 : smooth(.58, .83, travel);
  orbit.style.setProperty('--map', reveal);
}

window.addEventListener('scroll', schedule, {passive: true});
window.addEventListener('resize', schedule);
document.addEventListener('visibilitychange', schedule);
still.addEventListener('change', schedule);
draw(performance.now());

const steps = document.querySelectorAll('.salt-cycle li');
document.querySelector('[data-scene="salt"]').addEventListener('eco:phase', event => {
  steps.forEach((step, index) => step.classList.toggle('is-active', index === event.detail));
});
