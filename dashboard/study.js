import { compareOptions, readingsCsv, windowChange } from "./plot-study.mjs";
import { BUDGET_DEFAULTS, budgetCsv, plotBudget } from "./plot-budget.mjs";

const byId = id => document.getElementById(id);
const write = (id, value) => { byId(id).textContent = value; };
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format;
const indexText = value => value == null ? "No data" : value.toFixed(3);
const selector = byId("study-plot");
const slider = byId("study-season");
let loading, record, farms, selected;
const examples = new Map();

// A single fixed colour scale for every year and every plot.
function colour(value) {
  if (value === null) return "#939c9a";
  const palette = ["#ebc896","#dab978","#bbb468","#96ac55","#69a150","#388754","#15654d","#064538","#062f2a"];
  return palette[Math.max(0, Math.min(8, Math.round(value / 100)))];
}

function drawMap(plot, season) {
  const grid = byId("study-grid");
  const side = record.side;
  grid.setAttribute("viewBox", "0 0 " + side + " " + side);
  grid.setAttribute("aria-label", "Satellite greenness around plot " + selected.id + " in " +
    record.years[slider.value] + ". White dots mark " + plot.cells.length + " modeled squares.");
  const tiles = season.tile.map((value, i) =>
    `<rect x="${i % side}" y="${Math.floor(i / side)}" width="1" height="1" fill="${colour(value)}"/>`);
  const outline = plot.boundary.map(ring => "M" + ring.join("L") + "Z").join("");
  const dots = plot.cells.map(i =>
    `<circle cx="${i % side + .5}" cy="${Math.floor(i / side) + .5}" r=".125" stroke="#11281c" stroke-width=".04" fill="white"/>`);
  grid.innerHTML = `<g shape-rendering="crispEdges">${tiles.join("")}</g>
    <path d="${outline}" fill="none" stroke="#0d251daa" stroke-width=".18"/>
    <path d="${outline}" fill="none" stroke="white" stroke-width=".08"/>${dots.join("")}`;
}

function drawSeries(values, index) {
  const x = i => 10 + i * 480 / (values.length - 1);
  const y = v => 142 - v * 155;
  const line = (series, attrs) => {
    let path = "";
    series.forEach((value, i) => {
      if (value !== null) path += (series[i - 1] == null ? "M" : "L") + x(i) + "," + y(value);
    });
    return `<path d="${path}" fill="none" ${attrs}/>`;
  };
  byId("study-graph").innerHTML = [0, .4, .8].map(v =>
    `<path d="M10 ${y(v)}H490" stroke="#ffffff30"/><text x="11" y="${y(v) - 4}" fill="#d5e2d5" font-size="13">${v}</text>`).join("") +
    line(record.region.median, 'stroke="#e9d7b4" stroke-dasharray="6 6" stroke-width="2"') +
    line(values, 'stroke="#c5f49a" stroke-width="3"') +
    `<path d="M${x(index)} 9V140" stroke="#fff9" stroke-dasharray="3 4"/>` +
    values.map((v, i) => v == null ? "" :
      `<circle cx="${x(i)}" cy="${y(v)}" r="${i === index ? 8 : 4}" stroke="#10271c" stroke-width="2" fill="${i === index ? "white" : "#c5f49a"}"/>`).join("");
}

function showSeason() {
  const plot = record.plots[selected.id];
  const index = Number(slider.value);
  const season = plot.seasons[index];
  slider.setAttribute("aria-valuetext", String(record.years[index]));
  write("study-year", record.years[index]);
  write("grid-year", record.years[index]);
  byId("prev-year").disabled = index === 0;
  byId("next-year").disabled = index === record.years.length - 1;
  write("plot-index", indexText(season.ndvi));
  write("region-index", indexText(record.region.median[index]));
  write("cell-note", `${plot.flagged.length} of ${plot.cells.length} modeled squares flagged · ${season.valid} with greenness data in ${record.years[index]}`);
  const caution = plot.cells.length === 1 ? "Only one square represents this plot. It may include neighbouring land. " : "";
  const [low, high] = plot.groundwaterBand.split("–<");
  write("study-caution", caution + `The 2016–17 map puts groundwater here between ${number(low)} and under ${number(high)} mg/L of dissolved solids. The supplying well is unknown.`);
  drawSeries(plot.seasons.map(item => item.ndvi), index);
  drawMap(plot, season);
  [...byId("study-ticks").children].forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
}

const budgetForm = byId("budget-inputs");
const money = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format;
let currentBudget;

