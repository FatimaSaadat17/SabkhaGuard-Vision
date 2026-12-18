"use strict";

const data = window.liwaDashboard;
const evidence = window.sabkhaModelEvidence;
const $ = (id) => document.getElementById(id);
const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format;
const formatInteger = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const layerNames = {
  coverage: "Salt levels from the older soil map",
  unet: "Areas to check for stress",
  ndvi: "How green the plants look",
};

const labelMeta = {
  1: ["Low", "#5dd18d"],
  2: ["Moderate", "#ffd46b"],
  3: ["High", "#f15a45"],
  4: ["Not in the old survey", "#cad4cd"],
  5: ["Survey labels overlap", "#ac74e6"],
  6: ["No clear image", "#5eadfb"],
};

const shortlistedPlots = [
  { rank: 1, id: "341792", lon: 53.68648, lat: 23.135093, pixels: 6, number: "FRM5", community: "Mahdar Latir", district: "Western Mahadir", overlap: 100, band: "10,000–<25,000 mg/L", ecw: 17.15, ece: 17.75 },
  { rank: 2, id: "352041", lon: 53.760758, lat: 23.13056, pixels: 6, number: "FRM31", community: "Mahdar Shamkhat Mzeer'ah", district: "Mzeer'ah", overlap: 100, band: "10,000–<25,000 mg/L", ecw: 17.42, ece: 19.5 },
  { rank: 3, id: "38032", lon: 53.765474, lat: 23.132102, pixels: 6, number: "FRM26", community: "Mahdar Shamkhat Mzeer'ah", district: "Mzeer'ah", overlap: 85.71, band: "10,000–<25,000 mg/L", ecw: 17.7, ece: 21.25 },
  { rank: 4, id: "38290", lon: 53.762006, lat: 23.134329, pixels: 5, number: "FRM1001", community: "Mahdar Shamkhat Mzeer'ah", district: "Mzeer'ah", overlap: 100, band: "10,000–<25,000 mg/L", ecw: 17.97, ece: 23 },
  { rank: 5, id: "348970", lon: 53.793288, lat: 23.146233, pixels: 5, number: "FRM1", community: "Mahdar Mzeer'ah", district: "Mzeer'ah", overlap: 83.33, band: "4,000–<7,000 mg/L", ecw: 8.87, ece: 24.75 },
];
let farmRecords = shortlistedPlots;
let showAllFarms = false;

function setProjectFacts() {
  if (!data) return;
  $("hero-plot-count").textContent = data.verification?.plots ?? 25;
  $("stat-scenes").textContent = formatInteger(data.training?.scenes ?? data.source_scenes ?? 0);
  $("stat-coverage").textContent = `${format(data.coverage.label_coverage_pct_of_agricultural_pixels)}%`;
  const years = data.imagery_years ?? [];
  $("stat-years").textContent = years.length > 1 ? `${years[0]}–${years.at(-1).slice(-2)}` : years[0] ?? "—";
  $("stat-training-locations").textContent = formatInteger(evidence?.trainingLocations ?? data.training?.locations ?? 0);
  if (evidence) $("stat-baseline-accuracy").textContent = `${(100 * evidence.holdoutLow / evidence.holdoutPixels).toFixed(2)}%`;
  $("stat-high-risk").textContent = formatInteger(evidence?.predictedHighRiskPixels ?? data.layers?.unet?.[3] ?? 0);
  $("resolution").textContent = `Each map square is ${format(data.resolution)} m wide`;
  $("source-ead").href = data.soil_source;
  if (evidence) {
    $("overlap-pixels").textContent = formatInteger(evidence.highRiskWithGroundwaterAtLeast4000Pixels);
    $("regional-area").textContent = evidence.mappedOverlapAreaHa.toFixed(2) + " ha";
    $("shortlist-cells").textContent = Math.round(evidence.shortlistedOverlapAreaHa * 10000 / data.resolution ** 2);
    $("overlap-hectares").textContent = `${format(evidence.shortlistedOverlapAreaHa)} ha`;
    $("evidence-accuracy").textContent = `${format(evidence.holdoutAccuracyPct)}%`;
    $("evidence-f1").textContent = `${format(evidence.holdoutMacroF1Pct)}%`;
    $("evidence-recall").textContent = `${format(evidence.highClassRecallPct)}%`;
    $("evidence-observations").textContent = formatInteger(evidence.trainingObservations);
    $("later-allocation").textContent = `Current input: ${formatInteger(evidence.shortlistedPlots)} plots, ${format(evidence.shortlistedOverlapAreaHa)} ha overlap`;
    $("later-forecast").textContent = `Current input: ${formatInteger(data.training?.seasons ?? 10)} annual composites, ${formatInteger(evidence.sentinelScenes)} scenes`;
    $("later-ai").textContent = `Current input: ${formatInteger(evidence.trainingObservations)} observations, ${formatInteger(evidence.shortlistedPlots)} plot rows`;
  }
  if (data.mock) {
    $("later-delivery").textContent = `Example scenario: ${formatInteger(data.mock.freshwater_l_per_day_total)} L/day fresh water`;
  }
}

