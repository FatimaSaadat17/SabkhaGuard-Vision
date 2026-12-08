"use strict";

// The ten-year U-Net (sabkhaguard/unet.py) re-implemented in plain JavaScript, with the same
// features, block-bounded tiling and normalisation. Runs in a Web Worker and in Node.
(() => {
  const PATCH = 128;
  const HALO = 16;
  const CORE = PATCH - 2 * HALO;
  const BLOCK = 5000;

  function decode(entry) {
    const binary = atob(entry.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new Float32Array(bytes.buffer);
  }

  const tensor = (c, h, w) => ({ c, h, w, data: new Float32Array(c * h * w) });

  function conv(input, weight, bias, size) {
    const { c, h, w } = input;
    const outputs = bias.length;
    const out = tensor(outputs, h, w);
    const pad = (size - 1) / 2;
    for (let o = 0; o < outputs; o += 1) {
      const target = out.data.subarray(o * h * w, (o + 1) * h * w);
      target.fill(bias[o]);
      for (let i = 0; i < c; i += 1) {
        const source = i * h * w;
        for (let ky = 0; ky < size; ky += 1) {
          for (let kx = 0; kx < size; kx += 1) {
            const k = weight[((o * c + i) * size + ky) * size + kx];
            const dy = ky - pad;
            const dx = kx - pad;
            for (let y = Math.max(0, -dy); y < Math.min(h, h - dy); y += 1) {
              const from = source + (y + dy) * w + dx;
              const to = y * w;
              for (let x = Math.max(0, -dx); x < Math.min(w, w - dx); x += 1) target[to + x] += k * input.data[from + x];
            }
          }
        }
      }
    }
    return out;
  }

  function groupNormRelu(t, weight, bias, groups = 4) {
    const plane = t.h * t.w;
    const per = t.c / groups;
    for (let g = 0; g < groups; g += 1) {
      const slice = t.data.subarray(g * per * plane, (g + 1) * per * plane);
      let mean = 0;
      for (let i = 0; i < slice.length; i += 1) mean += slice[i];
      mean /= slice.length;
      let variance = 0;
      for (let i = 0; i < slice.length; i += 1) variance += (slice[i] - mean) ** 2;
      const scale = 1 / Math.sqrt(variance / slice.length + 1e-5);
      for (let ch = 0; ch < per; ch += 1) {
        const index = g * per + ch;
        for (let i = ch * plane; i < (ch + 1) * plane; i += 1) {
          const value = (slice[i] - mean) * scale * weight[index] + bias[index];
          slice[i] = value > 0 ? value : 0;
        }
      }
    }
    return t;
  }

  function maxPool(t) {
    const out = tensor(t.c, t.h / 2, t.w / 2);
    for (let c = 0; c < t.c; c += 1) {
      for (let y = 0; y < out.h; y += 1) {
        for (let x = 0; x < out.w; x += 1) {
          const at = c * t.h * t.w + 2 * y * t.w + 2 * x;
          out.data[c * out.h * out.w + y * out.w + x] = Math.max(t.data[at], t.data[at + 1], t.data[at + t.w], t.data[at + t.w + 1]);
        }
      }
    }
    return out;
  }

  // Bilinear x2 with align_corners=False.
  function upsample(t) {
    const out = tensor(t.c, t.h * 2, t.w * 2);
    const axis = (i, limit) => {
      const s = Math.max(0, (i + 0.5) / 2 - 0.5);
      const low = Math.floor(s);
      return [low, Math.min(low + 1, limit - 1), s - low];
    };
    for (let y = 0; y < out.h; y += 1) {
      const [y0, y1, fy] = axis(y, t.h);
      for (let x = 0; x < out.w; x += 1) {
        const [x0, x1, fx] = axis(x, t.w);
        for (let c = 0; c < t.c; c += 1) {
          const base = c * t.h * t.w;
          const top = t.data[base + y0 * t.w + x0] * (1 - fx) + t.data[base + y0 * t.w + x1] * fx;
          const bottom = t.data[base + y1 * t.w + x0] * (1 - fx) + t.data[base + y1 * t.w + x1] * fx;
          out.data[c * out.h * out.w + y * out.w + x] = top * (1 - fy) + bottom * fy;
        }
      }
    }
    return out;
  }

  function concat(a, b) {
    const out = tensor(a.c + b.c, a.h, a.w);
    out.data.set(a.data);
    out.data.set(b.data, a.data.length);
    return out;
  }

  function createModel(payload) {
    const w = Object.fromEntries(Object.entries(payload.weights).map(([name, entry]) => [name, decode(entry)]));
    const block = (x, name) => {
      const first = groupNormRelu(conv(x, w[`${name}.0.weight`], w[`${name}.0.bias`], 3), w[`${name}.1.weight`], w[`${name}.1.bias`]);
      return groupNormRelu(conv(first, w[`${name}.3.weight`], w[`${name}.3.bias`], 3), w[`${name}.4.weight`], w[`${name}.4.bias`]);
    };
    return {
      mean: payload.mean,
      std: payload.std,
      forward(input) {
        const first = block(input, "encoder1");
        const second = block(maxPool(first), "encoder2");
        const centre = block(maxPool(second), "bottleneck");
        const upper = block(concat(upsample(centre), second), "decoder2");
        return conv(block(concat(upsample(upper), first), "decoder1"), w["classifier.weight"], w["classifier.bias"], 1);
      },
    };
  }

  // bands: [B2, B3, B4, B8, B11, B12, landcover?] as Float32Arrays.
  function preprocess(bands, width, height, nodata) {
    const size = width * height;
    const clean = bands.slice(0, 6).map((band) => Float32Array.from(band, (v) => (v === nodata || !Number.isFinite(v) ? NaN : v)));
    const [blue, , red, nir, swir] = clean;
    const nd = (a, b) => {
      const out = new Float32Array(size);
      for (let i = 0; i < size; i += 1) {
        const l = Math.max(a[i], 0);
        const r = Math.max(b[i], 0);
        out[i] = l + r > 0 ? (l - r) / (l + r) : NaN;
      }
      return out;
    };
    const si1 = new Float32Array(size);
    for (let i = 0; i < size; i += 1) si1[i] = Math.sqrt(Math.max(blue[i], 0) * Math.max(red[i], 0));
    const features = [...clean, nd(nir, red), nd(nir, swir), si1];
    const landcover = bands[6] ?? null;
    const observed = new Uint8Array(size);
    const farm = new Uint8Array(size);
    const valid = new Uint8Array(size);
    for (let i = 0; i < size; i += 1) {
      observed[i] = features.every((f) => Number.isFinite(f[i])) ? 1 : 0;
      farm[i] = !landcover || landcover[i] === 10 || landcover[i] === 40 ? 1 : 0;
      valid[i] = observed[i] && farm[i] ? 1 : 0;
    }
    return { features, observed, farm, valid };
  }

  function blockSlices(length, origin, step) {
    const out = [];
    let start = 0;
    let previous = Math.floor((origin + 0.5 * step) / BLOCK);
    for (let i = 1; i < length; i += 1) {
      const current = Math.floor((origin + (i + 0.5) * step) / BLOCK);
      if (current !== previous) { out.push([start, i]); start = i; previous = current; }
    }
    out.push([start, length]);
    return out;
  }

  function tiles(valid, width, height, originX, originY, resolution) {
    const out = [];
    const any = (r0, r1, c0, c1) => {
      for (let r = r0; r < r1; r += 1) for (let c = c0; c < c1; c += 1) if (valid[r * width + c]) return true;
      return false;
    };
    for (const rows of blockSlices(height, originY, -resolution)) {
      for (const cols of blockSlices(width, originX, resolution)) {
        for (let r = rows[0]; r < rows[1]; r += CORE) {
          for (let c = cols[0]; c < cols[1]; c += CORE) {
            const tile = { rows: [r, Math.min(r + CORE, rows[1])], cols: [c, Math.min(c + CORE, cols[1])], blockRows: rows, blockCols: cols };
            if (any(...tile.rows, ...tile.cols)) out.push(tile);
          }
        }
      }
    }
    return out;
  }

  // Writes 1 (low) or 3 (high) into risk for the tile's farmland cells.
  function predictTile(model, prepared, width, tile, risk) {
    const input = tensor(10, PATCH, PATCH);
    const plane = PATCH * PATCH;
    const axis = (core, block) => [Math.max(core[0] - HALO, block[0]), Math.min(core[0] - HALO + PATCH, block[1]), core[0] - HALO];
    const [r0, r1, rowStart] = axis(tile.rows, tile.blockRows);
    const [c0, c1, colStart] = axis(tile.cols, tile.blockCols);
    for (let r = r0; r < r1; r += 1) {
      for (let c = c0; c < c1; c += 1) {
        const i = r * width + c;
        const at = (r - rowStart) * PATCH + (c - colStart);
        if (!prepared.observed[i]) continue;
        for (let f = 0; f < 9; f += 1) input.data[f * plane + at] = (prepared.features[f][i] - model.mean[f]) / model.std[f];
        input.data[9 * plane + at] = 1;
      }
    }
    const logits = model.forward(input);
    for (let r = tile.rows[0]; r < tile.rows[1]; r += 1) {
      for (let c = tile.cols[0]; c < tile.cols[1]; c += 1) {
        const i = r * width + c;
        const at = (r - tile.rows[0] + HALO) * PATCH + (c - tile.cols[0] + HALO);
        if (prepared.valid[i]) risk[i] = logits.data[plane + at] > logits.data[at] ? 3 : 1;
      }
    }
  }

  const api = { createModel, preprocess, tiles, predictTile };
  if (typeof module !== "undefined") module.exports = api;
  else self.sabkhaUnet = api;
})();
