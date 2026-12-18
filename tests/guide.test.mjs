import assert from "node:assert/strict";
import test from "node:test";
import data from "../dashboard/data/allocation-farms.json" with { type: "json" };
import { GET, POST } from "../api/guide.mjs";
import { calculateWaterPlan, DEFAULT_SCENARIO } from "../dashboard/water-allocation.mjs";

const request = (input) => new Request("https://demo.example/api/guide", {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
});

function setKey(t, value) {
  const original = process.env.GROQ_API_KEY;
  t.after(() => { if (original === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = original; });
  if (value) process.env.GROQ_API_KEY = value;
  else delete process.env.GROQ_API_KEY;
}

test("guide health and errors distinguish configuration from a live answer", async (t) => {
  setKey(t);
  assert.equal((await GET().json()).agentConfigured, false);
  assert.equal((await POST(request({ question: "" }))).status, 400);
  assert.equal((await POST(request({ question: "Hi" }))).status, 503);
});

test("the guide sends a greeting by itself instead of opening the plan", async (t) => {
  setKey(t, "test-key");
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const { model, messages } = JSON.parse(options.body);
    assert.equal(model, "qwen/qwen3.8-27b");
    assert.deepEqual(messages[1], { role: "user", content: "Hi" });
    assert.doesNotMatch(messages[0].content, /"allocated":/);
    return Response.json({ choices: [{ message: { content: "Hi! How can I help you explore Liwa?" } }] });
  });
  const response = await POST(request({ question: "Hi", topic: "environment" }));
  assert.equal(response.status, 200);
  assert.match((await response.json()).answer, /^Hi!/);
});

test("the guide can explain the exact currently selected 3D scenario", async (t) => {
  setKey(t, "test-key");
  const scenario = { ...DEFAULT_SCENARIO, units: 5 };
  const farm = calculateWaterPlan(data, scenario).rows.find((row) => row.id === "341792");
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const { messages } = JSON.parse(options.body);
    const facts = JSON.parse(messages[0].content.split("Use these facts when relevant: ").at(-1));
    assert.deepEqual(facts.scenario, scenario);
    assert.equal(facts.example, "mock");
    assert.equal(facts.plot.id, "341792");
    assert.equal(facts.plot.freshwaterAllocatedLitresPerDay, farm.given);
    assert.equal(facts.plot.wellWaterLitresPerDay, farm.groundwater);
    assert.equal(facts.plot.result, farm.status);
    assert.equal(messages[1].content, "Does this blend reach its salt target?");
    return Response.json({ choices: [{ message: { content: "The calculated mix is above the mock target." } }] });
  });
  const response = await POST(request({ question: "Does this blend reach its salt target?", topic: "allocation", plotId: "341792", scenario }));
  assert.equal(response.status, 200);
  assert.match((await response.json()).answer, /mock target/);
});

test("Arabic visitors get an Arabic instruction and room for a longer answer", async (t) => {
  setKey(t, "test-key");
  let sent;
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    sent = JSON.parse(options.body);
    return Response.json({ choices: [{ message: { content: "أهلاً!" } }] });
  });
  assert.equal((await POST(request({ question: "Hi", lang: "ar" }))).status, 200);
  assert.match(sent.messages[0].content, /Modern Standard Arabic/);
  assert.equal(sent.max_completion_tokens, 700);
  assert.equal((await POST(request({ question: "Hi", lang: "fr" }))).status, 200);
  assert.doesNotMatch(sent.messages[0].content, /Arabic/);
  assert.equal(sent.max_completion_tokens, 350);
});
