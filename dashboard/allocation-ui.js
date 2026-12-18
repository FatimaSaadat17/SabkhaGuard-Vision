// Controls beside the 3D model: fleet size, plot picker, "Run pipeline agent", the 25-plot table and CSV.
// All volumes come from calculateWaterPlan() in water-allocation.mjs. This file only wires the page.
import { DEFAULT_SCENARIO, MAX_UNITS } from "./water-allocation.mjs";
import { plotFacts } from "./allocation-story.mjs";
import { DEFAULT_DAY, DEFAULT_WEATHER, weatherFacts, weatherPlan } from "./weather-model.mjs?v=20261211-farm-actions";
import { weatherStory } from "./weather-story.mjs?v=20261211-farm-actions";
import { getSiteWeather, setSiteWeather, SITE_WEATHER_CHANGE } from "./site-weather.js?v=20261211-site-weather";

const byId = (id) => document.getElementById(id);
const n0 = (value) => Math.round(value).toLocaleString("en-US");
const n2 = (value) => (Math.round(value * 100) / 100).toFixed(2);
const compactAed = (value) => value >= 1_000_000 ? `AED ${(value / 1_000_000).toFixed(2)}M`
  : value >= 1_000 ? `AED ${Number((value / 1_000).toFixed(1))}k` : `AED ${n0(value)}`;
const items = (list) => list.map((text) => Object.assign(document.createElement("li"), { textContent: text }));

export const DEFAULT_PLOT = "341792";

