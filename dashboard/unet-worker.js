"use strict";
importScripts("data/model-weights.js", "unet-core.js");

self.onmessage = ({ data }) => {
  try {
    const { bands, width, height, nodata, originX, originY, resolution } = data;
    const core = self.sabkhaUnet;
    const model = core.createModel(self.sabkhaWeights);
    const prepared = core.preprocess(bands, width, height, nodata);
    const list = core.tiles(prepared.valid, width, height, originX, originY, resolution);
    const risk = new Uint8Array(width * height);
    const started = performance.now();
    list.forEach((tile, index) => {
      core.predictTile(model, prepared, width, tile, risk);
      self.postMessage({ type: "progress", done: index + 1, total: list.length });
    });
    self.postMessage({ type: "done", prepared, risk, tiles: list, seconds: (performance.now() - started) / 1000 });
  } catch (error) {
    self.postMessage({ type: "error", message: error.message });
  }
};
