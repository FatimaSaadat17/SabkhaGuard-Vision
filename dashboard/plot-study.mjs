import { SUPPLY_BASES, WH_PER_LITRE } from "./water-allocation.mjs";

// A dedicated, single-plot trial. Hold crop delivery fixed and vary the
// volume lost on the well line upstream of the freshwater mixing tank.
export function compareOptions(farm, leakPercent, units) {
  const { demand, wellEcw, freshEcw, targetEcw } = farm;
  if (![demand, wellEcw, freshEcw, targetEcw, leakPercent].every(Number.isFinite) ||
      demand <= 0 || freshEcw < 0 || targetEcw < freshEcw || wellEcw <= targetEcw ||
      leakPercent < 0 || leakPercent >= 100 || !Number.isInteger(units) || units < 0) {
    throw new RangeError("Expected a reachable blend and a valid supply scenario.");
  }
  const needed = demand * (wellEcw - targetEcw) / (wellEcw - freshEcw);
  const available = units * SUPPLY_BASES.reference;
  function option(label, repaired, blend) {
    const fresh = blend ? Math.min(needed, available) : 0;
    const delivered = demand - fresh;
    const pumped = repaired ? delivered : delivered / (1 - leakPercent / 100);
    const ec = (delivered * wellEcw + fresh * freshEcw) / demand;
    return { label, repaired, blend, delivered, fresh, pumped, lost: pumped - delivered, ec, energy: fresh * WH_PER_LITRE / 1000 };
  }
  const rows = [
    option("Well only", false, false),
    option("Repair only", true, false),
    option("Blend only", false, true),
    option("Repair + blend", true, true),
  ];
  return {
    rows, needed, shortfall: Math.max(0, needed - available),
    unitsNeeded: Math.ceil(needed / SUPPLY_BASES.reference),
    pumpReduction: rows[0].pumped - rows[3].pumped,
  };
}

export function readingsCsv(record, id) {
  const plot = record.plots[id];
  return [
    "plot_id,year,months,mean_ndvi,valid_plot_cells,region_median_ndvi,region_cells,grid_metres",
    ...plot.seasons.map((entry, i) => [
      id, record.years[i], "Jan-Mar", entry.ndvi, entry.valid, record.region.median[i], record.region.cells, 60,
    ].join(",")),
  ].join("\r\n") + "\r\n";
}

// Compare equal seasonal windows. A missing season must never become a zero.
export function windowChange(plot) {
  const observations = plot.seasons.map(s => s.valid === plot.cells.length ? s.ndvi : null);
  const first = observations.slice(0, 3);
  const last = observations.slice(-3);
  if (observations.length < 6 || ![...first, ...last].every(Number.isFinite)) return null;
  const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
  return mean(last) - mean(first);
}