function renderLegend(layer) {
  const legend = $("legend");
  legend.replaceChildren();

  if (layer === "ndvi") {
    const row = document.createElement("li");
    row.className = "ndvi-ramp";
    row.innerHTML = "<span>Lower greenness</span><span>Higher greenness</span>";
    legend.append(row);
    return;
  }

  const counts = data?.layers?.[layer] ?? {};
  Object.entries(counts).forEach(([code, count]) => {
    if (!count && Number(code) > 3) return;
    if (layer === "unet" && Number(code) === 2 && !count) return;
    const [name, color] = labelMeta[code];
    const row = document.createElement("li");
    const label = document.createElement("span");
    label.className = "legend-label";
    const swatch = document.createElement("i");
    swatch.className = "swatch";
    swatch.style.background = color;
    label.append(swatch, document.createTextNode(name));
    const value = document.createElement("strong");
    value.textContent = formatInteger(count);
    row.append(label, value);
    legend.append(row);
  });
}

function setLayer(layer) {
  document.querySelectorAll("[data-layer]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.layer === layer));
  });

  window.sabkhaMaps?.setLayer(layer);

  const years = data?.imagery_years ?? [];
  const period = years.length > 1 ? `${years[0]}–${years.at(-1)} seasonal composites` : "Sentinel-2 composite";
  const periodByLayer = {
    coverage: `Older soil map over ${data?.start?.slice(0, 4) ?? "2026"} imagery`,
    unet: `Model learned from ${period}`,
    ndvi: `Plant greenness, January to March ${data?.ndvi_year ?? "2026"}`,
  };
  $("map-period").textContent = periodByLayer[layer];
  $("legend-title").textContent = layerNames[layer];
  $("legend-caption").textContent = layer === "ndvi" ? "Darker green marks areas where plants look greener." : "Number of map squares in each group.";
  $("map-note").textContent = {
    coverage: "The older soil survey grouped areas by salt level.",
    unet: "The model flags areas where crops or soil may be under stress.",
    ndvi: "This satellite measure shows how green the plants look.",
  }[layer];
  renderLegend(layer);
}

function setupMap() {
  const maps = window.sabkhaMaps;
  try {
    maps.setPlots(farmRecords);
    maps.explorer($("map3d"));
  } catch (error) {
    console.warn("3D map unavailable:", error);
    $("map3d").textContent = "The map needs WebGL, which this browser has turned off. Try another browser or turn on hardware acceleration.";
    return;
  }
  if ($("hero-map")) {
    try { maps.hero($("hero-map")); } catch (error) { console.warn("Hero map unavailable:", error); }
  }

  maps.on("select", (plot) => {
    $("plot-card").hidden = !plot;
    if (!plot) return;
    $("card-rank").textContent = plot.rank;
    $("card-name").textContent = `Farm ${plot.number}`;
    $("card-place").textContent = `${plot.community}, ${plot.district}. Plot ${plot.id}`;
    $("card-overlap").textContent = `${format(plot.overlap)}%`;
    $("card-band").textContent = plot.band;
  });
  maps.on("tour", (running) => {
    $("tour").textContent = running ? "Stop the flight" : "Fly over the top 5";
    $("tour").setAttribute("aria-pressed", String(running));
  });
  $("tour").addEventListener("click", () => maps.toggleTour());
  $("top-down").addEventListener("click", () => maps.topDown());
  $("reset").addEventListener("click", () => maps.home());
}

