// Words and numbers for the four-step allocation walkthrough. Every figure comes from
// calculateWaterPlan() in water-allocation.mjs, so the panel, the 3D labels, the table and the
// guide all read the same plan. Nothing here calculates water volumes.
import { outputPerMachine } from "./water-allocation.mjs";

export const STEP_SHORT = ["Generate", "Share", "Mix", "Check"];

const n0 = (value) => Math.round(value).toLocaleString("en-US");
const n2 = (value) => (Math.round(value * 100) / 100).toFixed(2);

// What each optimizer status means for the visitor, in plain words.
function outcome(row) {
  const extra = Math.max(0, row.required - row.given);
  switch (row.status) {
    case "Target reached":
      return { ok: true, short: "reached", text: "The mix reaches the salt target." };
    case "Already at target":
      return { ok: true, short: "no need", text: "The well water already meets the target, so this plot needs no Ma Hawa water." };
    case "Unreachable target":
      return { ok: false, short: "unreachable", text: "The target is below the salt level of Ma Hawa water itself, so no mix can reach it." };
    case "Partial supply":
      return { ok: false, short: "short", text: `The mix is still saltier than the target. It needs about ${n0(extra)} L/day more Ma Hawa water.` };
    default:
      return { ok: false, short: "no supply", text: `No Ma Hawa water reaches this plot. It needs ${n0(row.required)} L/day to reach the target, and water goes only to plots it can bring all the way there.` };
  }
}

