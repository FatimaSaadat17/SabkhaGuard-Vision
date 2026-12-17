import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { setImmediate as tick } from 'node:timers/promises';
import { camera, createDescent, LAST, neighbors, orbitProgress, SPIN } from '../dashboard/descent.mjs';

test('the globe waits until pinned and finishes at the satellite map', () => {
  const travel = top => orbitProgress({ top, height: 1688 }, 844);
  assert.equal(travel(500), 0);
  assert.equal(travel(0), 0);
  assert.equal(travel(-422), .5);
  assert.equal(travel(-844), 1);
  assert.equal(travel(-1600), 1);
});

test('all island frames ship with the static dashboard as intact WebP files', async () => {
  for (let i = 0; i <= LAST; i++) {
    const name = String(i).padStart(2, '0') + '.webp';
    const data = await readFile(new URL('../dashboard/assets/descent/' + name, import.meta.url));
    assert.equal(data.toString('ascii', 8, 12), 'WEBP', name);
    assert.equal(data.readUInt32LE(4) + 8, data.length, name);
  }
});

test('the camera visits each shot in both directions, with no gap at either end', () => {
  assert.equal(camera(-1).frame, 0);
  assert.equal(camera(2).frame, LAST);
  assert.deepEqual([0, 1/3, 2/3, 1].map(t => camera(t).chapter), [0, 1, 2, 3]);
  const path = Array.from({ length: 601 }, (_, i) => camera(i / 600));
  for (const {frame, mist, zoom, scan} of path) {
    assert.ok(zoom >= 1 && zoom < 1.1);
    for (const v of [mist, scan]) assert.ok(v >= 0 && v <= 1);
    if (scan > 0 && scan < 1) assert.ok(frame > 0 && frame < LAST);
  }
  const shots = Array.from({length: LAST + 1}, (_, i) => i);
  assert.deepEqual([...new Set(path.map(view => view.frame))], shots);
  assert.deepEqual([...new Set(path.reverse().map(view => view.frame))], shots.reverse());
});

test('the island turns one way only, from rest to a full overhead turn', () => {
  assert.equal(camera(0).spin, 0);
  assert.equal(camera(1).spin, SPIN);
  let previous = -1;
  for (let i = 0; i <= 600; i++) {
    const { spin, size } = camera(i / 600);
    assert.ok(spin >= previous && spin <= SPIN);
    assert.ok(size >= .8 && size <= 1);
    previous = spin;
  }
});

test('the decoder window follows the scroll direction and stays inside the sequence', () => {
  for (const direction of [-1, 1]) {
    for (let i = 0; i <= LAST; i++) {
      const queue = neighbors(i, direction);
      assert.ok(queue.length <= 7);
      if (i > 0) assert.equal(queue[0], i);
      assert.ok(queue.every(n => n > 0 && n <= LAST));
    }
    assert.equal(neighbors(15, direction)[1], 15 + direction);
  }
});

test('the player ignores stale frames, skips missing files and releases bitmaps offscreen', async t => {
  const original = {
    fetch: globalThis.fetch,
    createImageBitmap: globalThis.createImageBitmap,
    requestAnimationFrame: globalThis.requestAnimationFrame,
  };
  t.after(() => Object.assign(globalThis, original));
  const pending = new Map();
  const bitmaps = new Set();
  const history = [];
  const poster = {hidden:false, addEventListener() {}};
  const canvas = {
    hidden:true, getContext: () => ({
      clearRect() {},
      drawImage(image) { history.push(image.index); },
    }),
  };
  globalThis.fetch = path => new Promise(resolve =>
    pending.set(Number(path.match(/(\d+)\.webp$/)[1]), resolve));
  globalThis.createImageBitmap = async index => {
    bitmaps.add(index);
    return {index, width: 640, height: 512, close: () => bitmaps.delete(index)};
  };
  globalThis.requestAnimationFrame = callback => setImmediate(callback);
  async function resolve(index, ok = true) {
    assert.ok(pending.has(index));
    pending.get(index)({ok, blob: () => index});
    pending.delete(index);
    await tick();
    await tick();
  }
  const player = createDescent({querySelector: s => s === 'canvas' ? canvas : poster});
  const seek = frame => player({...camera(0), frame}, true);
  player(camera(0), false);
  assert.equal(pending.size, 0);
  seek(0);
  assert.equal(pending.size, 4);
  seek(28);
  await resolve(2);
  await resolve(1);
  assert.equal(canvas.hidden, true);
  await resolve(28, false);
  await resolve(29);
  assert.deepEqual(history, [29]);
  assert.equal(canvas.hidden, false);
  seek(6);
  await resolve(3);
  await resolve(6);
  assert.deepEqual(history, [29, 6]);
  player(camera(0), false);
  await tick();
  assert.equal(bitmaps.size, 0);
  assert.equal(poster.hidden, false);
});