function renderFarms() {
  const list = $("farm-list");
  list.replaceChildren();
  const visiblePlots = showAllFarms ? farmRecords : farmRecords.slice(0, 5);
  visiblePlots.forEach((plot) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "farm-card";
    button.dataset.plotId = plot.id;
    button.innerHTML = `
      <span class="farm-rank">${String(plot.rank).padStart(2, "0")}</span>
      <span class="farm-main"><strong>Farm ${plot.number}</strong><small>${plot.community}, ${plot.district}</small></span>
      <span class="farm-risk"><strong>${format(plot.overlap)}% flagged</strong><small>of modeled squares</small></span>`;
    button.setAttribute("aria-label", `Rank ${plot.rank}: farm ${plot.number} in ${plot.community}, ${format(plot.overlap)}% of modeled squares flagged. Show details.`);
    list.append(button);
  });
  const more = document.createElement("button");
  more.type = "button";
  more.className = "list-more";
  more.innerHTML = showAllFarms
    ? `<span>Showing all ${farmRecords.length} farms</span><strong>Show only the top 5</strong>`
    : `<span>Showing the top 5 of ${farmRecords.length} farms</span><strong>Show all ${farmRecords.length} farms</strong>`;
  more.addEventListener("click", () => { showAllFarms = !showAllFarms; renderFarms(); });
  list.append(more);
}

// Place names arrive in capitals in the CSV export. Show them in title case.
function titleCase(text) {
  return String(text).toLowerCase().replace(/(^|[\s-])([a-z])/g, (_match, gap, letter) => gap + letter.toUpperCase());
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') { value += '"'; index += 1; }
      else quoted = !quoted;
    } else if (char === "," && !quoted) {
      row.push(value); value = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(value); value = "";
      if (row.some(Boolean)) rows.push(row);
      row = [];
    } else value += char;
  }
  if (value || row.length) { row.push(value); rows.push(row); }
  const [headers, ...records] = rows;
  return records.map((cells) => Object.fromEntries(headers.map((header, index) => [header.replace(/^\uFEFF/, ""), cells[index] ?? ""])));
}

async function loadAllFarms() {
  try {
    const [candidateResponse, mockResponse] = await Promise.all([
      fetch("data/candidate-plots.csv"),
      fetch("data/plot-verification-mock.csv"),
    ]);
    if (!candidateResponse.ok || !mockResponse.ok) return;
    const candidates = parseCsv(await candidateResponse.text());
    const mockRows = parseCsv(await mockResponse.text());
    const mockById = new Map(mockRows.map((row) => [row.plot_id, row]));
    farmRecords = candidates.map((row) => {
      const mock = mockById.get(row.plot_id) ?? {};
      return {
        rank: Number(row.rank), id: row.plot_id, number: row.plot_number,
        community: titleCase(row.community.replaceAll("`", "'")), district: titleCase(row.district.replaceAll("`", "'")),
        overlap: Number(row.overlap_pct_of_modeled_plot), band: `${row.overlap_groundwater_bands_mg_l} mg/L`,
        lon: Number(row.longitude), lat: Number(row.latitude), pixels: Number(row.overlap_pixels),
        ecw: Number(mock.well_ecw_ds_m), ece: Number(mock.soil_ece_ds_m),
      };
    });
    renderFarms();
    window.sabkhaMaps?.setPlots(farmRecords);
  } catch {
    // Direct file previews cannot fetch adjacent CSV files; the embedded top-five fallback remains usable.
  }
}

