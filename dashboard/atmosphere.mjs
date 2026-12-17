// Light dust drifting through the scene, and a small tilt of the island toward
// the pointer. Both run only while the island is on screen, and never with
// reduced motion.
const COUNT = 64;

function seeded(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function sprite() {
  const size = 32;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  const glow = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  glow.addColorStop(0, '#f4ffe6');
  glow.addColorStop(.25, '#e3fbc8aa');
  glow.addColorStop(1, '#c5f49a00');
  context.fillStyle = glow;
  context.fillRect(0, 0, size, size);
  return canvas;
}

export function createAtmosphere(landscape, islet) {
  const canvas = document.createElement('canvas');
  canvas.className = 'dust';
  canvas.setAttribute('aria-hidden', 'true');
  landscape.insertBefore(canvas, islet);
  const grain = document.createElement('i');
  grain.className = 'grain';
  grain.setAttribute('aria-hidden', 'true');
  landscape.append(grain);
  const context = canvas.getContext('2d');
  const dot = sprite();
  const random = seeded(19);
  const motes = Array.from({ length: COUNT }, () => ({
    x: random(), y: random(), depth: .25 + random() * .75,
    size: 2 + random() ** 3 * 9, rise: .006 + random() * .014,
    sway: random() * Math.PI * 2, glow: .18 + random() * .5,
  }));
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const pointer = { x: 0, y: 0, toX: 0, toY: 0 };
  let active = false;
  let running = false;
  let progress = 0;
  let last = 0;
  let width = 0;
  let height = 0;

  landscape.addEventListener('pointermove', event => {
    if (!fine.matches) return;
    const box = landscape.getBoundingClientRect();
    pointer.toX = (event.clientX - box.left) / box.width * 2 - 1;
    pointer.toY = (event.clientY - box.top) / box.height * 2 - 1;
  }, { passive: true });
  landscape.addEventListener('pointerleave', () => { pointer.toX = pointer.toY = 0; });

  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function frame(time) {
    if (!active) {
      running = false;
      return;
    }
    const step = Math.min(50, last ? time - last : 16);
    last = time;
    const ease = 1 - Math.exp(-step / 260);
    pointer.x += (pointer.toX - pointer.x) * ease;
    pointer.y += (pointer.toY - pointer.y) * ease;
    landscape.style.setProperty('--px', pointer.x.toFixed(4));
    landscape.style.setProperty('--py', pointer.y.toFixed(4));

    if (canvas.clientWidth !== width || canvas.clientHeight !== height) resize();
    context.clearRect(0, 0, width, height);
    const seconds = time / 1000;
    for (const mote of motes) {
      mote.y -= mote.rise * mote.depth * step / 1000;
      if (mote.y < -.05) mote.y += 1.1;
      const lift = progress * mote.depth * .55;
      const y = ((mote.y - lift) % 1.1 + 1.1) % 1.1 - .05;
      const x = mote.x + Math.sin(seconds * .35 + mote.sway) * .012 * mote.depth - pointer.x * .018 * mote.depth;
      const size = mote.size * mote.depth;
      context.globalAlpha = mote.glow * (.55 + .45 * Math.sin(seconds * .9 + mote.sway));
      context.drawImage(dot, x * width - size / 2, y * height - size / 2, size, size);
    }
    requestAnimationFrame(frame);
  }

  return (isActive, scrolled) => {
    active = isActive;
    progress = scrolled;
    canvas.hidden = !isActive;
    if (active && !running) {
      running = true;
      last = 0;
      requestAnimationFrame(frame);
    }
  };
}
