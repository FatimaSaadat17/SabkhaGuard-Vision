import { compareOptions } from "./plot-study.mjs";
import { DEFAULT_SCENARIO, SUPPLY_BASES, WH_PER_LITRE } from "./water-allocation.mjs";

// Separate from the shared fleet. The farm bears the full annual fixed costs
// of its dedicated machines even if irrigation runs only part of the year.
export const BUDGET_DEFAULTS = Object.freeze({
  days: 365, tariff: 0.045, pumpKwh: 0.5, repair: null,
  price: DEFAULT_SCENARIO.machineCostAed,
  upkeep: DEFAULT_SCENARIO.upkeepAedPerYear,
  life: DEFAULT_SCENARIO.machineLifeYears,
});

export function plotBudget(farm, leak, units, assumptions = BUDGET_DEFAULTS) {
  const { days, tariff, pumpKwh, repair, price, upkeep, life } = assumptions;
  const valid = (value, max) => Number.isFinite(value) && value >= 0 && value <= max;
  if (!Number.isInteger(days) || days < 1 || days > 365 ||
      !valid(tariff, 10) || !valid(pumpKwh, 100) ||
      (repair !== null && !valid(repair, 10000000)) ||
      !valid(price, 10000000) || !valid(upkeep, 1000000) ||
      !Number.isInteger(life) || life < 1 || life > 30) {
    throw new RangeError("Check the farm budget inputs.");
  }
  const trial = compareOptions(farm, leak, units);
  const rows = trial.rows.map(row => {
    const pumpedM3 = row.pumped * days / 1000;
    const pumpPower = pumpedM3 * pumpKwh * tariff;
    const machinePower = row.energy * days * tariff;
    const ownership = row.blend ? units * (price / life + upkeep) : 0;
    const beforeRepair = pumpPower + machinePower + ownership;
    const repairCost = row.repaired && leak > 0 ? repair : 0;
    return {
      ...row, pumpedM3, pumpPower, machinePower, ownership, beforeRepair, repairCost,
      total: repairCost === null ? null : beforeRepair + repairCost,
      meetsTarget: row.ec <= farm.targetEcw + 1e-9,
    };
  });
  const [well, fixed] = rows;
  return {
    rows, farm, leak, units, assumptions,
    avoidedM3: well.pumpedM3 - fixed.pumpedM3,
    repairCeiling: well.pumpPower - fixed.pumpPower,
  };
}

// All labels are fixed by compareOptions. No free-text inputs enter the file.
const csvMoney = new Intl.NumberFormat("en-US", {
  useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: 2,
}).format;

export function budgetCsv({ farm, leak, units, assumptions, rows }) {
  const { days, tariff, pumpKwh, price, upkeep, life } = assumptions;
  const header = [
    "status", "plot_id", "option", "irrigation_days", "litres_per_day", "initial_leak_pct",
    "tariff_aed_kwh", "pump_kwh_m3", "machines", "reference_l_per_machine_day",
    "machine_wh_l", "purchase_aed_each", "upkeep_aed_each_year", "life_years",
    "well_ecw", "fresh_ecw", "target_ecw", "mixed_ecw", "target_met", "pumped_m3_year",
    "machine_m3_year", "pump_power_aed", "machine_power_aed", "annual_equipment_and_upkeep_aed",
    "before_repair_aed", "repair_quote_aed", "year_one_annualised_aed",
  ];
  return [header, ...rows.map(row => [
    "illustrative", farm.id, row.label, days, farm.demand, leak, tariff, pumpKwh,
    row.blend ? units : 0, SUPPLY_BASES.reference, WH_PER_LITRE, price, upkeep, life,
    farm.wellEcw, farm.freshEcw, farm.targetEcw, row.ec.toFixed(4), row.meetsTarget,
    row.pumpedM3.toFixed(3), (row.fresh * days / 1000).toFixed(3),
    csvMoney(row.pumpPower), csvMoney(row.machinePower), csvMoney(row.ownership),
    csvMoney(row.beforeRepair), row.repairCost ?? "", row.total === null ? "" : csvMoney(row.total),
  ])].map(row => row.join(",")).join("\r\n") + "\r\n";
}