export function allocationStory(plan, plotId) {
  const { scenario, summary, rows } = plan;
  const row = rows.find((item) => item.id === plotId) ?? rows[0];
  const perMachine = outputPerMachine(scenario);
  const result = outcome(row);
  const sharePct = summary.available > 0 ? (100 * row.given) / summary.available : 0;
  const freshPct = (100 * row.given) / row.demand;
  const gap = row.mixedEcw - row.targetEcw;

  const fleet = `${n0(scenario.units)} × ${n0(perMachine)} L/day`;
  const net = scenario.netPercent < 100 ? ` × ${scenario.netPercent}% usable` : "";

  const labels = {
    machines: [`1 · ${scenario.units} machine${scenario.units === 1 ? "" : "s"}`, `${fleet}${net}`],
    supply: ["Shared supply", `${n0(summary.available)} L/day`],
    plot: [`Plot ${row.id}`, `gets ${n0(row.given)} of ${n0(row.required)} L/day`],
    fresh: ["Ma Hawa", `${n0(row.given)} L/day`],
    well: ["Brackish well", `${n0(row.groundwater)} L/day`],
    tank: ["3 · Blend tank", `${n0(row.demand)} L/day`],
    crops: ["Tank to crops", `${n0(row.demand)} L/day`],
    check: [`4 · Mix ${n2(row.mixedEcw)} dS/m`, `target ${n2(row.targetEcw)} · ${result.short}`],
  };

  const steps = [
    {
      short: STEP_SHORT[0],
      title: "1 · Generate water",
      points: [
        `${n0(scenario.units)} Ma Hawa machine${scenario.units === 1 ? "" : "s"} at ${n0(perMachine)} L/day each make ${n0(summary.gross)} L/day.`,
        summary.available === 0 && summary.gross === 0
          ? "Nothing flows into the shared supply."
          : scenario.netPercent < 100
          ? `Only ${scenario.netPercent}% is counted as usable for farms, so ${n0(summary.available)} L/day flows into the shared supply.`
          : "All of it flows into one shared supply tank.",
        scenario.units === 0 ? "With no machines, nothing reaches the shared supply, so every plot waters with well water only." : "Change the machine count beside the model and watch this number and the arrows follow.",
      ],
      data: [
        ["Machines", n0(scenario.units)],
        ["Output per machine", `${n0(perMachine)} L/day`],
        ["Made per day", `${n0(summary.gross)} L/day`],
        ["Into shared supply", `${n0(summary.available)} L/day`],
      ],
    },
    {
      short: STEP_SHORT[1],
      title: "2 · Share the supply",
      points: [
        `The optimizer serves the ${summary.farms} shortlisted plots from the smallest fresh-water need upward, so as many as possible reach their salt target.`,
        "A plot gets its full need or nothing. Water too small to finish another plot stays spare, for example for a nursery or young palms.",
        `Plot ${row.id} ranks ${row.rank} of ${summary.farms}: ${n2(row.overlapPct)}% of it overlaps the mapped risk, it needs ${n0(row.required)} L/day and receives ${n0(row.given)} L/day.`,
      ],
      data: [
        ["Mapped risk (historical)", `${n2(row.overlapPct)}% of plot`],
        ["Fresh water needed", `${n0(row.required)} L/day`],
        ["Plot receives", `${n0(row.given)} L/day`],
        ["Share of the supply", `${n2(sharePct)}%`],
        ["Shared in total", `${n0(summary.allocated)} of ${n0(summary.available)}`],
        summary.unmet > 0 ? ["Still short, all plots", `${n0(summary.unmet)} L/day`] : ["Left unused", `${n0(summary.unused)} L/day`],
        ["Plots at target", `${summary.targetsMet} of ${summary.farms}`],
        ["Spare water", `${n0(summary.unused)} L/day`],
      ],
    },
    {
      short: STEP_SHORT[2],
      title: "3 · Mix the two sources",
      points: [
        row.given > 0
          ? `Cyan arrows bring ${n0(row.given)} L/day from Ma Hawa. Amber arrows bring ${n0(row.groundwater)} L/day from the well.`
          : `No cyan Ma Hawa arrows, because this plot receives 0 L/day. Amber arrows bring ${n0(row.groundwater)} L/day from the well.`,
        `They meet in the tank, and ${n0(row.demand)} L/day flows on to the crops. Irrigation demand stays the same.`,
        row.given === 0 ? "No Ma Hawa water for this plot, so the tank passes well water straight through." : `${n2(freshPct)}% of the crop's water is Ma Hawa water.`,
      ],
      data: [
        ["From Ma Hawa", `${n0(row.given)} L/day`],
        ["From the well", `${n0(row.groundwater)} L/day`],
        ["To the crops", `${n0(row.demand)} L/day`],
        ["Ma Hawa share", `${n2(freshPct)}%`],
      ],
    },
    {
      short: STEP_SHORT[3],
      title: "4 · Check the result",
      points: [
        `Estimated mix: ${n2(row.mixedEcw)} dS/m. Mock crop target: ${n2(row.targetEcw)} dS/m. Higher means saltier.`,
        result.text,
        `This plot displaces ${n0(row.wellDisplaced)} L/day of well water. At the example tariff it costs about ${n2(row.energyCostAed)} AED/day in electricity to do so.`,
        "Well salt levels, targets, demand and the tariff are mock values. Field tests would replace them.",
      ],
      data: [
        ["Mix salinity", `${n2(row.mixedEcw)} dS/m`],
        ["Crop target", `${n2(row.targetEcw)} dS/m`],
        [result.ok ? "Under target by" : "Over target by", `${n2(Math.abs(gap))} dS/m`],
        ["Well water displaced", `${n0(row.wellDisplaced)} L/day`],
        ["Energy used", `${n2(row.energyKwh)} kWh/day`],
        ["Energy cost", `${n2(row.energyCostAed)} AED/day`],
        ["Result", row.status],
      ],
    },
  ];

  return { row, result, labels, steps, freshPct, sharePct };
}

// Short facts for the built-in guide, so its answers match the model.
export function plotFacts(plan, plotId) {
  const { row, result } = allocationStory(plan, plotId);
  const s = plan.summary;
  return {
    id: row.id,
    given: row.given,
    required: row.required,
    well: row.groundwater,
    wellDisplaced: row.wellDisplaced,
    energyCostAed: row.energyCostAed,
    energyKwh: row.energyKwh,
    awgElectricityAedPerM3: s.awgElectricityAedPerM3,
    roElectricityAedPerM3: s.roElectricityAedPerM3,
    mixedEcw: row.mixedEcw,
    targetEcw: row.targetEcw,
    status: row.status,
    costPerM3: s.costPerM3,
    breakEvenWellCostPerM3: s.breakEvenWellCostPerM3,
    summaryLine: `Plot ${row.id}: ${n0(row.given)} L/day from Ma Hawa and ${n0(row.groundwater)} L/day from the well give an estimated ${n2(row.mixedEcw)} dS/m against a ${n2(row.targetEcw)} dS/m target. ${result.text}`,
  };
}
