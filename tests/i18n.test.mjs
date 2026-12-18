import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import data from "../dashboard/data/allocation-farms.json" with { type: "json" };
import { DEFAULT_SCENARIO } from "../dashboard/water-allocation.mjs";
import { DEFAULT_DAY, DEFAULT_WEATHER, weatherPlan } from "../dashboard/weather-model.mjs";
import { weatherStory } from "../dashboard/weather-story.mjs";

// Load the real engine and dictionary against a minimal fake page, so the translation rules run exactly as in the browser.
const noop = () => {};
const page = {
  documentElement: { lang: "en", dir: "ltr" },
  querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, addEventListener: noop, body: null,
};
const sandbox = {
  document: page, location: { search: "?lang=ar", href: "http://localhost/?lang=ar" },
  localStorage: { getItem: () => null, setItem: noop }, history: { replaceState: noop, state: null },
  URL, URLSearchParams, CustomEvent: class {}, Node: { TEXT_NODE: 3, ELEMENT_NODE: 1, DOCUMENT_NODE: 9 },
  NodeFilter: {}, MutationObserver: class { observe() {} },
};
sandbox.window = sandbox;
sandbox.addEventListener = noop;
vm.createContext(sandbox);
for (const file of ["i18n.js", "i18n-ar.js"]) vm.runInContext(readFileSync(new URL(`../dashboard/${file}`, import.meta.url), "utf8"), sandbox);
const { translate } = sandbox.sabkhaI18n;
const ARABIC = /[\u0600-\u06FF]/;

test("the page opens right-to-left when Arabic is requested", () => {
  assert.equal(page.documentElement.dir, "rtl");
  assert.equal(page.documentElement.lang, "ar");
});

test("numbers are carried into the Arabic sentence", () => {
  assert.match(translate("10 Ma Hawa machines at 3,300 L/day each make 33,000 L/day."), /^10 .*3,300 .*33,000/);
  assert.equal(translate("  Plot 341792  "), "  القطعة 341792  ");
  assert.equal(translate("33,000 L/day"), "33,000 لتر/يوم");
});

test("joined results are translated one part at a time", () => {
  const joined = translate("12,500 L/day · 3 L/day in assumed losses avoided");
  assert.equal(joined.split(" · ").length, 2);
  assert.ok(ARABIC.test(joined));
});

test("text without a translation is left alone", () => {
  assert.equal(translate("Nothing like this is in the dictionary."), "Nothing like this is in the dictionary.");
  assert.equal(translate("341792"), "341792");
});

// If someone adds a sentence to the water story and forgets the Arabic, this fails and names it.
test("every sentence the water story can show has an Arabic translation", () => {
  const missing = new Set();
  let checked = 0;
  const visit = (value, path) => {
    if (typeof value === "string") {
      if (!/[A-Za-z]{3}/.test(value) || path.endsWith("summaryText") || path.includes("labels")) return;
      checked += 1;
      if (translate(value) === value) missing.add(value);
    } else if (Array.isArray(value)) value.forEach((item) => visit(item, path));
    else if (value && typeof value === "object") for (const [key, item] of Object.entries(value)) {
      if (key === "row" || key === "keys" || key === "mode" || key === "outcome") continue;
      visit(item, `${path}.${key}`);
    }
  };
  const farmId = data.farms[0].id;
  for (const mode of ["dry", "humid", "rain"]) for (const units of [0, 1, 10, 150]) for (const basis of ["reference", "maximum"]) {
    for (const runoffProtection of [false, true]) for (const poolPct of [0, 35]) for (const day of [1, 2]) {
      const weather = { ...DEFAULT_WEATHER, mode, day: DEFAULT_DAY[mode] === undefined ? day : day, runoffProtection, poolPct };
      const result = weatherPlan(data, { ...DEFAULT_SCENARIO, units, basis }, mode === "humid" ? { ...weather, useRain: false } : weather, farmId);
      visit(weatherStory(result), "story");
    }
  }
  assert.ok(checked > 1000, "the story walk found no text to check");
  assert.deepEqual([...missing].sort(), []);
});

test("dictionary entries are well formed", () => {
  const source = readFileSync(new URL("../dashboard/i18n-ar.js", import.meta.url), "utf8");
  const entries = [...source.matchAll(/^  ("(?:[^"\\]|\\.)*"): ("(?:[^"\\]|\\.)*"),$/gm)].map(([, k, v]) => [JSON.parse(k), JSON.parse(v)]);
  assert.ok(entries.length > 500);
  for (const [english, arabic] of entries) {
    assert.ok(arabic.trim(), `empty translation for: ${english}`);
    const slots = english.match(/\{\}/g)?.length ?? 0;
    const used = [...arabic.matchAll(/\{(\d*)\}/g)];
    assert.ok(used.every(([, n]) => !n || Number(n) <= slots) && used.length <= slots, `too many number slots for: ${english}`);
  }
});
