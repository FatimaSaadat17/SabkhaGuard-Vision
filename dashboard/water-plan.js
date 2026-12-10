import { calculateWaterPlan, DEFAULT_SCENARIO, MAX_UNITS, planNotes } from "./water-allocation.mjs";

const byId = (id) => document.getElementById(id);
const number = new Intl.NumberFormat("en-AE", { maximumFractionDigits: 2 });
const count = (value) => number.format(value);
const form = byId("water-scenario");
const units = byId("fleet-units");
const basis = byId("fleet-basis");
const net = byId("fleet-net");
const plots = byId("plan-plot");
const run = byId("run-allocation-agent");
const download = byId("download-water-plan");
const agentStatus = byId("allocation-agent-status");
const steps = byId("allocation-agent-steps");
const error = byId("fleet-error");
const guideForm = byId("allocation-guide-form");
const guideQuestion = byId("allocation-guide-question");
const guideButton = guideForm.querySelector("button");
const guideAnswer = byId("allocation-guide-answer");
let data;
let current;
let pending;
let guideRevision = 0;
let guidePending = false;

units.value = DEFAULT_SCENARIO.units;
units.max = MAX_UNITS;
basis.value = DEFAULT_SCENARIO.basis;
net.value = DEFAULT_SCENARIO.netPercent;

function items(list) {
  return list.map((text) => Object.assign(document.createElement("li"), { textContent: text }));
}

function selectPlot() {
  const farm = current.rows.find(({ id }) => id === plots.value);
  if (!farm) return;
  guideRevision += 1;
  guideAnswer.replaceChildren();
  byId("scene-fresh").textContent = count(farm.given);
  byId("scene-well").textContent = count(farm.groundwater);
  byId("scene-ecw").textContent = count(farm.mixedEcw);
  byId("scene-target").textContent = count(farm.targetEcw);
  window.sabkhaAllocationView = {
    share: farm.given / farm.demand, fresh: farm.given, well: farm.groundwater, mixedEcw: farm.mixedEcw,
  };
  window.dispatchEvent(new CustomEvent("sabkha:allocation", { detail: window.sabkhaAllocationView }));
  const area = `${count(farm.overlapPct)}% of the modeled plot overlaps salty groundwater`;
  byId("plan-plot-detail").textContent = `Plot ${farm.id} · ${farm.community}. ${farm.highRiskPixels} high-risk U-Net pixels and ${area}. Priority score ${count(farm.priority)}/100. At this allocation the mock mix is ${count(farm.mixedEcw)} dS/m against a ${count(farm.targetEcw)} dS/m target.`;
  byId("water-plan-rows").querySelectorAll("tr").forEach((row) => row.toggleAttribute("data-selected", row.dataset.plot === farm.id));
}

function render(plan) {
  const { summary, rows } = plan;
  current = plan;
  byId("plan-available").textContent = count(summary.available);
  byId("plan-needed").textContent = count(summary.requested);
  byId("plan-given").textContent = count(summary.allocated);
  byId("plan-unmet").textContent = count(summary.unmet);
  const coverage = summary.requested ? 100 * summary.allocated / summary.requested : 0;
  byId("plan-coverage").value = coverage;
  byId("coverage-label").textContent = summary.requested ? `${count(coverage)}%` : "No eligible claim";
  const energy = summary.energyKwh === null ? "The datasheet gives energy per litre at the reference condition." :
    `Producing the gross supply at the reference condition would use about ${count(summary.energyKwh)} kWh/day.`;
  const unreachable = summary.unreachable ? ` ${summary.unreachable} plot(s) have a target the fresh source cannot reach.` : "";
  byId("plan-detail").textContent = `${summary.targetsMet} reach target with this allocation · ${summary.partial} receive a partial supply · ${count(summary.unused)} L/day left over.${unreachable} ${energy}`;

  const selected = plots.value;
  plots.replaceChildren(...rows.map((row) => new Option(`${row.id} · ${row.name} · ${row.community}`, row.id)));
  plots.value = rows.some(({ id }) => id === selected) ? selected : rows[0].id;
  const tableRows = rows.map((row) => {
    const tr = document.createElement("tr");
    tr.dataset.plot = row.id;
    const rank = document.createElement("th");
    rank.scope = "row";
    rank.textContent = `${row.rank} · ${count(row.priority)}/100`;
    tr.append(rank);
    for (const cell of [row.id, `${count(row.overlapPct)}%`, count(row.required), count(row.given), count(row.mixedEcw), row.status]) {
      tr.insertCell().textContent = cell;
    }
    return tr;
  });
  byId("water-plan-rows").replaceChildren(...tableRows);
  plots.disabled = false;
  download.disabled = false;
  guideButton.disabled = guidePending;
  selectPlot();
}

function recommendations(list, status, trace = []) {
  byId("allocation-recommendations").replaceChildren(...items(list));
  agentStatus.textContent = status;
  steps.replaceChildren(...items(trace));
  steps.hidden = !trace.length;
}

