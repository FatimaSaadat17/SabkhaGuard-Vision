import assert from "node:assert/strict";
import test from "node:test";
import data from "../dashboard/data/allocation-farms.json" with { type: "json" };
import { calculateWaterPlan, validateScenario } from "../dashboard/water-allocation.mjs";
import { DEFAULT_WEATHER, rainCapture, rainLedger, validateWeather, weatherFacts, weatherPlan } from "../dashboard/weather-model.mjs";

const PLOT = "341792";
const ten = { units: 10, basis: "reference", netPercent: 100 };
const none = { units: 0, basis: "reference", netPercent: 100 };
const storm = (extra = {}) => ({ ...DEFAULT_WEATHER, mode: "rain", day: 1, ...extra });

test("10 mm on a 500 m2 roof at 80% capture is 4,000 L, of which a 2,500 L tank keeps 2,500 L", () => {
  assert.deepEqual(rainCapture(DEFAULT_WEATHER), { potentialL: 4000, storedL: 2500, overflowL: 1500 });
  assert.deepEqual(rainCapture({ ...DEFAULT_WEATHER, tankFreeL: 9000 }), { potentialL: 4000, storedL: 4000, overflowL: 0 });
  assert.equal(rainCapture({ ...DEFAULT_WEATHER, rainMm: 0 }).storedL, 0);
});

