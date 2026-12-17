export const SUPPLY_BASES = Object.freeze({ reference: 3300, maximum: 6000 });
export const MAX_UNITS = 150;
export const MAX_CUSTOM_OUTPUT = 6000;

// Ma Hawa GEN-L datasheet: 350 Wh of electricity per litre produced. Independent of the
// machine's rated output, so it applies to every basis (reference, maximum and custom).
export const WH_PER_LITRE = 350;

// Full-cost-of-ownership defaults. The same AED 150k / AED 12k / 10-year figures already
// drive the Ma Hawa business card in experience.js, so both halves of the site agree.
export const DEFAULT_SCENARIO = Object.freeze({
  units: 10, basis: "reference", netPercent: 100,
  tariffAedPerKwh: 0.30, machineCostAed: 150000,
  upkeepAedPerYear: 12000, machineLifeYears: 10,
});

const bound = (value, min, max, name, integer = false) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new RangeError(`${name} must be ${integer ? "a whole number " : ""}from ${min} to ${max}.`);
  }
  return value;
};

// "custom" lets a visitor enter an example output per machine instead of a published figure.
// Cost inputs (tariff, machine price, upkeep, life) are optional and fall back to defaults.
export function validateScenario(scenario) {
  const { units, basis, netPercent, outputPerUnit,
          tariffAedPerKwh, machineCostAed, upkeepAedPerYear, machineLifeYears } = scenario ?? {};
  const custom = basis === "custom";
  const net = netPercent === undefined ? DEFAULT_SCENARIO.netPercent : netPercent;
  if (!Number.isInteger(units) || units < 0 || units > MAX_UNITS ||
      typeof basis !== "string" || !(custom || Object.hasOwn(SUPPLY_BASES, basis)) ||
      (custom && !(Number.isInteger(outputPerUnit) && outputPerUnit >= 0 && outputPerUnit <= MAX_CUSTOM_OUTPUT)) ||
      !Number.isInteger(net) || net < 0 || net > 100) {
    throw new RangeError("Choose a published yield, 0–150 machines and 0–100% available output.");
  }
  const cost = {
    tariffAedPerKwh: tariffAedPerKwh === undefined ? DEFAULT_SCENARIO.tariffAedPerKwh
      : bound(tariffAedPerKwh, 0, 10, "Electricity tariff"),
    machineCostAed: machineCostAed === undefined ? DEFAULT_SCENARIO.machineCostAed
      : bound(machineCostAed, 0, 10_000_000, "Machine cost"),
    upkeepAedPerYear: upkeepAedPerYear === undefined ? DEFAULT_SCENARIO.upkeepAedPerYear
      : bound(upkeepAedPerYear, 0, 1_000_000, "Upkeep fee"),
    machineLifeYears: machineLifeYears === undefined ? DEFAULT_SCENARIO.machineLifeYears
      : bound(machineLifeYears, 1, 30, "Machine life", true),
  };
  const base = custom ? { units, basis, netPercent: net, outputPerUnit } : { units, basis, netPercent: net };
  return { ...base, ...cost };
}

export const outputPerMachine = (scenario) => (scenario.basis === "custom" ? scenario.outputPerUnit : SUPPLY_BASES[scenario.basis]);

function claimFor(farm, prefilledLitres = 0) {
  const { wellEcw, freshEcw, targetEcw, demand, overlapPct } = farm;
  if (![wellEcw, freshEcw, targetEcw, demand, overlapPct].every(Number.isFinite) ||
      Math.min(wellEcw, freshEcw, targetEcw, overlapPct) < 0 || demand <= 0 || overlapPct > 100) {
    throw new RangeError(`Invalid water inputs for plot ${farm.id}.`);
  }
  const alreadyMeetsTarget = wellEcw <= targetEcw;
  const unreachable = !alreadyMeetsTarget && freshEcw > targetEcw;
  const share = alreadyMeetsTarget || unreachable ? 0 : (wellEcw - targetEcw) / (wellEcw - freshEcw);
  const need = Math.min(demand, demand * share);
  const fullClaim = Math.min(Math.floor(demand * 100 + 1e-8), Math.ceil(need * 100 - 1e-8));
  // Water the farm already holds (for example stored rain) is used first and lowers what it asks of the shared supply.
  const prefilled = Math.min(fullClaim, Math.max(0, Math.round(prefilledLitres * 100)));
  return {
    ...farm, share, alreadyMeetsTarget, unreachable,
    priority: 0.65 * overlapPct + 35 * share,
    claim: fullClaim - prefilled, fullClaim, prefilled,
    allocated: 0,
  };
}

// A plot gets its whole claim or nothing: a blend that stops short of the salt target is not a result.
// Smallest claim first brings the most plots to target, and priority breaks ties. Water that cannot
// finish another claim stays spare for a small job such as a nursery or young palms.
// Amounts are in hundredths of a litre so the displayed volumes add up without rounding overspend.
function fill(rows, supply) {
  let remaining = supply;
  const queue = rows.filter((row) => row.claim > 0)
    .sort((a, b) => a.claim - b.claim || b.priority - a.priority || a.id.localeCompare(b.id));
  for (const row of queue) {
    if (row.claim > remaining) break;
    row.allocated = row.claim;
    remaining -= row.claim;
  }
}

