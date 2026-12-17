// Scroll distances are relative to the pinned landscape. Keep the original
// poster in the document, including when video or image decoding is unavailable.
export const LAST = 59;
const limit = n => Math.max(0, Math.min(n, 1));
export const smooth = (start, end, x) => {
  const t = limit((x - start) / (end - start));
  return t * t * (3 - 2 * t);
};

// Keep the globe whole until the first technology section fills the screen.
// WebGL and the map overlay must use the same travel distance on mobile.
export function orbitProgress(box, height) {
  return limit(-box.top / Math.max(1, box.height - height));
}

// Each chapter gets a short hold: the island settles while its text is read,
// then turns to the next chapter. A little steady drift keeps it alive.
export function turn(progress) {
  const t = limit(progress);
  const along = Math.min(3 * t, 2.999999);
  const chapter = Math.floor(along);
  const settled = (chapter + smooth(.2, .8, along - chapter)) / 3;
  return t >= 1 ? 1 : .82 * settled + .18 * t;
}

// The frames tilt the camera down over the farm. A matching turn in the screen
// plane adds the rotation people expect. It grows as the view comes overhead,
// where a turn in the screen plane is the same as turning the island itself.
export const SPIN = 64;

export function camera(progress) {
  const t = limit(progress);
  const along = turn(t);
  const frame = Math.round(LAST * along);
  const within = 3 * t - Math.min(Math.floor(3 * t), 2);
  return {
    frame,
    spin: SPIN * along ** 1.5,
    // Overhead, the island is longer than it is wide. Ease it back, and away
    // from the text, as it turns.
    size: 1 - .2 * along ** 1.2,
    turned: along,
    chapter: Math.round(3 * t),
    mist: .09 + .16 * Math.sin(t * Math.PI),
    scan: smooth(.07, .54, t),
    zoom: 1 + .045 * Math.sin(t * Math.PI) + .015 * Math.sin(within * Math.PI),
  };
}

// The nearest four frames in the direction of travel get first choice.
// The trailing frames make small reversals instant.
export function neighbors(index, direction) {
  return [0, 1, 2, -1, 3, -2, 4]
    .map(step => index + step * direction)
    .filter(i => i > 0 && i <= LAST);
}

function scan(context, progress) {
  if (progress <= 0 || progress >= 1) return;
  const { width, height } = context.canvas;
  context.save();
  // Clip the moving sweep against the actual silhouette, including frond gaps.
  context.globalCompositeOperation = 'source-atop';
  context.globalAlpha = Math.min(1, progress * 10, (1 - progress) * 10);
  context.translate((progress * 1.32 - .16) * width, height / 2);
  context.rotate(.22);
  const trail = width * .26;
  const glow = context.createLinearGradient(-trail, 0, 24, 0);
  glow.addColorStop(0, '#9cff9500');
  glow.addColorStop(trail / (trail + 24), '#c2ff9899');
  glow.addColorStop(1, '#c2ff9800');
  context.fillStyle = glow;
  context.fillRect(-trail, -height, trail + 24, height * 2);
  context.fillStyle = '#eaffdb';
  context.fillRect(-1, -height, 2.4, height * 2);
  context.fillStyle = '#efffeea0';
  for (let y = -height; y < height; y += 17) {
    for (let x = -10; x > -trail * .58; x -= 17) context.fillRect(x, y, 2, 2);
  }
  context.restore();
}

export function createDescent(host) {
  const canvas = host.querySelector('canvas');
  const poster = host.querySelector('img');
  const context = canvas.getContext('2d');
  const fallback = () => { poster.src = 'assets/island.webp'; };
  if (poster.complete && !poster.naturalWidth) fallback();
  else poster.addEventListener('error', fallback, {once: true});
  if (!context || !globalThis.createImageBitmap || globalThis.navigator?.connection?.saveData) return () => {};
  // Compressed frames are inexpensive to retain. Only keep seven full RGBA
  // bitmaps (about 35 MiB at 1280x1024), even after scrubbing the whole story.
  const blobs = new Map();
  const loading = new Set();
  const decoded = new Map();
  const failed = new Set();
  let wanted = [];
  let view = camera(0);
  let direction = 1;
  let visible = false;
  let painted = -1;
  let paintedScan = -1;
  let scheduled = false;

  function paint() {
    scheduled = false;
    if (!visible || !view.frame) {
      canvas.hidden = true;
      poster.hidden = false;
      painted = -1;
      return;
    }
    // A slow response should never rewind the shot or blank the canvas.
    const current = Math.max(0, painted);
    const delta = view.frame - current;
    let best = current;
    for (const index of decoded.keys()) {
      const remaining = view.frame - index;
      if (delta * remaining < 0 && !failed.has(view.frame)) continue;
      if (Math.abs(remaining) < Math.abs(view.frame - best)) best = index;
    }
    if (!decoded.has(best)) return;
    if (best === painted && paintedScan === view.scan) return;
    const image = decoded.get(best);
    if (canvas.width !== image.width || canvas.height !== image.height) {
      canvas.width = image.width;
      canvas.height = image.height;
    }
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0);
    scan(context, view.scan);
    painted = best;
    paintedScan = view.scan;
    canvas.hidden = false;
    poster.hidden = true;
  }

  function requestPaint() {
    if (!scheduled) requestAnimationFrame(paint);
    scheduled = true;
  }

  async function load(index) {
    loading.add(index);
    try {
      if (!blobs.has(index)) {
        const name = String(index).padStart(2, '0');
        const response = await fetch('assets/descent/' + name + '.webp', { priority: 'low' });
        if (!response.ok) throw new Error('Frame ' + name + ' unavailable');
        blobs.set(index, await response.blob());
      }
      if (wanted.includes(index)) {
        const bitmap = await createImageBitmap(blobs.get(index));
        if (wanted.includes(index)) {
          decoded.set(index, bitmap);
          requestPaint();
        } else bitmap.close();
      }
    } catch {
      failed.add(index);
    } finally {
      loading.delete(index);
      pump();
    }
  }

  function pump() {
    if (!visible) return;
    const available = i => !loading.has(i) && !failed.has(i);
    while (loading.size < 4) {
      // Beyond the first four frames, wait for a scroll before prefetching.
      const next = wanted.find(i => !decoded.has(i) && available(i))
        ?? (view.frame && preload.find(i => !blobs.has(i) && available(i)));
      if (!next) break;
      load(next);
    }
  }
  const preload = Array.from({length: LAST}, (_,i) => i + 1)
    .sort((a,b) => a % 5 - b % 5);

  return (next, active) => {
    if (view.frame !== next.frame) direction = Math.sign(next.frame - view.frame);
    visible = active;
    view = next;
    wanted = visible ? neighbors(view.frame, direction) : [];
    for (const [i, bitmap] of decoded) {
      if (!wanted.includes(i)) {
        bitmap.close();
        decoded.delete(i);
      }
    }
    requestPaint();
    pump();
  };
}
