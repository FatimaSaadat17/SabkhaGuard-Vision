// Weather scenarios for one selected plot. Every figure for the shared Ma Hawa supply comes from
// calculateWaterPlan() in water-allocation.mjs. This file only adds three explicit, labelled inputs
// the visitor controls: stored rainwater, a hold on irrigating a waterlogged area, and the day of the example.
// All rain, tank, roof and pooling values are examples, not measurements.
import { calculateWaterPlan } from "./water-allocation.mjs";

export const WEATHER_MODES = Object.freeze(["dry", "humid", "rain"]);
export const MAX_DAY = 7;
// Day 1 is the storm. After a storm the soil is checked first, so irrigation resumes on day 2.
export const FIRST_IRRIGATION_DAY = 2;

export const DEFAULT_WEATHER = Object.freeze({
  mode: "dry",
  day: 3,
  rainMm: 10,
  roofM2: 500,
  capturePct: 80,
  tankFreeL: 2500,
  useRain: true,
  poolPct: 20,
  hold: false,
});

// Each scenario opens on the day that tells its story.
export const DEFAULT_DAY = Object.freeze({ dry: 3, humid: 3, rain: 1 });

const bound = (value, min, max, name, integer = false) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new RangeError(`${name} must be ${integer ? "a whole number " : ""}from ${min} to ${max}.`);
  }
  return value;
};

export function validateWeather(input = {}) {
  const w = { ...DEFAULT_WEATHER, ...(input ?? {}) };
  if (!WEATHER_MODES.includes(w.mode)) throw new RangeError("Choose dry, humid or rain.");
  if (typeof w.useRain !== "boolean" || typeof w.hold !== "boolean") throw new RangeError("Switches must be true or false.");
  return {
    mode: w.mode,
    day: bound(w.day, 1, MAX_DAY, "Day", true),
    rainMm: bound(w.rainMm, 0, 200, "Rain depth"),
    roofM2: bound(w.roofM2, 0, 5000, "Roof area"),
    capturePct: bound(w.capturePct, 0, 100, "Capture rate", true),
    tankFreeL: bound(w.tankFreeL, 0, 100000, "Free tank space"),
    useRain: w.useRain,
    poolPct: bound(w.poolPct, 0, 90, "Waterlogged share", true),
    hold: w.hold,
  };
}

const round2 = (value) => Math.round(value * 100) / 100;

// One millimetre of rain on one square metre is one litre, before capture losses.
export function rainCapture({ rainMm, roofM2, capturePct, tankFreeL }) {
  const potentialL = round2(rainMm * roofM2 * capturePct / 100);
  const storedL = round2(Math.min(potentialL, tankFreeL));
  return { potentialL, storedL, overflowL: round2(potentialL - storedL) };
}

// The storm happens once, on day 1. Stored water is carried forward and used on irrigation days.
// needL is the freshwater the selected plot asks for each irrigation day.
export function rainLedger(weather, needL) {
  const event = rainCapture(weather);
  const days = [];
  let carried = 0;
  for (let day = 1; day <= weather.day; day += 1) {
    const startL = carried;
    const addedL = day === 1 && weather.useRain ? event.storedL : 0;
    const irrigating = day >= FIRST_IRRIGATION_DAY;
    const withdrawnL = irrigating ? round2(Math.min(startL + addedL, needL)) : 0;
    const endL = round2(startL + addedL - withdrawnL);
    days.push({ day, startL: round2(startL), addedL, withdrawnL, endL, irrigating });
    carried = endL;
  }
  return { event, days, today: days[days.length - 1] };
}

export function weatherPlan(data, scenario, weatherInput, plotId) {
  const weather = validateWeather(weatherInput);
  const farm = data.farms.find(({ id }) => id === plotId) ?? data.farms[0];
  const heldShare = weather.hold ? weather.poolPct / 100 : 0;
  // A hold is an explicit choice by the visitor: the waterlogged part of the plot is not irrigated.
  const adjusted = heldShare > 0
    ? { ...data, farms: data.farms.map((item) => (item.id === farm.id ? { ...item, demand: Math.round(item.demand * (1 - heldShare) * 100) / 100 } : item)) }
    : data;
  const baseline = calculateWaterPlan(adjusted, scenario);
  const base = baseline.rows.find(({ id }) => id === farm.id);
  const need = base.fullRequired;
  const ledger = rainLedger(weather, need);
  const today = ledger.today;
  // On the storm day irrigation is paused, so the plan shown is the next irrigation, using what the tank holds then.
  const preview = today.day < FIRST_IRRIGATION_DAY;
  const rainForPlan = preview ? Math.min(today.endL, need) : today.withdrawnL;
  const plan = calculateWaterPlan(adjusted, scenario, { prefilled: { [farm.id]: rainForPlan } });
  const row = plan.rows.find(({ id }) => id === farm.id);
  const heldIrrigationL = round2(farm.demand * heldShare);

  const covered = row.fullRequired > 0 && row.fullRequired - row.rain <= 0.005;
  const standby = row.alreadyMeetsTarget ? { state: "standby", reason: "no-need" }
    : row.given > 0.005 ? { state: "active", reason: "supplying" }
    : covered ? { state: "standby", reason: "rain" }
    : { state: "off", reason: plan.summary.available === 0 ? "no-supply" : "no-share" };

  return {
    weather, scenario: plan.scenario, plotId: farm.id, plan, row, baseRow: base,
    preview, irrigationDay: preview ? FIRST_IRRIGATION_DAY : today.day,
    event: ledger.event, ledger: today, history: ledger.days,
    sources: { mahawa: row.given, rain: row.rain, well: row.groundwater, total: round2(row.demand) },
    // Compared with supplying the same irrigation entirely from the well.
    wellDisplacedL: round2(row.given + row.rain),
    heldIrrigationL, standby,
    // With a hold, the waterlogged area takes no irrigation at all, so nothing is drawn from any source for it.
    areaStandby: heldShare > 0,
  };
}

// Compact, number-only facts for the two agents and the built-in guide.
export function weatherFacts(result) {
  const { weather, row, ledger, event, sources } = result;
  return {
    scenarioExample: "illustrative weather, mock water inputs, historical map screening",
    weather: weather.mode, day: weather.day, irrigationDay: result.irrigationDay, showsNextIrrigation: result.preview,
    plot: { id: row.id, mapOverlapPct: row.overlapPct, irrigationLitresPerDay: round2(row.demand), result: row.status,
      mixedEcwDsM: round2(row.mixedEcw), targetEcwDsM: row.targetEcw },
    rain: { rainMm: weather.rainMm, roofM2: weather.roofM2, capturePct: weather.capturePct, tankFreeL: weather.tankFreeL,
      potentialL: event.potentialL, storedL: event.storedL, overflowL: event.overflowL, used: weather.useRain },
    tank: { startL: ledger.startL, addedL: ledger.addedL, withdrawnL: ledger.withdrawnL, remainingL: ledger.endL },
    sourcesLitresPerDay: { maHawa: sources.mahawa, storedRain: sources.rain, well: round2(sources.well) },
    wellWaterDisplacedL: result.wellDisplacedL,
    irrigationHeldL: result.heldIrrigationL,
    poolingArea: { exampleSharePct: weather.poolPct, irrigationHeld: weather.hold, needsDrainageCheck: weather.mode === "rain" },
    maHawaMachine: result.standby, waterloggedAreaIrrigationHeld: result.areaStandby,
  };
}
