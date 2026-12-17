import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { compareOptions, readingsCsv, windowChange } from "../dashboard/plot-study.mjs";
import { calculateWaterPlan, DEFAULT_SCENARIO } from "../dashboard/water-allocation.mjs";

const load = async name => JSON.parse(await readFile(new URL("../dashboard/data/" + name + ".json", import.meta.url)));
const study = await load("plot-seasons");
const demo = await load("allocation-farms");
const review = await load("model-review");
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, actual + " vs " + expected);

test("25 plot histories agree with raster tiles, year labels and shortlist counts", () => {
  assert.equal(study.region.cells, 20915);
  assert.deepEqual(study.years, Array.from({length:10}, (_, i) => i + 2017));
  assert.equal(study.region.median.length, 10);
  const plots = Object.values(study.plots);
  assert.equal(plots.length, 25);
  assert.equal(plots.filter(p => p.cells.length === 1).length, 8);
  assert.equal(plots.reduce((sum,p) => sum + p.flagged.length, 0), 60);
  for (const { id, highRiskPixels } of demo.farms) {
    const plot = study.plots[id];
    assert.equal(plot.id, id);
    assert.equal(plot.flagged.length, highRiskPixels);
    assert.ok(plot.flagged.every(i => plot.cells.includes(i)));
    assert.equal(plot.seasons.length, 10);
    for (const { valid, tile, ndvi } of plot.seasons) {
      assert.equal(tile.length, study.side ** 2);
      const cells = plot.cells.map(i => tile[i]).filter(v => v !== null);
      assert.equal(cells.length, valid);
      const average = cells.reduce((sum, value) => sum + value / 1000, 0) / valid;
      assert.ok(Math.abs(average - ndvi) < .00056);
    }
  }
});

test("the downloadable observations keep mock inputs out of the satellite record", () => {
  const csv = readingsCsv(study, "341792");
  const lines = csv.trim().split("\r\n");
  assert.equal(lines.length, 11);
  assert.equal(lines[1], "341792,2017,Jan-Mar,0.5306,6,0.274,20915,60");
  assert.equal(lines.at(-1), "341792,2026,Jan-Mar,0.1809,6,0.3421,20915,60");
  assert.doesNotMatch(csv, /well|salt|mock|demand/i);
});

test("all four options conserve water and only blending changes EC", () => {
  const allocation = calculateWaterPlan(demo, DEFAULT_SCENARIO);
  for (const farm of demo.farms) {
    for (const leak of [0, 10, 30]) for (const units of [0, 1, 3, 8]) {
      const { rows, needed, shortfall, pumpReduction } = compareOptions(farm, leak, units);
      const [base, repair, blend, both] = rows;
      for (const row of rows) {
        close(row.delivered + row.fresh, farm.demand);
        close(row.pumped - row.lost, row.delivered);
        assert.ok(row.fresh <= units * 3300 && row.fresh <= needed);
        close(row.energy, row.fresh * 0.35);
      }
      assert.ok(Math.abs(allocation.rows.find(r => r.id === farm.id).fullRequired - needed) < 0.01);
      close(base.ec, repair.ec);
      close(blend.ec, both.ec);
      close(both.lost, 0);
      close(pumpReduction, base.lost + both.fresh);
      if (!shortfall) close(both.ec, farm.targetEcw);
      else assert.ok(both.ec > farm.targetEcw);
    }
  }
});

test("invalid water scenarios cannot be mistaken for feasible options", () => {
  const farm = demo.farms[0];
  assert.throws(() => compareOptions(farm, 100, 1), RangeError);
  assert.throws(() => compareOptions(farm, 10, -1), RangeError);
  assert.throws(() => compareOptions({ ...farm, freshEcw:4 }, 0, 1), RangeError);
});

test("paired evaluation includes the same 82 labels and a low-only baseline", () => {
  assert.ok(review.minimumDistanceMetres >= 1000);
  assert.equal(review.highPolygons, 2);
  assert.equal(review.truth.length, 82);
  const matrices = {baseline:[79,0,3,0], 1:[79,0,1,2], 3:[78,1,1,2], 10:[79,0,1,2]};
  for (const [key, expected] of Object.entries(matrices)) {
    const predictions = review.predictions[key];
    assert.equal(predictions.length, review.truth.length);
    const matrix = [0,0,0,0];
    review.truth.forEach((label, i) => matrix[label * 2 + predictions[i]]++);
    assert.deepEqual(matrix, expected);
  }
  assert.deepEqual(review.predictions["1"], review.predictions["10"]);
});

test("the two three-season windows compare the same plots and exclude incomplete data", () => {
  const changes = Object.values(study.plots).map(windowChange);
  assert.equal(changes.filter(delta => delta < 0).length, 17);
  assert.equal(changes.filter(delta => delta > 0).length, 8);
  const plot = structuredClone(study.plots["341792"]);
  close(windowChange(plot), (0.2956 + 0.1574 + 0.1809 - 0.5306 - 0.4581 - 0.4542) / 3);
  plot.seasons[1].valid -= 1;
  assert.equal(windowChange(plot), null);
});
