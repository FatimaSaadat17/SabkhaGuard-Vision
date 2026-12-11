import assert from "node:assert/strict";
import test from "node:test";
import data from "../dashboard/data/allocation-farms.json" with { type: "json" };
import { DEFAULT_SCENARIO } from "../dashboard/water-allocation.mjs";
import { DEFAULT_DAY, DEFAULT_WEATHER, weatherPlan } from "../dashboard/weather-model.mjs";
import { STEP_KEYS, weatherStory } from "../dashboard/weather-story.mjs";

const run = (patch = {}, scenario = DEFAULT_SCENARIO) => {
  const mode = patch.mode ?? "dry";
  return weatherStory(weatherPlan(data, scenario, { ...DEFAULT_WEATHER, day: DEFAULT_DAY[mode], ...patch }, "341792"));
};

test("each mode has its own steps, headline and the same plot", () => {
  for (const mode of ["dry", "humid", "rain"]) {
    const story = run({ mode });
    assert.equal(story.keys.length, STEP_KEYS[mode].length);
    assert.equal(story.steps.length, story.keys.length);
    assert.equal(story.row.id, "341792");
  }
  assert.equal(run({ mode: "rain" }).steps.length, 5);
  assert.notEqual(run({ mode: "dry" }).headline, run({ mode: "rain" }).headline);
});

test("the 10 mm roof example is 4,000 L, 2,500 L stored and 1,500 L overflow", () => {
  const story = run({ mode: "rain" });
  assert.match(story.result, /2,500 L added to storage/);
  assert.match(story.result, /1,500 L overflow/);
  assert.ok(story.steps[0].data.some(([, v]) => v === "4,000 L"));
});

test("stored rain is used once and runs down on later days", () => {
  const left = (day) => weatherPlan(data, DEFAULT_SCENARIO, { ...DEFAULT_WEATHER, mode: "rain", day }, "341792").ledger.endL;
  assert.equal(left(1), 2500);
  assert.equal(left(2), 0);
  assert.equal(left(4), 0);
});

test("zero machines and no stored rain leave only the well, and labels agree", () => {
  const story = run({ mode: "rain", useRain: false }, { ...DEFAULT_SCENARIO, units: 0 });
  assert.match(story.result, /0 L added to storage/);
  assert.equal(story.labels.fresh[1], "0 L/day");
  assert.equal(story.labels.rainIn[1], "0 L/day");
  assert.equal(story.labels.overflow[1], "0 L");
});

test("holding irrigation is reported separately from well water displaced", () => {
  const held = weatherPlan(data, DEFAULT_SCENARIO, { ...DEFAULT_WEATHER, mode: "rain", day: 1, hold: true }, "341792");
  assert.ok(held.heldIrrigationL > 0);
  assert.notEqual(held.heldIrrigationL, held.wellDisplacedL);
  assert.match(weatherStory(held).result, /irrigation held/);
});

test("the new quick controls tell the dry, humid and runoff stories using the selected inputs", () => {
  const dry = run({ mode: "dry", conservationPct: 10 });
  assert.match(dry.result, /11,250 L\/day.*1,250 L\/day in assumed losses avoided/);

  const humid = run({ mode: "humid" }, { units: 10, basis: "maximum", netPercent: 100 });
  assert.equal(humid.outputComparison.reference, 33000);
  assert.equal(humid.outputComparison.maximum, 60000);
  assert.match(humid.result, /60,000 L\/day reaches the tank/);

  const rain = run({ mode: "rain", runoffProtection: true });
  assert.ok(rain.steps.find(({ short }) => short === "Pooling").points.some((point) => point.includes("passing through a vegetated buffer")));
  assert.match(run({ mode: "rain", poolPct: 0, hold: true }).result, /no pooling shown/);
});
