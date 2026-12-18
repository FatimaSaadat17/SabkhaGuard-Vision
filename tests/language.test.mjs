import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { reminder } from "../dashboard/farm-pass.mjs";
import localGuide from "../dashboard/local-guide.js";
import { POST as ask } from "../api/guide.mjs";
import { POST as review } from "../api/allocation-plan.mjs";
import { DEFAULT_SCENARIO } from "../dashboard/water-allocation.mjs";

function page(url, saved) {
  const context = {
    document: { documentElement: {}, addEventListener() {}, getElementById() { return this; }, querySelector() {} },
    location: { href: url }, URL, Event, MutationObserver: class {},
    addEventListener() {}, dispatchEvent() {},
    history: { replaceState(_state, _title, next) { context.location.href = next.href; } },
    localStorage: { getItem: () => saved, setItem(_key, value) { saved = value; } },
  };
  context.window = context;
  for (const file of ["language.js", "arabic.js", "localize.js"]) {
    runInNewContext(readFileSync(new URL("../dashboard/" + file, import.meta.url), "utf8"), context);
  }
  return context;
}

test("explicit language overrides a saved preference, preserving routing and machine settings", () => {
  const p = page("https://example.org/?machines=13&lang=ar#allocation", "en");
  assert.equal(p.document.documentElement.dir, "rtl");
  assert.equal(p.localStorage.getItem(), "ar");
  p.sabkhaLanguage.set("en", true);
  assert.equal(p.document.documentElement.dir, "ltr");
  assert.equal(p.location.href, "https://example.org/?machines=13&lang=en#allocation");
  assert.equal(p.localStorage.getItem(), "en");
  assert.equal(page("https://example.org/tour.html", "ar").document.documentElement.lang, "ar");
});

test("runtime labels retain units, plot IDs, prices and chart counts", () => {
  const p = page("https://example.org/", "ar");
  const t = p.sabkhaLocale.text;
  assert.match(t("17 of 25 plots were less green"), /17 من 25/);
  assert.match(t("#8 · Plot 350527 · Mahdar Shamkhat Mzeer'Ah"), /350527 · محضر/);
  assert.match(t("AED 128.94"), /128\.94 درهم/);
  assert.match(t("1 Generate"), /الإنتاج/);
  assert.match(t("3.00 dS/m"), /3\.00 dS\/m/);
  assert.equal(t("liwa-farms.csv"), "liwa-farms.csv");
  for (const [key, translation] of Object.entries(p.sabkhaArabic)) {
    for (const field of translation.match(/\{\d+\}/g) ?? []) assert.ok(key.includes(field), key);
  }
  p.sabkhaLanguage.set("en");
  assert.equal(t("17 of 25 plots were less green"), "17 of 25 plots were less green");
});

test("offline Arabic questions select relevant answers, including the new cost panel", () => {
  const t = page("https://example.org/", "ar").sabkhaLocale.text;
  for (const [question, expected] of [["ما دقة النموذج؟", /81 من 82/], ["كيف نخلط المياه؟", /ملوحة/],
      ["كيف توزعون المياه؟", /25/], ["كم تكلفة المتر المكعب؟", /128\.94/]]) {
    const response = localGuide.answer(question, { allocation: {
      energyKwh: 600, costPerM3: 128.94, awgElectricityAedPerM3: 105, roElectricityAedPerM3: [1.05, 1.35],
    } });
    assert.ok(response.matched);
    const lines = response.lines.map(t);
    assert.ok(lines.every(line => /[ء-ي]/.test(line)));
    assert.match(lines.join(" "), expected);
  }
});

test("the offline plot prompt explains the dry spell in both languages", () => {
  const t = page("https://example.org/", "ar").sabkhaLocale.text;
  const prompt = "How could plot 341792 avoid wasting irrigation water during this dry spell while managing salt?";
  const allocation = { weatherSummary: "Selected plot", weather: {
    weather: "dry", sourcesLitresPerDay: { maHawa: 0, storedRain: 0, well: 12500 },
  } };
  for (const question of [prompt, t(prompt)]) {
    const reply = localGuide.answer(question, { allocation });
    assert.equal(reply.lines[0], allocation.weatherSummary);
    assert.match(reply.lines[1], /stored rain 0/);
  }
});

test("both Arabic calendar reminders retain valid short UTF-8 lines", () => {
  for (const action of ["dates", "walk"]) {
    const file = reminder(action, "2027-01-10", new Date(2026, 11, 18), "ar");
    assert.match(file, /SUMMARY:.*ليوا/);
    assert.match(file, /lang=ar#tab-community/);
    assert.ok(file.split("\r\n").every(line => Buffer.byteLength(line) <= 75));
  }
});

test("the guide and pipeline request Arabic from the provider and resolve Arabic plot digits", async t => {
  const original = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = "test-key";
  t.after(() => {
    if (original === undefined) delete process.env.GROQ_API_KEY;
    else process.env.GROQ_API_KEY = original;
  });
  const prompts = [];
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    const { messages } = JSON.parse(options.body);
    prompts.push(messages[0].content);
    const results = [
      { content: "هذه محاكاة." },
      { content: "", tool_calls: [{ id: "run", type: "function", function: { name: "run_liwa_allocation", arguments: "{}" } }] },
      { content: JSON.stringify({ bullets: ["افحص التربة.", "راجع الري.", "افحص البئر."] }) },
    ];
    return Response.json({ choices: [{ message: results[prompts.length-1] }] });
  });
  const post = body => new Request("https://example.org/api", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, lang: "ar" }),
  });
  const reply = await ask(post({ question: "ما حصة القطعة ٣٤١٧٩٢؟" }));
  assert.equal((await reply.json()).answer, "هذه محاكاة.");
  assert.match(prompts[0], /"id":"341792"/);
  const plan = await review(post(DEFAULT_SCENARIO));
  assert.equal((await plan.json()).agent, "qwen");
  assert.equal(prompts.length, 3);
  for (const prompt of prompts) assert.match(prompt, /Modern Standard Arabic/);
});