export async function createAllocationUI({ onChange }) {
  const form = byId("alloc-scenario");
  const units = byId("alloc-units");
  const basis = byId("alloc-basis");
  const net = byId("alloc-net");
  const plots = byId("alloc-plot");
  const error = byId("alloc-error");
  const run = byId("alloc-run");
  const status = byId("alloc-agent-status");
  const trace = byId("alloc-agent-steps");
  const recs = byId("alloc-recs");
  const rows = byId("alloc-rows");
  const download = byId("alloc-download");
  const ask = byId("alloc-ask");
  const journey = byId("journey");
  const custom = byId("alloc-custom");
  const tariff = byId("alloc-tariff");
  const price = byId("alloc-price");
  const upkeep = byId("alloc-upkeep");
  const life = byId("alloc-life");
  const costPerM3El = byId("alloc-cost-per-m3");
  const breakevenEl = byId("alloc-breakeven");
  const displacedEl = byId("alloc-displaced");
  const energyCostEl = byId("alloc-energy-cost");
  const wx = {
    modes: [...document.querySelectorAll("[data-weather-mode]")],
    ratings: [...document.querySelectorAll("[data-wx-basis]")],
    day: byId("wx-day"), rain: byId("wx-rain"), roof: byId("wx-roof"), capture: byId("wx-capture"), tank: byId("wx-tank"),
    use: byId("wx-use"), pool: byId("wx-pool"), hold: byId("wx-hold"), error: byId("wx-error"),
    conserve: byId("wx-conserve"), runoff: byId("wx-runoff"),
  };

  units.max = MAX_UNITS;
  const requested = new URLSearchParams(location.search).get("machines");
  units.value = /^\d+$/.test(requested) && Number(requested) <= MAX_UNITS
    ? Number(requested) : DEFAULT_SCENARIO.units;
  basis.value = DEFAULT_SCENARIO.basis;
  net.value = DEFAULT_SCENARIO.netPercent;

  let data;
  let scenario = { ...DEFAULT_SCENARIO, units: units.valueAsNumber };
  let plan;
  const initialWeather = getSiteWeather();
  let weather = { ...DEFAULT_WEATHER, mode: initialWeather, day: DEFAULT_DAY[initialWeather] };
  wx.day.value = weather.day;
  let result; // weatherPlan(): the optimizer plan plus the rain tank for the selected plot
  let story;
  let plotId = DEFAULT_PLOT;
  let active = false;
  let pending = null;

  const state = () => ({ plan, plotId, scenario, weather: result?.weather, result, story });

  // Humid days have no rain event, so the stored-rain ledger is switched off for that scenario.
  const effectiveWeather = () => (weather.mode === "humid" ? { ...weather, useRain: false } : weather);

  function publish() {
    // The slide-out guide reads this so its answers describe the same plot, scenario and weather as the model.
    window.sabkhaAllocationState = active && plan
      ? { scenario: plan.scenario, plotId, weather: result.weather,
          facts: { ...plotFacts(plan, plotId), weather: weatherFacts(result), weatherSummary: story.summaryText } }
      : null;
  }

  function setText(id, text) { byId(id).textContent = text; }

  function renderDescriptions(id, entries) {
    byId(id).replaceChildren(...entries.map(([name, description]) => {
      const wrap = document.createElement("div");
      wrap.append(Object.assign(document.createElement("dt"), { textContent: name }), Object.assign(document.createElement("dd"), { textContent: description }));
      return wrap;
    }));
  }

  // Words around the 3D scene. They come from weatherStory(), so the panel, the labels and the table agree.
  function renderWeather() {
    journey.dataset.weather = weather.mode;
    wx.modes.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.weatherMode === weather.mode)));
    setText("wx-headline", story.headline);
    setText("wx-intro", story.intro);
    setText("wx-result", story.result);
    setText("wx-plot", plotId);
    setText("wx-day-text", story.dayText);
    setText("wx-pool-value", `${weather.poolPct}%`);
    setText("wx-conserve-value", `${weather.conservationPct}%`);
    setText("wx-conserve-result", `${n0(result.baselineIrrigationL)} → ${n0(result.sources.total)} L/day applied in this example. Check crop moisture and salt before changing the schedule.`);
    if (story.outputComparison) {
      setText("wx-supply-reference", `${n0(story.outputComparison.reference)} L/day`);
      setText("wx-supply-maximum", `${n0(story.outputComparison.maximum)} L/day`);
      setText("wx-humid-result", `Current setting shares ${n0(plan.summary.allocated)} L/day of Ma Hawa water. ${n0(story.outputComparison.unused)} L/day remains unallocated.`);
      wx.ratings.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.wxBasis === scenario.basis)));
    }
    if (weather.mode === "rain") {
      const route = byId("wx-runoff-route");
      route.dataset.protected = String(weather.runoffProtection);
      const stops = weather.runoffProtection ? ["Field runoff", "Vegetated buffer", "Inspect the outlet"] :
        ["Bare field", "Runoff and sediment", "Nearby water"];
      route.replaceChildren(...stops.map((label, i) => {
        const item = document.createElement("li");
        if (i > 0) item.append(Object.assign(document.createElement("i"), { textContent: "→", ariaHidden: "true" }));
        item.append(Object.assign(document.createElement("span"), { textContent: label }));
        return item;
      }));
      setText("wx-runoff-note", weather.runoffProtection ? "A buffer may slow runoff and trap sediment. Open Pooling in the walkthrough to see the illustrative path." :
        "Open Pooling in the walkthrough to see the flow. Try adding a buffer to see where runoff could be slowed.");
    }
    byId("wx-checklist").replaceChildren(...items(story.checklist));
    renderDescriptions("wx-responses", story.responses);
    setText("wx-who", story.who);
    renderDescriptions("wx-pilot", story.pilot);
    byId("wx-provenance").replaceChildren(...story.provenance.map(({ label, detail }) => Object.assign(document.createElement("li"), { textContent: label, title: detail })));
    byId("journey").setAttribute("data-wx-summary", story.summaryText);
  }

  function recompute() {
    result = weatherPlan(data, scenario, effectiveWeather(), plotId);
    plan = result.plan;
    story = weatherStory(result);
  }

  function showRecs(list, message, steps = []) {
    recs.replaceChildren(...items(list));
    status.textContent = message;
    trace.replaceChildren(...items(steps));
    trace.hidden = !steps.length;
  }

  function renderTable() {
    rows.replaceChildren(...plan.rows.map((row) => {
      const tr = document.createElement("tr");
      tr.dataset.plot = row.id;
      tr.tabIndex = 0;
      tr.setAttribute("aria-selected", String(row.id === plotId));
      const cells = [row.rank, row.id, `${n2(row.overlapPct)}%`, n0(row.required), n0(row.given), n0(row.rain), n0(row.groundwater), n0(row.wellDisplaced), n2(row.energyCostAed), n2(row.mixedEcw), row.status];
      tr.append(...cells.map((text) => Object.assign(document.createElement("td"), { textContent: text })));
      const pick = () => select(row.id);
      tr.addEventListener("click", pick);
      tr.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pick(); } });
      return tr;
    }));
  }

  function fillPicker() {
    plots.replaceChildren(...plan.rows.map((row) =>
      Object.assign(document.createElement("option"), { value: row.id, textContent: `#${row.rank} · Plot ${row.id} · ${row.community}` })));
    plots.value = plotId;
  }

  function renderCost() {
    const { summary } = plan;
    costPerM3El.textContent = summary.costPerM3 === null ? "—" : `AED ${n2(summary.costPerM3)}`;
    breakevenEl.textContent = summary.breakEvenWellCostPerM3 === null ? "—" : `AED ${n2(summary.breakEvenWellCostPerM3)}`;
    displacedEl.textContent = `${n0(summary.wellDisplaced)} L/day`;
    energyCostEl.textContent = `AED ${n2(summary.energyCostAed)}`;
    byId("alloc-cost-detail").textContent = summary.costPerM3 === null
      ? "No Ma Hawa water was allocated. Cost per cubic metre is undefined."
      : `Daily electricity AED ${n2(summary.energyCostAed)} + equipment AED ${n2(summary.capitalCostAedPerDay)} + upkeep AED ${n2(summary.upkeepCostAedPerDay)}, divided by ${(summary.allocated / 1000).toFixed(3)} m³ delivered.`;
    const [low, high] = summary.roElectricityAedPerM3;
    byId("alloc-power-compare").textContent = `Electricity alone at this tariff costs AED ${n2(summary.awgElectricityAedPerM3)}/m³ for water from air and AED ${n2(low)}–${n2(high)}/m³ for seawater reverse osmosis.`;
  }

  function changed() {
    pending?.abort();
    pending = null;
    recompute();
    renderTable();
    renderWeather();
    renderCost();
    plots.value = plotId;
    rows.querySelectorAll("tr").forEach((tr) => tr.setAttribute("aria-selected", String(tr.dataset.plot === plotId)));
    publish();
    const valid = form.checkValidity() && wx.error.hidden;
    run.disabled = download.disabled = ask.disabled = !valid;
    showRecs([], "Run the pipeline agent to review this plot and weather scenario.");
    onChange(state());
  }

  function select(id) {
    if (!plan.rows.some((row) => row.id === id)) return;
    plotId = id;
    changed();
  }

  function readScenario() {
    const valid = form.checkValidity();
    error.hidden = valid;
    error.textContent = valid ? "" : `Enter a whole number of machines from 0 to ${MAX_UNITS}${basis.value === "custom" ? " and an output from 0 to 6,000 L/day" : ""}.`;
    run.disabled = download.disabled = ask.disabled = !valid || !wx.error.hidden;
    return valid ? {
      units: units.valueAsNumber, basis: basis.value, netPercent: net.valueAsNumber,
      tariffAedPerKwh: tariff.valueAsNumber, machineCostAed: price.valueAsNumber,
      upkeepAedPerYear: upkeep.valueAsNumber, machineLifeYears: life.valueAsNumber,
      ...(basis.value === "custom" ? { outputPerUnit: custom.valueAsNumber } : {}),
    } : null;
  }

  function update() {
    byId("alloc-net-value").textContent = `${net.value}%`;
    byId("alloc-custom-wrap").hidden = basis.value !== "custom";
    byId("alloc-tariff-value").textContent = `AED ${Number(tariff.value).toFixed(2)}/kWh`;
    byId("alloc-price-value").textContent = compactAed(Number(price.value));
    byId("alloc-upkeep-value").textContent = compactAed(Number(upkeep.value));
    byId("alloc-life-value").textContent = `${life.value} year${life.value === "1" ? "" : "s"}`;
    pending?.abort();
    pending = null;
    const nextScenario = readScenario();
    if (!nextScenario || !data) return;
    scenario = nextScenario;
    changed();
  }

  // Weather controls: validate in the browser with the same limits the server enforces.
  function readWeather() {
    const rainy = weather.mode === "rain";
    const valid = !rainy || [wx.rain, wx.roof, wx.capture, wx.tank].every((input) => input.checkValidity() && input.value !== "");
    wx.error.hidden = valid;
    wx.error.textContent = valid ? "" : "Rain 0–200 mm, roof 0–5,000 m², capture 0–100% (whole number), free tank space 0–100,000 L.";
    if (!valid) {
      pending?.abort();
      pending = null;
      run.disabled = download.disabled = ask.disabled = true;
      return;
    }
    weather = { ...weather, day: wx.day.valueAsNumber, useRain: wx.use.checked, conservationPct: wx.conserve.valueAsNumber,
      ...(rainy ? { rainMm: wx.rain.valueAsNumber, roofM2: wx.roof.valueAsNumber, capturePct: wx.capture.valueAsNumber,
        tankFreeL: wx.tank.valueAsNumber, poolPct: wx.pool.valueAsNumber, hold: wx.hold.checked, runoffProtection: wx.runoff.checked } : {}) };
    if (!data) return;
    changed();
  }

  function setWeatherMode(mode) {
    weather = { ...weather, mode, day: DEFAULT_DAY[mode], hold: mode === "rain" ? weather.hold : false };
    if (mode === "rain") {
      wx.rain.value = weather.rainMm;
      wx.roof.value = weather.roofM2;
      wx.capture.value = weather.capturePct;
      wx.tank.value = weather.tankFreeL;
    }
    wx.day.value = weather.day;
    wx.hold.checked = weather.hold;
    readWeather();
  }

  async function review() {
    if (!plan) return;
    const request = new AbortController();
    pending = request;
    const timer = setTimeout(() => request.abort(), 17000);
    run.disabled = true;
    showRecs([], "Running the allocation pipeline…");
    try {
      const response = await fetch("/api/allocation-plan", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...scenario, weather: result.weather, plotId, lang: document.documentElement.lang }), signal: request.signal,
      });
      if (!response.ok) throw new Error("Pipeline API unavailable.");
      const reviewResult = await response.json();
      if (pending !== request) return;
      // The server runs the same optimizer and weather model. The page keeps its own copy of the plan.
      const steps = ["Loaded the saved U-Net screening results and mock farm inputs.", "Calculated Ma Hawa supply for this scenario.", "Optimized allocations across the shortlisted plots."];
      if (reviewResult.agent === "qwen") steps.push("Qwen reviewed the calculated plan and wrote the checks below.");
      const messages = {
        qwen: "Qwen review complete · mock scenario",
        "not-configured": "Calculated on the server. Add GROQ_API_KEY in Vercel to enable the Qwen review.",
        unavailable: "Qwen is temporarily unavailable. The calculated plan and built-in checks are ready.",
      };
      showRecs(reviewResult.recommendations, messages[reviewResult.agent] ?? messages.unavailable, steps);
    } catch {
      if (pending === request) showRecs(story.checklist, "The hosted review could not run. The browser’s calculation and field checks are ready.");
    } finally {
      clearTimeout(timer);
      if (pending === request) {
        pending = null;
        run.disabled = !form.checkValidity() || !wx.error.hidden;
      }
    }
  }

  function saveCsv() {
    const lines = [["data_status", "priority_rank", "plot_id", "community", "map_overlap_pct", "freshwater_needed_l_day", "freshwater_allocated_l_day", "well_water_l_day", "well_water_displaced_l_day", "mix_ecw_ds_m", "target_ecw_ds_m", "energy_kwh_day", "energy_cost_aed_day", "result", "stored_rain_l_day", "applied_irrigation_l_day", "weather_example"]];
    for (const row of plan.rows) lines.push([plan.dataStatus, row.rank, row.id, row.community, row.overlapPct, row.required, row.given, row.groundwater.toFixed(2), row.wellDisplaced.toFixed(2), row.mixedEcw.toFixed(3), row.targetEcw, row.energyKwh.toFixed(2), row.energyCostAed.toFixed(2), row.status, row.rain, row.demand, weather.mode]);
    const csv = lines.map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    Object.assign(document.createElement("a"), { href: url, download: "sabkhaguard-mock-allocation.csv" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function openGuide() {
    if (!plan) return;
    const opener = document.querySelector("[data-guide-open]");
    if (byId("agent-guide")?.dataset.open !== "true") opener?.click();
    const input = byId("agent-question");
    input.value = window.sabkhaLocale.text({
      dry: `How could plot ${plotId} avoid wasting irrigation water during this dry spell while managing salt?`,
      humid: `During this humid spell, what does the selected rating mean for plot ${plotId}, and what should we measure?`,
      rain: `What should we check first on plot ${plotId} after rain to protect crops and nearby water?`,
    }[weather.mode]);
    byId("agent-form")?.requestSubmit();
  }

  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("input", update);
  wx.modes.forEach((button) => button.addEventListener("click", () => setSiteWeather(button.dataset.weatherMode)));
  window.addEventListener(SITE_WEATHER_CHANGE, (event) => setWeatherMode(event.detail));
  wx.ratings.forEach((button) => button.addEventListener("click", () => {
    basis.value = button.dataset.wxBasis;
    update();
  }));
  [wx.day, wx.rain, wx.roof, wx.capture, wx.tank, wx.use, wx.pool, wx.hold, wx.conserve, wx.runoff].forEach((input) => input.addEventListener("input", readWeather));
  plots.addEventListener("change", () => select(plots.value));
  run.addEventListener("click", review);
  download.addEventListener("click", saveCsv);
  ask.addEventListener("click", openGuide);

  const response = await fetch("data/allocation-farms.json");
  if (!response.ok) throw new Error("Allocation inputs could not be loaded.");
  data = await response.json();
  recompute();
  plotId = result.plotId;
  fillPicker();
  renderTable();
  renderWeather();
  renderCost();
  showRecs([], "Run the pipeline agent to review this plot and weather scenario.");

  return {
    state,
    select,
    // The slide-out guide only borrows this scenario while the allocation view is open.
    setActive(value) { active = value; publish(); },
  };
}