function showBudget() {
  const farm = examples.get(selected?.id);
  if (!farm) return;
  write("budget-id", farm.id);
  const valid = budgetForm.checkValidity();
  byId("budget-results").hidden = !valid;
  byId("budget-error").hidden = valid;
  currentBudget = null;
  if (!valid) return;
  const settings = {};
  for (const key of Object.keys(BUDGET_DEFAULTS)) {
    const field = budgetForm.elements.namedItem(key);
    settings[key] = field.value === "" ? null : field.valueAsNumber;
  }
  currentBudget = plotBudget(farm, byId("leak-rate").valueAsNumber, byId("study-units").valueAsNumber, settings);
  byId("budget-rows").replaceChildren(...currentBudget.rows.map(row => {
    const tr = document.createElement("tr");
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = row.label;
    tr.append(label);
    tr.insertCell().textContent = money(row.pumpedM3);
    const result = tr.insertCell();
    result.textContent = row.meetsTarget ? "Yes" : "No";
    result.dataset.ar = row.meetsTarget ? "نعم" : "لا";
    result.className = row.meetsTarget ? "met" : "unmet";
    const total = tr.insertCell();
    total.textContent = money(row.total ?? row.beforeRepair);
    if (row.total === null) {
      const quote = document.createElement("small");
      quote.textContent = "+ quote";
      quote.dataset.ar = "+ الإصلاح";
      total.append(quote);
    }
    return tr;
  }));
  byId("budget-missing").hidden = !currentBudget.rows.some(row => row.total === null);
  write("budget-volume", money(currentBudget.avoidedM3) + " m³");
  write("budget-saving", "AED " + money(currentBudget.repairCeiling));
}

function resetBudget() {
  for (const [key, value] of Object.entries(BUDGET_DEFAULTS)) {
    budgetForm.elements.namedItem(key).value = value ?? "";
  }
  showBudget();
}
budgetForm.addEventListener("submit", event => event.preventDefault());
budgetForm.addEventListener("input", showBudget);
byId("budget-reset").addEventListener("click", resetBudget);
byId("budget-download").addEventListener("click", () => {
  if (!currentBudget) return;
  const link = document.createElement("a");
  link.href = "data:text/csv;charset=utf-8," + encodeURIComponent(budgetCsv(currentBudget));
  link.download = "liwa-" + currentBudget.farm.id + "-example-budget.csv";
  link.click();
});
resetBudget();

function showTrial() {
  const example = examples.get(selected.id);
  byId("study-trial").hidden = !example;
  if (!example) return;
  write("trial-assumptions", `For plot ${selected.id}, imagine delivering ${number(example.demand)} L/day in every option. The example well reads ${example.wellEcw} dS/m and fresh water reads ${example.freshEcw} dS/m. The example target is ${example.targetEcw} dS/m. Lower readings mean less salt.`);
  const leak = Number(byId("leak-rate").value);
  const machines = Number(byId("study-units").value);
  const { rows, pumpReduction, shortfall, unitsNeeded } = compareOptions(example, leak, machines);
  write("leak-pct", leak + "%");
  write("study-units-value", machines);
  const scale = 100 / rows[0].pumped;
  byId("trial-rows").innerHTML = rows.map(row => `
    <div class="trial-row">
      <strong>${row.label}</strong>
      <div class="budget-line" role="img" aria-label="${number(row.delivered)} L from the well delivered, ${number(row.fresh)} L from air and ${number(row.lost)} L lost">
        <i style="width:${row.delivered * scale}%"></i><i style="width:${row.fresh * scale}%"></i><i style="width:${row.lost * scale}%"></i>
      </div>
      <span>${number(row.pumped)} L<small>pumped / day</small></span>
      <span>${row.ec.toFixed(2)} dS/m<small>mixed water</small></span>
      <span>${number(row.energy)} kWh<small>from air / day</small></span>
    </div>`).join("");
  write("trial-result", pumpReduction > 0 ? number(pumpReduction) + " L less pumped per day" : "No change in pumping");
  const outcome = shortfall > 0 ?
    `The blend is ${number(shortfall)} L/day short of the example target. It would take ${unitsNeeded} machines at the reference output.` :
    "The blend reaches the example target at the reference output.";
  write("trial-detail", `Compared with well water alone, repairing the line avoids ${number(rows[0].lost)} L of leakage and the blend replaces ${number(rows[3].fresh)} L of delivered well water. ${outcome}`);
  showBudget();
}

function showPlot(id) {
  selected = id ? farms.find(farm => farm.id === id) : farms[0];
  if (!selected) {
    byId("study-loading").hidden = false;
    byId("study-content").hidden = true;
    write("study-loading", "This plot is outside the shortlist. Choose All 25 plots to find a recorded plot.");
    return;
  }
  selector.value = selected.id;
  const plot = record.plots[selected.id];
  write("study-title", selected.community);
  const first = indexText(plot.seasons[0].ndvi);
  const last = indexText(plot.seasons.at(-1).ndvi);
  write("study-summary", `Plot ${selected.id} · ${selected.name}. Its greenness index was ${first} in ${record.years[0]} and ${last} in ${record.years.at(-1)}. These satellite readings alone cannot confirm salinity.`);
  byId("study-download").href = "data:text/csv;charset=utf-8," + encodeURIComponent(readingsCsv(record, selected.id));
  byId("study-download").download = "liwa-" + selected.id + "-ndvi.csv";
  showSeason();
  showTrial();
  const change = windowChange(plot);
  write("change-readout", change === null ? "Insufficient data" :
    `Plot ${selected.id} · ${change > 0 ? "+" : ""}${change.toFixed(3)} NDVI`);
  for (const button of byId("change-plot").children) {
    button.setAttribute("aria-pressed", String(button.dataset.id === selected.id));
  }
}