function update() {
  byId("fleet-net-value").textContent = `${net.value}%`;
  pending?.abort();
  pending = null;
  if (!data) return;
  const valid = form.checkValidity();
  run.disabled = !valid;
  download.disabled = !valid;
  guideButton.disabled = !valid || guidePending;
  if (!valid) guideRevision += 1;
  error.hidden = valid;
  error.textContent = valid ? "" : `Enter a whole number from 0 to ${MAX_UNITS} for the machine count.`;
  if (!valid) return;
  render(calculateWaterPlan(data, { units: units.valueAsNumber, basis: basis.value, netPercent: net.valueAsNumber }));
  recommendations(planNotes(current), "Local calculation ready. Run the agent to review this scenario with Qwen.");
}

async function review() {
  const request = new AbortController();
  pending = request;
  const timer = setTimeout(() => request.abort(), 17000);
  run.disabled = true;
  recommendations([], "Running the allocation pipeline…");
  try {
    const response = await fetch("/api/allocation-plan", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(current.scenario), signal: request.signal,
    });
    if (!response.ok) throw new Error("Pipeline API unavailable.");
    const result = await response.json();
    if (pending !== request) return;
    render(result.plan);
    const trace = ["Loaded the saved U-Net screening results and mock farm inputs.", "Calculated Ma Hawa supply for this scenario.", "Optimized allocations across the shortlisted plots."];
    if (result.agent === "qwen") trace.push("Qwen reviewed the calculated plan and wrote the checks below.");
    const statuses = {
      qwen: "Qwen review complete · mock scenario",
      "not-configured": "Calculated on the server. Add GROQ_API_KEY in Vercel to enable the Qwen review.",
      unavailable: "Qwen is temporarily unavailable. The calculated plan and built-in checks are ready.",
    };
    recommendations(result.recommendations, statuses[result.agent], trace);
  } catch {
    if (pending === request) recommendations(planNotes(current), "The hosted review could not run. The browser calculation is ready. Use the Vercel deployment to try Qwen.");
  } finally {
    clearTimeout(timer);
    if (pending === request) {
      pending = null;
      run.disabled = false;
    }
  }
}

function showGuideAnswer(label, text) {
  const heading = Object.assign(document.createElement("small"), { textContent: label });
  const reply = Object.assign(document.createElement("p"), { textContent: text });
  guideAnswer.replaceChildren(heading, reply);
}

async function askGuide(event) {
  event.preventDefault();
  if (!current || !form.checkValidity() || guideButton.disabled) return;
  const question = guideQuestion.value.trim();
  if (!question) return;
  const farm = current.rows.find(({ id }) => id === plots.value);
  if (!farm) return;
  const revision = guideRevision;
  const facts = `In this mock scenario, plot ${farm.id} receives ${count(farm.given)} L/day from Ma Hawa and ${count(farm.groundwater)} L/day from the well. The estimated mix is ${count(farm.mixedEcw)} dS/m and the target is ${count(farm.targetEcw)} dS/m. ${farm.status}.`;
  showGuideAnswer("Calculated plot summary", facts);
  if (!window.sabkhaAgent) return;
  guidePending = true;
  guideButton.disabled = true;
  guideButton.textContent = "Waiting…";
  try {
    const reply = await window.sabkhaAgent.ask(question, { topic: "allocation", scenario: current.scenario, plotId: farm.id });
    if (revision === guideRevision) {
      showGuideAnswer("Live AI answer", reply);
      if (guideQuestion.value.trim() === question) guideQuestion.value = "";
    }
  } catch {
    if (revision === guideRevision) showGuideAnswer("Calculated plot summary · live guide unavailable", facts);
  } finally {
    guidePending = false;
    guideButton.textContent = "Ask";
    guideButton.disabled = !form.checkValidity();
  }
}

function saveCsv() {
  const lines = [["data_status", "priority_rank", "plot_id", "community", "map_overlap_pct", "freshwater_needed_l_day", "freshwater_allocated_l_day", "well_water_l_day", "mix_ecw_ds_m", "target_ecw_ds_m", "result"]];
  for (const row of current.rows) lines.push([current.dataStatus, row.rank, row.id, row.community, row.overlapPct,
    row.required, row.given, row.groundwater.toFixed(2), row.mixedEcw.toFixed(3), row.targetEcw, row.status]);
  const csv = lines.map((line) => line.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: "sabkhaguard-mock-allocation.csv" });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("input", update);
plots.addEventListener("change", selectPlot);
run.addEventListener("click", review);
download.addEventListener("click", saveCsv);
guideForm.addEventListener("submit", askGuide);

try {
  const response = await fetch("data/allocation-farms.json");
  if (!response.ok) throw new Error("Allocation data could not be loaded.");
  data = await response.json();
  update();
} catch {
  agentStatus.textContent = "The demo inputs could not load. Reload this page to try again.";
}
