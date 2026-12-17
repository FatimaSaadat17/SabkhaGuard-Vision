import { camera, createDescent, orbitProgress, smooth } from './descent.mjs';
import { createAtmosphere } from './atmosphere.mjs';

const story = document.querySelector('[data-page="story"]');
const descent = document.querySelector('.descent');
const landscape = descent.querySelector('.landscape');
const chapters = [...descent.querySelectorAll('.narrative > div')];
const tabs = [...descent.querySelectorAll('.tour a:not(.tour-next)')];
const pins = [...descent.querySelectorAll('.landmarks a')];
const next = descent.querySelector('.tour-next');
let current = -1;

function showChapter(index) {
  if (current === index) return;
  current = index;
  descent.dataset.chapter = index;
  chapters.forEach((chapter, i) => { chapter.hidden = i !== index; });
  for (const link of [...tabs, ...pins]) {
    if (link.hash === tabs[index].hash) link.setAttribute('aria-current', 'step');
    else link.removeAttribute('aria-current');
  }
  const last = index === chapters.length - 1;
  next.href = tabs[last ? 0 : index + 1].hash;
  next.textContent = last ? '↑' : '↓';
  next.setAttribute('aria-label', last ? 'Return to overview' : 'Next chapter');
}

const mist = descent.querySelector('.mist');
const orbit = document.querySelector('.orbit');
const orbitalView = orbit.querySelector('.orbital-view');
const still = matchMedia('(prefers-reduced-motion: reduce), (max-height:500px)');
const islet = descent.querySelector('.islet');
const updateFrames = createDescent(islet);
const updateAir = createAtmosphere(landscape, islet);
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
  const target = orbitProgress(box, height);
  const delta = target - progress;
  if (active && Math.abs(delta) > .001 && Math.abs(delta) < .42) {
    const elapsed = Math.max(1, Math.min(32, time - previousTime));
    progress += delta * (1 - Math.exp(-elapsed / 60));
    schedule();
  } else {
    progress = target;
  }
  previousTime = time;
  const view = camera(progress);
  updateFrames(view, active);
  updateAir(active, progress);
  if (!story.hidden) {
    showChapter(view.chapter);
    landscape.style.setProperty('--zoom', still.matches ? 1 : view.zoom);
    landscape.style.setProperty('--mist', still.matches ? 0 : view.mist);
    landscape.style.setProperty('--fall', still.matches ? 0 : progress);
    landscape.style.setProperty('--spin', (still.matches ? 0 : view.spin).toFixed(2) + 'deg');
    landscape.style.setProperty('--size', still.matches ? 1 : view.size.toFixed(4));
    landscape.style.setProperty('--turned', still.matches ? 0 : view.turned.toFixed(4));
    landscape.style.setProperty('--progress', progress.toFixed(4));
    // Fill each chapter tab as its part of the scroll goes by.
    tabs.forEach((tab, i) => {
      const along = 3 * progress;
      const fill = i === 0 ? along / .5 : along - i + .5;
      tab.style.setProperty('--p', Math.max(0, Math.min(1, fill)).toFixed(3));
    });
  }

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
