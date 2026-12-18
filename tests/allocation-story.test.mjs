import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import data from "../dashboard/data/allocation-farms.json" with { type: "json" };
import { allocationStory, plotFacts } from "../dashboard/allocation-story.mjs";
import { calculateWaterPlan } from "../dashboard/water-allocation.mjs";

const PLOT = "341792";
const plan = (units, basis = "reference", netPercent = 100) => calculateWaterPlan(data, { units, basis, netPercent });
const n0 = (value) => Math.round(value).toLocaleString("en-US");
const text = (story) => JSON.stringify([story.labels, story.steps]);

test("plot 341792 with no machines gets no Ma Hawa water and every step says so", () => {
  const story = allocationStory(plan(0), PLOT);
  assert.equal(story.row.given, 0);
  assert.equal(story.row.status, "No supply");
  assert.equal(story.row.groundwater, story.row.demand);
  assert.equal(story.labels.fresh[1], "0 L/day");
  assert.equal(story.labels.supply[1], "0 L/day");
  assert.match(story.labels.check[0], /17\.15 dS\/m/);
  assert.match(story.steps[0].points[1], /Nothing flows/);
  assert.match(story.steps[2].points[0], /No cyan Ma Hawa arrows/);
  assert.match(story.steps[3].points[1], /No Ma Hawa water reaches this plot/);
  assert.equal(story.result.ok, false);
});

test("plot 341792 with ten machines shows the same litres in every label, step and fact", () => {
  const optimizer = plan(10);
  const story = allocationStory(optimizer, PLOT);
  const row = optimizer.rows.find(({ id }) => id === PLOT);
  assert.equal(story.row, row);
  assert.equal(row.status, "Target reached");
  const all = text(story);
  for (const litres of [row.given, row.groundwater, row.required, row.demand, optimizer.summary.available]) {
    assert.ok(all.includes(n0(litres)), `${n0(litres)} appears`);
  }
  assert.equal(story.steps[0].data[3][1], `${n0(optimizer.summary.available)} L/day`);
  assert.equal(story.steps[2].data[0][1], `${n0(row.given)} L/day`);
  assert.equal(story.steps[2].data[1][1], `${n0(row.groundwater)} L/day`);
  assert.equal(Math.round(row.given + row.groundwater), row.demand);
  assert.equal(story.steps[3].data[0][1], `${row.mixedEcw.toFixed(2)} dS/m`);
  assert.match(story.steps[3].points[1], /reaches the salt target/);
  assert.equal(plotFacts(optimizer, PLOT).given, row.given);
});

test("a large fleet lets plot 341792 reach its mock target and reports the unused supply", () => {
  const optimizer = plan(150, "maximum");
  const story = allocationStory(optimizer, PLOT);
  assert.equal(story.row.status, "Target reached");
  assert.equal(story.result.ok, true);
  assert.ok(story.row.mixedEcw <= story.row.targetEcw + 1e-9);
  assert.equal(story.steps[1].data[5][0], "Left unused");
  assert.equal(story.steps[1].data[5][1], `${n0(optimizer.summary.unused)} L/day`);
});

test("the usable share changes the supply the story reports", () => {
  const optimizer = plan(10, "reference", 50);
  const story = allocationStory(optimizer, PLOT);
  assert.equal(optimizer.summary.available, 16500);
  assert.match(story.steps[0].points[1], /Only 50%/);
  assert.equal(story.labels.supply[1], "16,500 L/day");
});

test("the built-in guide answers about the selected plot from the same facts", () => {
  const require = createRequire(import.meta.url);
  const guide = require("../dashboard/local-guide.js");
  const facts = plotFacts(plan(10), PLOT);
  const answer = guide.answer("Does the blend for plot 341792 reach its salt target, and why?", { allocation: facts });
  assert.equal(answer.matched, true);
  assert.equal(answer.lines[0], facts.summaryLine);
  const without = guide.answer("Does the blend for this plot reach its target?", {});
  assert.match(without.lines[0], /choose a plot/);
});

test("offline guide quotes the selected tariff and distinguishes zero deliveries", () => {
  const guide = createRequire(import.meta.url)("../dashboard/local-guide.js");
  function answer(units) {
    const plan = calculateWaterPlan(data, { units, basis: "reference", netPercent: 100, tariffAedPerKwh: 0.60 });
    return guide.answer("What is the cost per cubic metre?", { allocation: plotFacts(plan, PLOT) }).lines.join(" ");
  }
  assert.match(answer(10), /233\.94/);
  assert.match(answer(10), /2\.10–2\.70/);
  assert.match(answer(0), /No Ma Hawa water was allocated/);
});