function buildChangePlot() {
  const items = farms.map(plot => ({ id: plot.id, delta: windowChange(plot) }))
    .filter(item => item.delta !== null).sort((a,b) => a.delta - b.delta);
  const lower = items.filter(item => item.delta < 0).length;
  write("study-context-heading", `${lower} of ${items.length} plots were less green`);
  const largest = Math.max(.001, ...items.map(item => Math.abs(item.delta)));
  byId("change-plot").replaceChildren(...items.map(({ id, delta }) => {
    const button = document.createElement("button");
    button.dataset.id = id;
    button.title = `Plot ${id} · ${delta.toFixed(3)} NDVI`;
    button.setAttribute("aria-label", button.title);
    button.className = delta < 0 ? "decline" : "gain";
    button.style.setProperty("--difference", 46 * Math.abs(delta) / largest + "%");
    button.addEventListener("click", () => {
      selectPlot(id);
      selector.focus({preventScroll:true});
      scrollTo({top:0, behavior:"instant"});
    });
    return button;
  }));
}

async function fetchData(name) {
  const response = await fetch("data/" + name + ".json");
  if (!response.ok) throw new Error(name);
  return response.json();
}

async function loadStudy() {
  // The satellite record stays accessible even without demo water inputs.
  record = await fetchData("plot-seasons");
  farms = Object.values(record.plots).sort((a, b) => a.rank - b.rank);
  fetchData("allocation-farms").then(inputs => {
    if (inputs.dataStatus !== "mock") return;
    for (const farm of inputs.farms) examples.set(farm.id, farm);
    if (selected) showTrial();
  }).catch(error => console.warn("Water examples unavailable", error));
  selector.replaceChildren(...farms.map(farm => new Option("Plot " + farm.id + " · " + farm.name, farm.id)));
  buildChangePlot();
  slider.max = record.years.length - 1;
  const requestedYear = Number(new URLSearchParams(location.search).get("season"));
  slider.value = record.years.includes(requestedYear) ? record.years.indexOf(requestedYear) : slider.max;
  write("region-count", number(record.region.cells));
  byId("study-ticks").replaceChildren(...record.years.map((year, index) => {
    const button = document.createElement("button");
    button.textContent = year;
    button.addEventListener("click", () => {
      slider.value = index;
      slider.dispatchEvent(new Event("input"));
    });
    return button;
  }));
}

async function enterStudy() {
  if (byId("study").hidden) return;
  try {
    loading ??= loadStudy();
    await loading;
    byId("study-loading").hidden = true;
    byId("study-content").hidden = false;
    showPlot(location.hash.split("-")[1]);
  } catch (error) {
    console.warn("Plot explorer could not load", error);
    loading = null;
    byId("study-content").hidden = true;
    byId("study-loading").hidden = false;
    write("study-loading", "The plot record could not load. Check your connection and reload this page.");
  }
}

function selectPlot(id) {
  history.replaceState(null, "", "#study-" + id);
  showPlot(id);
}
selector.addEventListener("change", () => selectPlot(selector.value));
for (const [name, direction] of [["prev-year", -1], ["next-year", 1]]) {
  byId(name).addEventListener("click", () => {
    slider.value = Number(slider.value) + direction;
    slider.dispatchEvent(new Event("input"));
  });
}
slider.addEventListener("input", showSeason);
for (const id of ["leak-rate", "study-units"]) byId(id).addEventListener("input", showTrial);
window.addEventListener("hashchange", enterStudy);
enterStudy();

function showAudit({ truth, predictions }, key) {
  const predicted = predictions[key];
  const states = truth.map((high, i) =>
    high ? (predicted[i] ? "caught" : "missed") : (predicted[i] ? "false-alarm" : "correct-low"));
  const count = state => states.filter(item => item === state).length;
  const correct = count("caught") + count("correct-low");
  const high = count("caught") + count("missed");
  write("audit-headline", `${count("caught")} of ${high} high squares found`);
  write("audit-summary", `${correct} of ${truth.length} labels matched (${(100 * correct / truth.length).toFixed(2)}%). High squares missed · ${count("missed")}. False alarms · ${count("false-alarm")}.`);
  byId("audit-dots").replaceChildren(...states.map(state => {
    const dot = document.createElement("i");
    dot.className = state;
    return dot;
  }));
  for (const button of document.querySelectorAll(".audit-switch button")) {
    button.setAttribute("aria-pressed", String(button.dataset.window === key));
  }
}

fetchData("model-review").then(review => {
  showAudit(review, "10");
  byId("model-audit").hidden = false;
  for (const button of document.querySelectorAll(".audit-switch button")) {
    button.addEventListener("click", () => showAudit(review, button.dataset.window));
  }
}).catch(error => console.warn("Model comparison unavailable", error));