// Full cost of ownership per cubic metre of delivered Ma Hawa water. Energy tracks delivered
// litres (the README states output can be curtailed), not gross production. Capital and upkeep
// scale with the fleet, so an underused fleet raises the per-m³ cost — the honest signal that
// Ma Hawa water belongs on small high-value jobs, not bulk irrigation.
function costOfOwnership(scenario, allocatedLitres) {
  const tariff = scenario.tariffAedPerKwh;
  const dailyEnergy = allocatedLitres * (WH_PER_LITRE / 1000) * tariff;
  const dailyCapital = scenario.units * scenario.machineCostAed / (scenario.machineLifeYears * 365);
  const dailyUpkeep = scenario.units * scenario.upkeepAedPerYear / 365;
  const m3 = allocatedLitres / 1000;
  if (m3 <= 0) return { dailyEnergy, dailyCapital, dailyUpkeep, costPerM3: null };
  const costPerM3 = (dailyEnergy + dailyCapital + dailyUpkeep) / m3;
  return { dailyEnergy, dailyCapital, dailyUpkeep, costPerM3 };
}

// options.prefilled maps a plot id to litres of low-salt water it already has (e.g. stored rain). Default: none.
export function calculateWaterPlan(data, input, options = {}) {
  const scenario = validateScenario(input);
  if (data?.dataStatus !== "mock" || !Array.isArray(data.farms) || !data.farms.length) {
    throw new Error("The demo requires the published mock farm snapshot.");
  }
  const gross = scenario.units * outputPerMachine(scenario);
  const supplyCents = gross * scenario.netPercent;
  const claims = data.farms.map((farm) => claimFor(farm, options.prefilled?.[farm.id] ?? 0)).sort((a, b) =>
    b.priority - a.priority || a.screeningRank - b.screeningRank || a.id.localeCompare(b.id));
  fill(claims, supplyCents);

  const tariff = scenario.tariffAedPerKwh;
  const rows = claims.map(({ claim, fullClaim, prefilled, allocated, ...farm }, index) => {
    const given = allocated / 100;
    const rain = prefilled / 100;
    const groundwater = farm.demand - given - rain;
    const mixedEcw = (groundwater * farm.wellEcw + (given + rain) * farm.freshEcw) / farm.demand;
    const status = farm.alreadyMeetsTarget ? "Already at target" : farm.unreachable ? "Unreachable target" :
      mixedEcw <= farm.targetEcw + 1e-9 ? "Target reached" : allocated + prefilled > 0 ? "Partial supply" : "No supply";
    // Well water displaced = fresh Ma Hawa water + stored rain. Rain displaces a well litre but
    // costs no Ma Hawa energy, so this benefit-side figure can exceed the cost-side `given` alone.
    const wellDisplaced = given + rain;
    const energyKwh = given * (WH_PER_LITRE / 1000);
    const energyCostAed = energyKwh * tariff;
    return {
      ...farm, rank: index + 1, given, rain, groundwater, mixedEcw, status,
      required: claim / 100, fullRequired: fullClaim / 100,
      wellDisplaced, energyKwh, energyCostAed,
    };
  });
  const requiredCents = claims.reduce((sum, row) => sum + row.claim, 0);
  const allocatedCents = claims.reduce((sum, row) => sum + row.allocated, 0);
  const allocated = allocatedCents / 100;
  const { dailyEnergy, dailyCapital, dailyUpkeep, costPerM3 } = costOfOwnership(scenario, allocated);
  return {
    dataStatus: "mock", scenario, rows,
    summary: {
      farms: rows.length, gross, available: supplyCents / 100, allocated,
      requested: requiredCents / 100, unmet: (requiredCents - allocatedCents) / 100,
      unused: (supplyCents - allocatedCents) / 100,
      targetsMet: rows.filter((row) => row.status === "Target reached").length,
      partial: rows.filter((row) => row.status === "Partial supply").length,
      unreachable: rows.filter((row) => row.unreachable).length,
      // Energy now tracks allocated (curtailed) litres, not gross production, and is reported
      // for every basis since 350 Wh/L is independent of the machine's rated output.
      energyKwh: allocated * (WH_PER_LITRE / 1000),
      energyCostAed: dailyEnergy,
      capitalCostAedPerDay: dailyCapital,
      upkeepCostAedPerDay: dailyUpkeep,
      costPerM3: costPerM3,
      // Break-even well-water price: the farm's existing well water would have to cost at least
      // this much per m³ (pumping energy, aquifer depletion, yield loss) for blending to pay.
      breakEvenWellCostPerM3: costPerM3,
      rainUsed: rows.reduce((sum, row) => sum + row.rain, 0),
      wellDisplaced: rows.reduce((sum, row) => sum + row.wellDisplaced, 0),
    },
  };
}

export function planNotes({ scenario, summary }) {
  return [
    summary.available === 0 ? "Set a positive output scenario to see how freshwater could be shared." :
      summary.unmet > 0 ? "Trial only the plots this supply can bring fully to target, and use spare water on a nursery or young palms." :
        "This scenario supplies all reachable freshwater claims. Check the field inputs before selecting a pilot.",
    scenario.basis === "maximum" ? "Use the reference case for comparison and measure output under local temperature and humidity." :
      "Measure usable Ma Hawa output in Liwa and record downtime, storage and water reserved for other uses.",
    "Confirm the supplying well, test the water and soil, and set a target for each crop before applying a plan.",
  ];
}