function setupPlotDialog() {
  const dialog = $("plot-dialog");
  $("farm-list").addEventListener("click", (event) => {
    const card = event.target.closest("[data-plot-id]");
    if (!card) return;
    const plot = farmRecords.find((item) => item.id === card.dataset.plotId);
    if (!plot) return;
    $("dialog-map").dataset.plotId = plot.id;
    $("dialog-study").href = "#study-" + plot.id;
    $("plot-dialog-title").textContent = `Farm ${plot.number}`;
    $("plot-dialog-location").textContent = `${plot.community}, ${plot.district}. Plot ${plot.id}`;
    $("dialog-overlap").textContent = `${format(plot.overlap)}%`;
    $("dialog-band").textContent = plot.band;
    $("dialog-ecw").textContent = `${format(plot.ecw)} dS/m`;
    $("dialog-ece").textContent = `${format(plot.ece)} dS/m`;
    dialog.showModal();
  });
  $("dialog-map").addEventListener("click", () => {
    dialog.close();
    $("map3d").scrollIntoView({ block: "center" });
    window.sabkhaMaps?.select($("dialog-map").dataset.plotId);
  });
  $("dialog-study").addEventListener("click", () => dialog.close());
  $("dialog-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", (event) => {
    const box = dialog.getBoundingClientRect();
    const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) dialog.close();
  });
}

function setRangeFill(input) {
  const value = (Number(input.value) - Number(input.min)) / (Number(input.max) - Number(input.min));
  input.style.setProperty("--range", `${value * 100}%`);
}

function setupBlendLab() {
  const well = $("well-ec");
  const target = $("target-ec");
  const awg = $("awg-ec");
  const demand = $("daily-demand");
  const inputs = [well, target, awg, demand];

  function calculate() {
    inputs.forEach(setRangeFill);
    const wellValue = Number(well.value);
    const targetValue = Number(target.value);
    const awgValue = Number(awg.value);
    const demandValue = Number(demand.value);
    const denominator = wellValue - awgValue;
    const rawShare = denominator > 0 ? (wellValue - targetValue) / denominator : 0;
    const share = Math.max(0, Math.min(1, rawShare));
    const groundwaterShare = 1 - share;
    const freshwaterVolume = demandValue * share;
    const groundwaterVolume = demandValue - freshwaterVolume;
    const mixedSalt = share * awgValue + groundwaterShare * wellValue;
    const mixReading = `${mixedSalt.toFixed(2)} dS/m`;

    $("well-ec-output").textContent = `${wellValue.toFixed(2)} dS/m`;
    $("target-ec-output").textContent = `${targetValue.toFixed(2)} dS/m`;
    $("awg-ec-output").textContent = `${awgValue.toFixed(2)} dS/m`;
    $("daily-demand-output").textContent = `${formatInteger(demandValue)} L/day`;
    $("freshwater-share").textContent = rawShare > 1 ? "No mix" : `${(share * 100).toFixed(2)}%`;
    $("blend-explanation").textContent = rawShare > 1
      ? `Even using only Ma Hawa water gives ${mixReading}, above your goal.`
      : share === 0
        ? `The well water is already at or below your goal. This example needs no fresh water.`
        : `This mix brings the salt reading down to ${mixReading} while keeping the daily litres the same.`;
    $("freshwater-volume").textContent = formatInteger(freshwaterVolume);
    $("groundwater-volume").textContent = formatInteger(groundwaterVolume);
    $("freshwater-bar").style.width = `${share * 100}%`;
    $("groundwater-bar").style.width = `${groundwaterShare * 100}%`;

    // An unreachable target has no valid machine count, even at 100% fresh water.
    $("units-needed").textContent = rawShare > 1 ? "Unreachable" : formatInteger(Math.ceil(freshwaterVolume / 3300));
    $("units-note").textContent = rawShare > 1 ? "The fresh water itself exceeds the target." : `at 3,300 L/day (26.6°C, 60% humidity), ${formatInteger(Math.ceil(freshwaterVolume / 6000))} at best`;
    $("energy-needed").textContent = rawShare > 1 ? "—" : formatInteger(freshwaterVolume * 0.35);
    const covers = (litres) => Math.min(100, Math.round((litres * 100) / freshwaterVolume));
    $("unit-covers").textContent = rawShare > 1 ? "—" : freshwaterVolume > 0 ? `${covers(3300)}–${covers(6000)}%` : "0 needed";
    window.sabkhaShare = share;
    window.sabkhaInputs = { share, well: wellValue, target: targetValue, awg: awgValue, demand: demandValue };
    window.dispatchEvent(new CustomEvent("sabkha:blend", { detail: window.sabkhaInputs }));
  }

  inputs.forEach((input) => input.addEventListener("input", calculate));
  calculate();
}

