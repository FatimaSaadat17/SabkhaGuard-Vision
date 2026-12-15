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

export function camera(progress) {
  const t = limit(progress);
  const frame = Math.round(LAST * smooth(.015, .94, t));
  return {
    frame,
    fade: 1 - smooth(.015, .29, t),
    center: smooth(0, .48, t),
    ground: smooth(.73, .98, t),
    mist: .08 + .76 * smooth(.52, .83, t) - .74 * smooth(.83, 1, t),
    scan: smooth(.15, .65, t),
    zoom: 1 + .54 * smooth(.1, .7, t) + 1.48 * smooth(.61, 1, t),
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
    if (!visible || !view.frame || view.ground === 1) {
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
    visible = active && next.ground < 1;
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
