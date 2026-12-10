// Controls beside the 3D model: fleet size, plot picker, "Run pipeline agent", the 25-plot table and CSV.
// All volumes come from calculateWaterPlan() in water-allocation.mjs. This file only wires the page.
import { calculateWaterPlan, DEFAULT_SCENARIO, MAX_UNITS, planNotes } from "./water-allocation.mjs";
import { plotFacts } from "./allocation-story.mjs";

const byId = (id) => document.getElementById(id);
const n0 = (value) => Math.round(value).toLocaleString("en-US");
const n2 = (value) => (Math.round(value * 100) / 100).toFixed(2);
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

  units.max = MAX_UNITS;
  units.value = DEFAULT_SCENARIO.units;
  basis.value = DEFAULT_SCENARIO.basis;
  net.value = DEFAULT_SCENARIO.netPercent;

  let data;
  let plan;
  let plotId = DEFAULT_PLOT;
  let active = false;
  let pending = null;

  const state = () => ({ plan, plotId, scenario: plan?.scenario });

  function publish() {
    // The slide-out guide reads this so its answers describe the same plot and scenario as the model.
    window.sabkhaAllocationState = active && plan
      ? { scenario: plan.scenario, plotId, facts: plotFacts(plan, plotId) }
      : null;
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
      const cells = [row.rank, row.id, `${n2(row.overlapPct)}%`, n0(row.required), n0(row.given), n0(row.groundwater), n2(row.mixedEcw), row.status];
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

  function changed() {
    plots.value = plotId;
    rows.querySelectorAll("tr").forEach((tr) => tr.setAttribute("aria-selected", String(tr.dataset.plot === plotId)));
    publish();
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
    error.textContent = valid ? "" : `Enter a whole number of machines from 0 to ${MAX_UNITS}.`;
    run.disabled = !valid;
    download.disabled = !valid;
    return valid ? { units: units.valueAsNumber, basis: basis.value, netPercent: net.valueAsNumber } : null;
  }

  function update() {
    byId("alloc-net-value").textContent = `${net.value}%`;
    pending?.abort();
    pending = null;
    const scenario = readScenario();
    if (!scenario || !data) return;
    plan = calculateWaterPlan(data, scenario);
    renderTable();
    showRecs(planNotes(plan), "Calculated in your browser. Run the pipeline agent to have Qwen review this scenario.");
    changed();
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
        body: JSON.stringify(plan.scenario), signal: request.signal,
      });
      if (!response.ok) throw new Error("Pipeline API unavailable.");
      const result = await response.json();
      if (pending !== request) return;
      // The server runs the same optimizer; take its plan so the model and table show what the agent saw.
      plan = result.plan;
      renderTable();
      changed();
      const steps = ["Loaded the saved U-Net screening results and mock farm inputs.", "Calculated Ma Hawa supply for this scenario.", "Optimized allocations across the shortlisted plots."];
      if (result.agent === "qwen") steps.push("Qwen reviewed the calculated plan and wrote the checks below.");
      const messages = {
        qwen: "Qwen review complete · mock scenario",
        "not-configured": "Calculated on the server. Add GROQ_API_KEY in Vercel to enable the Qwen review.",
        unavailable: "Qwen is temporarily unavailable. The calculated plan and built-in checks are ready.",
      };
      showRecs(result.recommendations, messages[result.agent] ?? messages.unavailable, steps);
    } catch {
      if (pending === request) showRecs(planNotes(plan), "The hosted review could not run. The browser calculation is ready. Use the Vercel deployment to try Qwen.");
    } finally {
      clearTimeout(timer);
      if (pending === request) {
        pending = null;
        run.disabled = !form.checkValidity();
      }
    }
  }

  function saveCsv() {
    const lines = [["data_status", "priority_rank", "plot_id", "community", "map_overlap_pct", "freshwater_needed_l_day", "freshwater_allocated_l_day", "well_water_l_day", "mix_ecw_ds_m", "target_ecw_ds_m", "result"]];
    for (const row of plan.rows) lines.push([plan.dataStatus, row.rank, row.id, row.community, row.overlapPct, row.required, row.given, row.groundwater.toFixed(2), row.mixedEcw.toFixed(3), row.targetEcw, row.status]);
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
    input.value = `Does the blend for plot ${plotId} reach its salt target, and why?`;
    byId("agent-form")?.requestSubmit();
  }

  form.addEventListener("submit", (event) => event.preventDefault());
  form.addEventListener("input", update);
  plots.addEventListener("change", () => select(plots.value));
  run.addEventListener("click", review);
  download.addEventListener("click", saveCsv);
  ask.addEventListener("click", openGuide);

  const response = await fetch("data/allocation-farms.json");
  if (!response.ok) throw new Error("Allocation inputs could not be loaded.");
  data = await response.json();
  plan = calculateWaterPlan(data, DEFAULT_SCENARIO);
  if (!plan.rows.some((row) => row.id === plotId)) plotId = plan.rows[0].id;
  fillPicker();
  renderTable();
  showRecs(planNotes(plan), "Calculated in your browser. Run the pipeline agent to have Qwen review this scenario.");

  return {
    state,
    select,
    // The slide-out guide only borrows this scenario while the allocation view is open.
    setActive(value) { active = value; publish(); },
  };
}
