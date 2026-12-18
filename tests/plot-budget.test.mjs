import test from "node:test";
import assert from "node:assert/strict";
import data from "../dashboard/data/allocation-farms.json" with { type: "json" };
import { BUDGET_DEFAULTS, budgetCsv, plotBudget } from "../dashboard/plot-budget.mjs";

const farm = data.farms.find(f => f.id === "341792");
const estimate = (settings = {}, units = 1, leak = 10) =>
  plotBudget(farm, leak, units, { ...BUDGET_DEFAULTS, ...settings });
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, `${a} vs ${b}`);

test("FRM5 annual budget holds delivery constant and leaves the repair quote open", () => {
  const plan = estimate();
  const [well, repair, blend, both] = plan.rows;
  close(well.total, 12.5 / 0.9 * 365 * 0.5 * 0.045);
  close(repair.beforeRepair, 102.65625);
  close(plan.avoidedM3, 506.94444444444);
  close(plan.repairCeiling, 11.40625);
  close(blend.beforeRepair, 46054.825);
  close(both.beforeRepair, 46046.43);
  assert.equal(repair.total, null);
  assert.equal(both.total, null);
  assert.ok(plan.rows.every(row => !row.meetsTarget));
  const quoted = estimate({ repair: 125 });
  close(quoted.rows[1].total, 227.65625);
  close(quoted.rows[3].total, 46171.43);
  close(quoted.rows[0].total, well.total);
  close(quoted.rows[2].total, blend.total);
});

test("seasonal operation still pays annual fixed costs and energy only for delivered water", () => {
  const { rows } = estimate({ days: 90, price: 100000, life: 5, upkeep: 1000, tariff: 0.30 }, 4);
  const blend = rows[2];
  close(blend.ownership, 84000);
  close(blend.machinePower, 90 * blend.fresh * 0.35 * 0.30);
  assert.ok(blend.fresh < 4 * 3300);
  assert.ok(blend.meetsTarget);
  close(rows[0].ownership, 0);
  close(estimate({ tariff: 0 }, 1).rows[2].total, 27000);
});

test("no leak means no repair, and zero machines incur no ownership cost across all 25 plots", () => {
  for (const f of data.farms) {
    const plan = plotBudget(f, 0, 0, { ...BUDGET_DEFAULTS, repair: 125 });
    assert.equal(plan.avoidedM3, 0);
    assert.equal(plan.repairCeiling, 0);
    for (const row of plan.rows) close(row.total, plan.rows[0].total);
  }
});

test("export distinguishes missing and zero quotes and agrees with the displayed totals", () => {
  const rows = budgetCsv(estimate()).trimEnd().split("\r\n").map(r => r.split(","));
  assert.equal(rows.length, 5);
  assert.ok(rows.every(r => r.length === rows[0].length));
  assert.deepEqual(rows[2].slice(-2), ["", ""]);
  assert.equal(rows[3].at(-1), "46054.83");
  assert.match(budgetCsv(estimate({ repair: 0 })), /102.66,0,102.66/);
  assert.match(rows[1].join(","), /^illustrative,341792/);
});

test("missing, negative and invalid inputs cannot produce a plausible budget", () => {
  for (const settings of [{ tariff: NaN }, { pumpKwh: -1 }, { days: 0 }, { days: 365.5 },
    { days: 366 }, { life: 0 }, { upkeep: -1 }, { price: Infinity }, { repair: -5 }]) {
    assert.throws(() => estimate(settings), RangeError);
  }
});