function setupNavigation() {
  const header = $("site-header");
  const toggle = $("menu-toggle");
  const nav = $("site-nav");
  const progress = $("reading-progress");

  function onScroll() {
    header.classList.toggle("scrolled", scrollY > 40);
    const scrollable = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform = `scaleX(${scrollable > 0 ? scrollY / scrollable : 0})`;
  }
  addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const pages = [...document.querySelectorAll("[data-page]")];
  const overview = document.querySelector('[data-page="story"]');
  const main = $("main");
  const title = document.title;
  main.tabIndex = -1;
  document.querySelector(".skip-link").addEventListener("click", event => {
    event.preventDefault();
    main.focus({preventScroll: true});
    scrollTo({top: 0, behavior: "instant"});
  });

  function closeNav() {
    nav.querySelectorAll("details[open]").forEach(menu => menu.open = false);
    nav.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = "Menu";
  }
  toggle.addEventListener("click", () => {
    if (nav.classList.contains("open")) return closeNav();
    nav.classList.add("open");
    toggle.setAttribute("aria-expanded", "true");
    toggle.textContent = "Close";
  });
  document.addEventListener("click", event => {
    if (!toggle.contains(event.target) && !event.target.closest("#site-nav summary")) closeNav();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      const opener = nav.classList.contains("open") ? toggle : nav.querySelector("details[open] summary");
      closeNav();
      opener?.focus();
    }
  });

  // Keep one instance of the models and sliders as visitors move between views.
  function navigate() {
    const target = /^#study-\d+$/.test(location.hash) ? $("study") : $(location.hash.slice(1));
    const page = target?.id === "sources"
      ? $("project-evidence").closest("[data-page]")
      : target?.closest("[data-page]") || overview;
    const changed = page.hidden || !document.body.dataset.view;
    pages.forEach(view => view.hidden = view !== page);
    document.body.dataset.view = page.dataset.page;
    document.title = page === overview ? window.sabkhaLocale.text(title) : page.querySelector(".breadcrumb span").textContent + " · SabkhaGuard";
    if (changed) {
      window.dispatchEvent(new Event("resize"));
      if (target) main.focus({preventScroll: true});
    }
    const anchor = target && (page === overview || ["farms", "runoff-demo", "later", "sources", "technology", "screening"].includes(target.id));
    if (anchor) target.scrollIntoView({behavior: "instant"});
    else scrollTo({top: 0, behavior: "instant"});
    onScroll();
  }
  // A repeated link does not emit hashchange. Apply the same scroll target.
  document.addEventListener("click", event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const stop = $(link.hash.slice(1));
    if (!overview.hidden && stop?.closest(".descent")) {
      event.preventDefault();
      if (location.hash !== link.hash) history.pushState(null, "", link.hash);
      stop.scrollIntoView({behavior: reducedMotion.matches ? "instant" : "smooth", block:"start"});
    } else if (link.hash === location.hash && link.hash) {
      event.preventDefault();
      navigate();
    }
  });
  window.addEventListener("hashchange", navigate);
  navigate();
}

setProjectFacts();
renderFarms();
loadAllFarms();
setupPlotDialog();
setupBlendLab();
setupNavigation();

setLayer("unet");
setupMap();
document.querySelectorAll("[data-layer]").forEach((button) => button.addEventListener("click", () => setLayer(button.dataset.layer)));
