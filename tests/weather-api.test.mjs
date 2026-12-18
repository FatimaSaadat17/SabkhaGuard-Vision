import assert from "node:assert/strict";
import test from "node:test";
import data from "../dashboard/data/allocation-farms.json" with { type: "json" };
import { POST as plan } from "../api/allocation-plan.mjs";
import { POST as guide } from "../api/guide.mjs";
import { DEFAULT_WEATHER, weatherFacts, weatherPlan } from "../dashboard/weather-model.mjs";

const scenario = { units: 10, basis: "reference", netPercent: 100 };
const weather = { ...DEFAULT_WEATHER, mode: "rain", day: 2, hold: true };
const post = (url, body) => new Request(`https://demo.example${url}`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

function setKey(t, value) {
  const original = process.env.GROQ_API_KEY;
  t.after(() => { if (original === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = original; });
  if (value) process.env.GROQ_API_KEY = value; else delete process.env.GROQ_API_KEY;
}

test("the pipeline route returns the same weather plan the browser calculates", async (t) => {
  setKey(t);
  const response = await plan(post("/api/allocation-plan", { ...scenario, weather, plotId: "341792" }));
  assert.equal(response.status, 200);
  const body = await response.json();
  const local = weatherPlan(data, scenario, weather, "341792");
  assert.deepEqual(body.plan, JSON.parse(JSON.stringify(local.plan)));
  assert.deepEqual(body.weather, JSON.parse(JSON.stringify(weatherFacts(local))));
  assert.equal(body.weather.irrigationHeldL, 2500);
});

test("the pipeline route rejects an invalid weather scenario", async () => {
  assert.equal((await plan(post("/api/allocation-plan", { ...scenario, weather: { ...weather, capturePct: 150 } }))).status, 400);
  assert.equal((await plan(post("/api/allocation-plan", { ...scenario, weather: { ...weather, mode: "snow" } }))).status, 400);
});

test("the pipeline agent sees the weather example in the tool result", async (t) => {
  setKey(t, "test-key");
  const seen = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    seen.push(body);
    if (seen.length === 1) {
      return Response.json({ choices: [{ message: { content: "", tool_calls: [{ id: "c1", type: "function", function: { name: "run_liwa_allocation", arguments: "{}" } }] } }] });
    }
    return Response.json({ choices: [{ message: { content: JSON.stringify({ bullets: ["Inspect the standing water first.", "Check soil moisture before irrigating.", "Test the stored rainwater."] }) } }] });
  });
  const response = await plan(post("/api/allocation-plan", { ...scenario, weather, plotId: "341792" }));
  const result = await response.json();
  assert.equal(result.agent, "qwen");
  const tool = seen[1].messages.find((m) => m.role === "tool");
  const facts = JSON.parse(tool.content).weatherExample;
  assert.equal(facts.rain.storedL, 2500);
  assert.equal(facts.poolingArea.irrigationHeld, true);
});

test("an invented desalination unit or full replacement of a required well falls back to the checklist", async (t) => {
  setKey(t, "test-key");
  let advice;
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    if (body.tool_choice === "required") {
      return Response.json({ choices: [{ message: { tool_calls: [{ id: "c1", type: "function", function: { name: "run_liwa_allocation", arguments: "{}" } }] } }] });
    }
    const bullets = [advice, "Check the well.", "Inspect the drippers."];
    return Response.json({ choices: [{ message: { content: JSON.stringify({ bullets }) } }] });
  });
  for (advice of ["Operate the desalination unit at full capacity.", "Divert the entire daily irrigation demand to Ma Hawa.", "شغّل وحدة التحلية."]) {
    const response = await plan(post("/api/allocation-plan", { ...scenario, weather: DEFAULT_WEATHER, plotId: "341792" }));
    const body = await response.json();
    assert.equal(body.agent, "unavailable");
    assert.ok(body.weather.sourcesLitresPerDay.well > 0);
    assert.equal(body.plan.summary.targetsMet, 3);
    assert.ok(body.recommendations.length && !body.recommendations.includes(advice));
  }
});

test("the guide sees rain used in the mix, without a hypothetical storm on dry or humid days", async (t) => {
  setKey(t, "test-key");
  const seen = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const { messages } = JSON.parse(options.body);
    seen.push(JSON.parse(messages[0].content.split("Use these facts when relevant: ").at(-1)));
    return Response.json({ choices: [{ message: { content: "Check the tank before irrigation." } }] });
  });
  for (const [mode, day, expectedRain] of [["dry", 3, 0], ["dry", 2, 2500], ["humid", 3, 0]]) {
    const response = await guide(post("/api/guide", {
      question: "What is in this mix?", scenario, plotId: "341792",
      weather: { ...DEFAULT_WEATHER, mode, day, useRain: mode === "dry" },
    }));
    assert.equal(response.status, 200);
    const facts = seen.at(-1);
    assert.equal(facts.rain, undefined);
    assert.equal(facts.sourcesLitresPerDay.storedRain, expectedRain);
    assert.equal(facts.tank.withdrawnL, expectedRain);
  }
});

test("the guide explains the selected weather and plot from server-side numbers", async (t) => {
  setKey(t, "test-key");
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const { messages } = JSON.parse(options.body);
    const facts = JSON.parse(messages[0].content.split("Use these facts when relevant: ").at(-1));
    const local = weatherPlan(data, scenario, weather, "341792");
    assert.equal(facts.weather, "rain");
    assert.equal(facts.rain.overflowL, 1500);
    assert.equal(facts.sourcesLitresPerDay.maHawa, local.row.given);
    assert.equal(facts.irrigationHeldL, 2500);
    assert.equal(facts.summary.available, 33000);
    return Response.json({ choices: [{ message: { content: "Rain is used first, so the machine tops up less." } }] });
  });
  const response = await guide(post("/api/guide", { question: "Why did this plot get less well water after rain?", scenario, plotId: "341792", weather }));
  assert.equal(response.status, 200);
  assert.match((await response.json()).answer, /Rain is used first/);
  assert.equal((await guide(post("/api/guide", { question: "Hi", scenario, plotId: "341792", weather: { mode: "fog" } }))).status, 400);
});
