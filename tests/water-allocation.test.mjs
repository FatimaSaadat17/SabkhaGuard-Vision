import assert from "node:assert/strict";
import test from "node:test";
import data from "../dashboard/data/allocation-farms.json" with { type: "json" };
import { GET, POST } from "../api/allocation-plan.mjs";
import { calculateWaterPlan, DEFAULT_SCENARIO } from "../dashboard/water-allocation.mjs";
import { allowRequest, MAX_PER_WINDOW } from "../server/rate-limit.mjs";

const cents = (litres) => Math.round(litres * 100);
const request = (scenario) => new Request("https://demo.example/api/allocation-plan", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(scenario),
});

test("the reference scenario conserves supply, preserves fixed irrigation and caps each claim", () => {
  const { summary, rows } = calculateWaterPlan(data, DEFAULT_SCENARIO);
  assert.equal(rows.length, 25);
  assert.equal(summary.available, 33000);
  assert.equal(summary.targetsMet, 3);
  assert.equal(summary.partial, 0);
  assert.equal(cents(summary.allocated) + cents(summary.unused), cents(summary.available));
  assert.equal(rows.reduce((sum, row) => sum + cents(row.given), 0), cents(summary.allocated));
  assert.equal(cents(summary.requested), cents(summary.allocated) + cents(summary.unmet));
  for (const row of rows) {
    assert.ok(row.given <= row.required);
    assert.ok(Math.abs(row.groundwater + row.given - row.demand) < 1e-6);
    assert.ok(row.given === 0 || row.given === row.required, "a plot gets its whole need or nothing");
  }
});

test("zero output, operational reserve and full supply produce consistent outcomes", () => {
  const run = (scenario) => calculateWaterPlan(data, { ...DEFAULT_SCENARIO, ...scenario }).summary;
  assert.equal(run({ units: 0 }).allocated, 0);
  assert.equal(run({ basis: "maximum", netPercent: 50 }).available, 30000);
  const full = run({ basis: "maximum", units: 150 });
  assert.equal(full.targetsMet, 25);
  assert.equal(full.allocated, full.requested);
  assert.equal(cents(full.allocated) + cents(full.unused), cents(full.available));
});

test("whole plots are filled smallest first, spare water is kept, and impossible blends are excluded", () => {
  const reference = { name: "Example", community: "Liwa", wellEcw: 7, freshEcw: 1, targetEcw: 4, demand: 1000 };
  const farms = [
    { ...reference, id: "A", screeningRank: 1, overlapPct: 100 },
    { ...reference, id: "B", screeningRank: 2, overlapPct: 0, demand: 2000 },
    { ...reference, id: "C", screeningRank: 3, overlapPct: 100, freshEcw: 5 },
  ];
  const plan = calculateWaterPlan({ dataStatus: "mock", farms }, { units: 1, basis: "maximum", netPercent: 15 });
  const byId = Object.fromEntries(plan.rows.map((row) => [row.id, row]));
  assert.equal(byId.A.given, 500);
  assert.equal(byId.A.status, "Target reached");
  assert.equal(byId.B.given, 0);
  assert.equal(byId.B.status, "No supply");
  assert.equal(plan.summary.unused, 400);
  assert.equal(byId.C.given, 0);
  assert.equal(byId.C.status, "Unreachable target");
});

test("the Vercel handler validates scenarios and calculates a plan without a Groq key", async (t) => {
  const original = process.env.GROQ_API_KEY;
  t.after(() => { if (original === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = original; });
  delete process.env.GROQ_API_KEY;
  assert.equal((await GET().json()).agentConfigured, false);
  assert.equal((await POST(request({ ...DEFAULT_SCENARIO, units: "10" }))).status, 400);
  assert.equal((await POST(request({ ...DEFAULT_SCENARIO, basis: ["reference"] }))).status, 400);
  const response = await POST(request(DEFAULT_SCENARIO));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.agent, "not-configured");
  assert.equal(result.plan.summary.available, 33000);
  assert.equal(result.recommendations.length, 3);
});

test("Qwen invokes the bounded allocation tool and sees the computed results", async (t) => {
  const original = process.env.GROQ_API_KEY;
  t.after(() => { if (original === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = original; });
  process.env.GROQ_API_KEY = "test-key";
  const seen = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
    const payload = JSON.parse(options.body);
    seen.push(payload);
    if (seen.length === 1) return Response.json({ choices: [{ message: {
      tool_calls: [{ id: "allocate", type: "function", function: { name: "run_liwa_allocation", arguments: "{}" } }],
    } }] });
    return Response.json({ choices: [{ message: { content: JSON.stringify({ bullets: [
      "Check the top-ranked plots first.", "Compare the available water with the shortfall.", "Measure the supplying well and confirm daily irrigation demand.",
    ] }) } }] });
  });
  const { agent, plan, recommendations } = await (await POST(request({ ...DEFAULT_SCENARIO, units: 5 }))).json();
  assert.equal(agent, "qwen");
  assert.equal(seen.length, 2);
  assert.equal(seen[0].model, "qwen/qwen3.8-27b");
  assert.equal(seen[0].tool_choice, "required");
  const grounding = JSON.parse(seen[1].messages.at(-1).content);
  assert.equal(grounding.summary.available, 16500);
  assert.equal(plan.summary.allocated, grounding.summary.allocated);
  assert.equal(recommendations.length, 3);
});

test("the AI routes stop one client after ten calls a minute", () => {
  const from = (ip) => new Request("https://demo.example/api/guide", { headers: { "x-real-ip": ip } });
  for (let i = 0; i < MAX_PER_WINDOW; i += 1) assert.equal(allowRequest(from("a"), 1000), true);
  assert.equal(allowRequest(from("a"), 1000), false);
  assert.equal(allowRequest(from("b"), 1000), true);
  assert.equal(allowRequest(from("a"), 62000), true);
});

