export const SUPPLY_BASES = Object.freeze({ reference: 3300, maximum: 6000 });
export const DEFAULT_SCENARIO = Object.freeze({ units: 10, basis: "reference", netPercent: 100 });
export const MAX_UNITS = 150;

export function validateScenario(scenario) {
  const { units, basis, netPercent } = scenario ?? {};
  if (!Number.isInteger(units) || units < 0 || units > MAX_UNITS ||
      typeof basis !== "string" || !Object.hasOwn(SUPPLY_BASES, basis) ||
      !Number.isInteger(netPercent) || netPercent < 0 || netPercent > 100) {
    throw new RangeError("Choose a published yield, 0–150 machines and 0–100% available output.");
  }
  return { units, basis, netPercent };
}

function claimFor(farm) {
  const { wellEcw, freshEcw, targetEcw, demand, overlapPct } = farm;
  if (![wellEcw, freshEcw, targetEcw, demand, overlapPct].every(Number.isFinite) ||
      Math.min(wellEcw, freshEcw, targetEcw, overlapPct) < 0 || demand <= 0 || overlapPct > 100) {
    throw new RangeError(`Invalid water inputs for plot ${farm.id}.`);
  }
  const alreadyMeetsTarget = wellEcw <= targetEcw;
  const unreachable = !alreadyMeetsTarget && freshEcw > targetEcw;
  const share = alreadyMeetsTarget || unreachable ? 0 : (wellEcw - targetEcw) / (wellEcw - freshEcw);
  const need = Math.min(demand, demand * share);
  return {
    ...farm, share, alreadyMeetsTarget, unreachable,
    priority: 0.65 * overlapPct + 35 * share,
    claim: Math.min(Math.floor(demand * 100 + 1e-8), Math.ceil(need * 100 - 1e-8)),
    allocated: 0,
  };
}

// Water-fill by priority × claim. Caps are settled before sharing the remaining supply.
// Allocate in hundredths of a litre so the displayed volumes add up without rounding overspend.
function fill(rows, supply) {
  let remaining = Math.min(supply, rows.reduce((sum, row) => sum + row.claim, 0));
  let active = rows.filter((row) => row.claim > 0);
  while (remaining > 0 && active.length) {
    const totalWeight = active.reduce((sum, row) => sum + row.claim * row.priority, 0);
    const proposals = active.map((row) => ({ row, amount: remaining * (row.claim * row.priority / totalWeight) }));
    const capped = proposals.filter(({ row, amount }) => amount >= row.claim);
    if (capped.length) {
      for (const { row } of capped) {
        row.allocated = Math.min(row.claim, remaining);
        remaining -= row.allocated;
      }
      active = active.filter((row) => row.allocated === 0);
      continue;
    }
    for (const { row, amount } of proposals) row.allocated = Math.floor(amount);
    const centsLeft = remaining - active.reduce((sum, row) => sum + row.allocated, 0);
    proposals.sort((a, b) => (b.amount - b.row.allocated) - (a.amount - a.row.allocated));
    for (const { row } of proposals.slice(0, centsLeft)) row.allocated += 1;
    break;
  }
}

export function calculateWaterPlan(data, input) {
  const scenario = validateScenario(input);
  if (data?.dataStatus !== "mock" || !Array.isArray(data.farms) || !data.farms.length) {
    throw new Error("The demo requires the published mock farm snapshot.");
  }
  const gross = scenario.units * SUPPLY_BASES[scenario.basis];
  const supplyCents = gross * scenario.netPercent;
  const claims = data.farms.map(claimFor).sort((a, b) =>
    b.priority - a.priority || a.screeningRank - b.screeningRank || a.id.localeCompare(b.id));
  fill(claims, supplyCents);

  const rows = claims.map(({ claim, allocated, ...farm }, index) => {
    const given = allocated / 100;
    const groundwater = farm.demand - given;
    const mixedEcw = (groundwater * farm.wellEcw + given * farm.freshEcw) / farm.demand;
    const status = farm.alreadyMeetsTarget ? "Already at target" : farm.unreachable ? "Unreachable target" :
      mixedEcw <= farm.targetEcw + 1e-9 ? "Target reached" : allocated > 0 ? "Partial supply" : "No supply";
    return { ...farm, rank: index + 1, given, groundwater, mixedEcw, status, required: claim / 100 };
  });
  const requiredCents = claims.reduce((sum, row) => sum + row.claim, 0);
  const allocatedCents = claims.reduce((sum, row) => sum + row.allocated, 0);
  return {
    dataStatus: "mock", scenario, rows,
    summary: {
      farms: rows.length, gross, available: supplyCents / 100, allocated: allocatedCents / 100,
      requested: requiredCents / 100, unmet: (requiredCents - allocatedCents) / 100,
      unused: (supplyCents - allocatedCents) / 100,
      targetsMet: rows.filter((row) => row.status === "Target reached").length,
      partial: rows.filter((row) => row.status === "Partial supply").length,
      unreachable: rows.filter((row) => row.unreachable).length,
      energyKwh: scenario.basis === "reference" ? gross * 0.35 : null,
    },
  };
}

export function planNotes({ scenario, summary }) {
  return [
    summary.available === 0 ? "Set a positive output scenario to see how freshwater could be shared." :
      summary.unmet > 0 ? "Start with a small trial on priority plots. Check which blends still miss their salt targets." :
        "This scenario supplies all reachable freshwater claims. Check the field inputs before selecting a pilot.",
    scenario.basis === "maximum" ? "Use the reference case for comparison and measure output under local temperature and humidity." :
      "Measure usable Ma Hawa output in Liwa and record downtime, storage and water reserved for other uses.",
    "Confirm the supplying well, test the water and soil, and set a target for each crop before applying a plan.",
  ];
}