test("the storm is counted once: day 1 stores, day 2 uses it, later days start empty", () => {
  const need = 10373.91;
  const { days } = rainLedger({ ...storm(), day: 4 }, need);
  assert.deepEqual(days.map((d) => [d.startL, d.addedL, d.withdrawnL, d.endL]), [
    [0, 2500, 0, 2500], [2500, 0, 2500, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
  const total = days.reduce((sum, d) => sum + d.addedL, 0);
  assert.equal(total, 2500);
});

test("a bigger tank carries unused water forward and the withdrawal never exceeds the plot's need", () => {
  const { days } = rainLedger({ ...storm(), day: 3, tankFreeL: 40000, roofM2: 4000 }, 10000);
  assert.deepEqual(days.map((d) => d.endL), [32000, 22000, 12000]);
  assert.equal(days[1].withdrawnL, 10000);
});

test("storm day shows the next irrigation without drawing the tank down", () => {
  const result = weatherPlan(data, ten, storm(), PLOT);
  assert.equal(result.preview, true);
  assert.equal(result.ledger.addedL, 2500);
  assert.equal(result.ledger.withdrawnL, 0);
  assert.equal(result.ledger.endL, 2500);
  assert.equal(result.row.rain, 2500);
  const { row } = result;
  assert.equal(Math.round((row.given + row.rain + row.groundwater) * 100) / 100, row.demand);
});

test("stored rainwater is used first, so it lowers the Ma Hawa share and raises the displaced well water", () => {
  const withRain = weatherPlan(data, ten, storm({ day: 2 }), PLOT);
  const without = weatherPlan(data, ten, storm({ day: 2, useRain: false }), PLOT);
  assert.equal(withRain.ledger.withdrawnL, 2500);
  assert.equal(withRain.ledger.endL, 0);
  assert.equal(without.row.rain, 0);
  // Ten machines already cover this plot, so stored rain saves Ma Hawa water for others.
  assert.ok(withRain.row.given < without.row.given);
  assert.ok(withRain.wellDisplacedL >= without.wellDisplacedL - 0.01);
  const solo = calculateWaterPlan(data, ten).rows.find(({ id }) => id === PLOT);
  assert.equal(without.row.given, solo.given);
});

test("zero machines and no usable rain leave both sources at zero and the plot on well water", () => {
  const result = weatherPlan(data, none, storm({ day: 2, useRain: false }), PLOT);
  assert.equal(result.sources.mahawa, 0);
  assert.equal(result.sources.rain, 0);
  assert.equal(result.sources.well, 12500);
  assert.equal(result.row.status, "No supply");
  assert.equal(result.standby.state, "off");
  const plain = calculateWaterPlan(data, none).rows.find(({ id }) => id === PLOT);
  assert.equal(result.row.mixedEcw, plain.mixedEcw);
});

test("holding irrigation on the waterlogged area lowers demand, and the saving is reported apart from displaced well water", () => {
  const held = weatherPlan(data, ten, storm({ day: 2, hold: true, poolPct: 20 }), PLOT);
  assert.equal(held.heldIrrigationL, 2500);
  assert.equal(held.row.demand, 10000);
  assert.equal(held.sources.total, 10000);
  assert.ok(Math.abs(held.wellDisplacedL - held.row.given - held.row.rain) < 0.01);
  const open = weatherPlan(data, ten, storm({ day: 2 }), PLOT);
  assert.equal(open.heldIrrigationL, 0);
});

test("dry-spell conservation changes only the selected farm and is separate from source substitution", () => {
  const dry = { ...DEFAULT_WEATHER, conservationPct: 10, hold: true };
  const result = weatherPlan(data, ten, dry, PLOT);
  const unadjusted = weatherPlan(data, ten, DEFAULT_WEATHER, PLOT);
  assert.equal(result.baselineIrrigationL, 12500);
  assert.equal(result.conservedIrrigationL, 1250);
  assert.equal(result.sources.total, 11250);
  assert.equal(result.heldIrrigationL, 0);
  assert.equal(result.wellDisplacedL, result.row.given + result.row.rain);
  assert.equal(weatherFacts(result).avoidableIrrigationLitresPerDay, 1250);
  for (const row of unadjusted.plan.rows.filter(({ id }) => id !== PLOT)) {
    assert.equal(result.plan.rows.find(({ id }) => id === row.id).demand, row.demand);
  }
  assert.equal(weatherPlan(data, ten, storm({ conservationPct: 10 }), PLOT).conservedIrrigationL, 0);
  assert.throws(() => validateWeather({ conservationPct: 31 }), RangeError);
});

test("runoff protection is illustrative and leaves rain volumes and the allocation unchanged", () => {
  const bare = weatherPlan(data, ten, storm(), PLOT);
  const protectedField = weatherPlan(data, ten, storm({ runoffProtection: true }), PLOT);
  assert.deepEqual(protectedField.event, bare.event);
  assert.deepEqual(protectedField.plan, bare.plan);
  assert.deepEqual(weatherFacts(protectedField).runoff, { protectionShown: true, diagramOnly: true });
  assert.throws(() => validateWeather({ runoffProtection: "true" }), RangeError);
});

test("the Ma Hawa machine is on standby when stored rain covers the need or nothing is irrigated", () => {
  const covered = weatherPlan(data, ten, storm({ day: 2, tankFreeL: 90000, roofM2: 5000, rainMm: 100 }), PLOT);
  assert.equal(covered.row.given, 0);
  assert.deepEqual(covered.standby, { state: "standby", reason: "rain" });
  const held = weatherPlan(data, ten, storm({ day: 2, hold: true, poolPct: 90 }), PLOT);
  assert.equal(held.areaStandby, true);
  assert.equal(held.row.demand, 1250);
  assert.equal(weatherPlan(data, ten, storm({ day: 2 }), PLOT).areaStandby, false);
  assert.throws(() => validateWeather({ poolPct: 100 }), RangeError);
  assert.equal(weatherPlan(data, ten, storm({ day: 2, useRain: false }), PLOT).standby.state, "active");
});

test("custom output per machine feeds the same optimizer", () => {
  const custom = validateScenario({ units: 4, basis: "custom", outputPerUnit: 2000, netPercent: 100 });
  assert.equal(calculateWaterPlan(data, custom).summary.available, 8000);
  assert.throws(() => validateScenario({ units: 4, basis: "custom", netPercent: 100 }), RangeError);
  assert.throws(() => validateScenario({ units: 4, basis: "custom", outputPerUnit: 7000, netPercent: 100 }), RangeError);
});

test("weather input is validated and the facts match the calculation", () => {
  assert.throws(() => validateWeather({ mode: "snow" }), RangeError);
  assert.throws(() => validateWeather({ capturePct: 120 }), RangeError);
  assert.throws(() => validateWeather({ day: 0 }), RangeError);
  const result = weatherPlan(data, ten, storm({ day: 2 }), PLOT);
  const facts = weatherFacts(result);
  assert.equal(facts.rain.storedL, 2500);
  assert.equal(facts.rain.overflowL, 1500);
  assert.equal(facts.sourcesLitresPerDay.maHawa, result.row.given);
  assert.equal(facts.plot.mixedEcwDsM, Math.round(result.row.mixedEcw * 100) / 100);
  assert.equal(JSON.stringify(facts).includes("undefined"), false);
});