const round2 = (value) => Math.round(value * 100) / 100;

test("well water displaced equals Ma Hawa water plus stored rain for every plot", () => {
  const plan = calculateWaterPlan(data, DEFAULT_SCENARIO);
  for (const row of plan.rows) {
    assert.ok(Math.abs(row.wellDisplaced - (row.given + row.rain)) < 1e-6, `${row.id}: displaced = given + rain`);
    assert.equal(row.groundwater + row.wellDisplaced, row.demand, "displaced + groundwater = demand");
  }
  assert.ok(Math.abs(plan.summary.wellDisplaced - plan.rows.reduce((s, r) => s + r.wellDisplaced, 0)) < 1e-6);
});

test("energy tracks allocated litres, not gross production, and is reported for every basis", () => {
  // The default scenario allocates 30,902.49 L/day from 33,000 L gross. Energy must follow delivered
  // water, not produced water, because the README states output can be curtailed.
  const reference = calculateWaterPlan(data, DEFAULT_SCENARIO);
  assert.equal(round2(reference.summary.energyKwh), round2(reference.summary.allocated * 0.35));
  assert.ok(reference.summary.energyKwh < reference.summary.gross * 0.35, "energy is curtailed, not gross");
  for (const basis of ["maximum", "custom"]) {
    const scenario = basis === "maximum" ? { units: 10, basis: "maximum" } : { units: 10, basis: "custom", outputPerUnit: 4000 };
    const plan = calculateWaterPlan(data, scenario);
    assert.equal(typeof plan.summary.energyKwh, "number", `energy is reported for ${basis}`);
    assert.equal(round2(plan.summary.energyKwh), round2(plan.summary.allocated * 0.35));
  }
});

test("cost per m³ is the full cost of ownership and scales linearly with the tariff", () => {
  const base = calculateWaterPlan(data, DEFAULT_SCENARIO);
  const doubled = calculateWaterPlan(data, { ...DEFAULT_SCENARIO, tariffAedPerKwh: 0.60 });
  const m3 = base.summary.allocated / 1000;
  const dailyEnergy = base.summary.allocated * 0.35 * 0.30;
  const dailyCapital = 10 * 150000 / (10 * 365);
  const dailyUpkeep = 10 * 12000 / 365;
  assert.ok(Math.abs(base.summary.costPerM3 - (dailyEnergy + dailyCapital + dailyUpkeep) / m3) < 1e-6);
  // Doubling the tariff only doubles the energy term; capital and upkeep are unchanged.
  const energyDelta = (doubled.summary.costPerM3 - base.summary.costPerM3) * m3;
  assert.ok(Math.abs(energyDelta - dailyEnergy) < 1e-3, "tariff change moves only the energy term");
  assert.equal(base.summary.breakEvenWellCostPerM3, base.summary.costPerM3);
});

test("zero allocation yields null cost per m³, not infinity, and a zero-tariff case still has capital cost", () => {
  const zero = calculateWaterPlan(data, { units: 0, basis: "reference" });
  assert.equal(zero.summary.allocated, 0);
  assert.equal(zero.summary.costPerM3, null);
  assert.equal(zero.summary.breakEvenWellCostPerM3, null);
  // Zero tariff: only capital + upkeep remain.
  const free = calculateWaterPlan(data, { ...DEFAULT_SCENARIO, tariffAedPerKwh: 0 });
  assert.ok(free.summary.costPerM3 > 0, "capital and upkeep survive a zero tariff");
  assert.ok(Math.abs(free.summary.energyCostAed) < 1e-9, "no energy cost at zero tariff");
});

test("rain displaces well water without adding Ma Hawa energy cost", () => {
  const rainL = 5000;
  const plan = calculateWaterPlan(data, DEFAULT_SCENARIO, { prefilled: { "341792": rainL } });
  const row = plan.rows.find((r) => r.id === "341792");
  assert.ok(row.rain > 0, "rain prefilled");
  assert.ok(row.wellDisplaced >= row.given, "displaced includes rain");
  // Energy is charged only on Ma Hawa water, not on rain that also displaces the well.
  assert.equal(round2(row.energyKwh), round2(row.given * 0.35));
});

test("default unit cost uses delivered cubic metres and the same tariff for both electricity examples", () => {
  const run = tariffAedPerKwh => calculateWaterPlan(data, { ...DEFAULT_SCENARIO, tariffAedPerKwh }).summary;
  const base = run(0.30);
  assert.equal(base.allocated, 30902.49);
  assert.equal(round2(base.costPerM3), 128.94);
  assert.equal(base.awgElectricityAedPerM3, 105);
  assert.deepEqual(base.roElectricityAedPerM3.map(round2), [1.05, 1.35]);
  const doubled = run(0.60);
  assert.equal(doubled.awgElectricityAedPerM3, 210);
  assert.deepEqual(doubled.roElectricityAedPerM3.map(round2), [2.10, 2.70]);
  assert.equal(doubled.allocated, base.allocated);
  assert.deepEqual(run(0).roElectricityAedPerM3, [0, 0]);
});

test("cost controls reject invalid numbers and fractional machine lifetimes", async () => {
  for (const settings of [{ machineCostAed: -1 }, { tariffAedPerKwh: "0.30" }, { machineLifeYears: 2.5 },
                          { machineLifeYears: 0 }, { upkeepAedPerYear: -1 }]) {
    const invalid = { ...DEFAULT_SCENARIO, ...settings };
    assert.throws(() => calculateWaterPlan(data, invalid), RangeError);
    assert.equal((await POST(request(invalid))).status, 400);
  }
});
