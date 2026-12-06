"use strict";

const data = window.liwaDashboard;
const evidence = window.sabkhaModelEvidence;
const $ = (id) => document.getElementById(id);
const format = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const formatInteger = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const layerNames = {
  coverage: "Historical EAD soil levels",
  unet: "U-Net agricultural stress risk",
  ndvi: "Vegetation greenness",
};

const labelMeta = {
  1: ["Low", "#5dd18d"],
  2: ["Moderate", "#ffd46b"],
  3: ["High", "#f15a45"],
  4: ["No mapped label", "#cad4cd"],
  5: ["Overlapping labels", "#ac74e6"],
  6: ["No usable imagery", "#5eadfb"],
};

const shortlistedPlots = [
  { rank: 1, id: "341792", number: "FRM5", community: "Mahdar Latir", district: "Western Mahadir", overlap: 100, band: "10,000–<25,000 mg/L", ecw: 17.15, ece: 17.75 },
  { rank: 2, id: "352041", number: "FRM31", community: "Mahdar Shamkhat Mzeer'ah", district: "Mzeer'ah", overlap: 100, band: "10,000–<25,000 mg/L", ecw: 17.42, ece: 19.5 },
  { rank: 3, id: "38032", number: "FRM26", community: "Mahdar Shamkhat Mzeer'ah", district: "Mzeer'ah", overlap: 85.71, band: "10,000–<25,000 mg/L", ecw: 17.7, ece: 21.25 },
  { rank: 4, id: "38290", number: "FRM1001", community: "Mahdar Shamkhat Mzeer'ah", district: "Mzeer'ah", overlap: 100, band: "10,000–<25,000 mg/L", ecw: 17.97, ece: 23 },
  { rank: 5, id: "348970", number: "FRM1", community: "Mahdar Mzeer'ah", district: "Mzeer'ah", overlap: 83.33, band: "4,000–<7,000 mg/L", ecw: 8.87, ece: 24.75 },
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
  $("stat-holdout-accuracy").textContent = `${format(evidence?.holdoutAccuracyPct ?? 0)}%`;
  $("stat-high-risk").textContent = formatInteger(evidence?.predictedHighRiskPixels ?? data.layers?.unet?.[3] ?? 0);
  $("resolution").textContent = `Each map square is ${format(data.resolution)} m wide`;
  $("source-ead").href = data.soil_source;
  if (evidence) {
    $("overlap-pixels").textContent = formatInteger(evidence.highRiskWithGroundwaterAtLeast4000Pixels);
    $("overlap-hectares").textContent = `${format(evidence.shortlistedOverlapAreaHa)} ha`;
    $("evidence-accuracy").textContent = `${format(evidence.holdoutAccuracyPct)}%`;
    $("evidence-f1").textContent = `${format(evidence.holdoutMacroF1Pct)}%`;
    $("evidence-recall").textContent = `${format(evidence.highClassRecallPct)}%`;
    $("evidence-observations").textContent = formatInteger(evidence.trainingObservations);
    $("later-allocation").textContent = `Current input · ${formatInteger(evidence.shortlistedPlots)} plots / ${format(evidence.shortlistedOverlapAreaHa)} ha overlap`;
    $("later-forecast").textContent = `Current input · ${formatInteger(data.training?.seasons ?? 10)} annual composites / ${formatInteger(evidence.sentinelScenes)} scenes`;
    $("later-ai").textContent = `Current input · ${formatInteger(evidence.trainingObservations)} observations / ${formatInteger(evidence.shortlistedPlots)} plot rows`;
  }
  if (data.mock) {
    $("later-delivery").textContent = `Mock scenario · ${formatInteger(data.mock.freshwater_l_per_day_total)} L/day freshwater`;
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

  const overlay = $("overlay");
  overlay.style.opacity = "0";
  overlay.src = `assets/model/${layer}.png`;
  overlay.alt = `${layerNames[layer]} over candidate farmland in Liwa`;
  const reveal = () => { overlay.style.opacity = "1"; };
  if (overlay.complete) requestAnimationFrame(reveal);
  else overlay.addEventListener("load", reveal, { once: true });

  const years = data?.imagery_years ?? [];
  const period = years.length > 1 ? `${years[0]}–${years.at(-1)} seasonal composites` : "Sentinel-2 composite";
  const periodByLayer = {
    coverage: `Historical EAD labels · ${data?.start?.slice(0, 4) ?? "2026"} imagery`,
    unet: `U-Net trained on ${period}`,
    ndvi: `NDVI · January–March ${data?.ndvi_year ?? "2026"}`,
  };
  $("map-period").textContent = periodByLayer[layer];
  $("legend-title").textContent = layerNames[layer];
  $("legend-caption").textContent = layer === "ndvi" ? "Relative vegetation greenness across likely farmland." : "Map-square count in each visible class.";
  $("map-note").textContent = {
    coverage: "Historical soil survey over Sentinel-2 imagery",
    unet: "Low and high agricultural stress risk predicted by U-Net",
    ndvi: "Vegetation greenness over likely agricultural land",
  }[layer];
  renderLegend(layer);
}

function setupMap() {
  const viewport = $("viewport");
  const plane = $("plane");
  let zoom = 1;
  let x = 0;
  let y = 0;
  let drag = null;

  function draw() {
    const aspect = data?.map?.aspect ?? 2.1102;
    const fittedWidth = Math.max(viewport.clientWidth, viewport.clientHeight * aspect);
    const scaledWidth = fittedWidth * zoom;
    const scaledHeight = scaledWidth / aspect;
    const maxX = Math.max(0, (scaledWidth - viewport.clientWidth) / 2);
    const maxY = Math.max(0, (scaledHeight - viewport.clientHeight) / 2);
    x = Math.max(-maxX, Math.min(maxX, x));
    y = Math.max(-maxY, Math.min(maxY, y));
    plane.style.width = `${fittedWidth}px`;
    plane.style.aspectRatio = aspect;
    plane.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${zoom})`;
    viewport.classList.toggle("zoomed", zoom > 1);
    $("zoom-out").disabled = zoom <= 1;
    $("zoom-in").disabled = zoom >= 6;

    const widthKm = data?.map?.width_km ?? 134.46;
    const kmPerPixel = widthKm / scaledWidth;
    const distance = [20, 10, 5, 2, 1, .5].find((km) => km / kmPerPixel <= 90) ?? .5;
    $("scale-label").textContent = distance < 1 ? `${distance * 1000} m` : `${distance} km`;
    $("scale-bar").style.width = `${distance / kmPerPixel}px`;
  }

  function changeZoom(next) {
    next = Math.max(1, Math.min(6, next));
    x *= next / zoom;
    y *= next / zoom;
    zoom = next;
    draw();
  }

  $("zoom-in").addEventListener("click", () => changeZoom(zoom * 1.5));
  $("zoom-out").addEventListener("click", () => changeZoom(zoom / 1.5));
  $("reset").addEventListener("click", () => { zoom = 1; x = 0; y = 0; draw(); });
  viewport.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    changeZoom(event.deltaY < 0 ? zoom * 1.2 : zoom / 1.2);
  }, { passive: false });
  viewport.addEventListener("keydown", (event) => {
    const movements = { ArrowLeft: [55, 0], ArrowRight: [-55, 0], ArrowUp: [0, 55], ArrowDown: [0, -55] };
    if (!movements[event.key] || zoom === 1) return;
    event.preventDefault();
    x += movements[event.key][0];
    y += movements[event.key][1];
    draw();
  });
  viewport.addEventListener("pointerdown", (event) => {
    if (zoom === 1 || !event.isPrimary || event.button !== 0 || event.target.closest("button")) return;
    drag = { id: event.pointerId, left: event.clientX - x, top: event.clientY - y };
    viewport.setPointerCapture(event.pointerId);
    viewport.classList.add("dragging");
  });
  viewport.addEventListener("pointermove", (event) => {
    if (drag?.id !== event.pointerId) return;
    x = event.clientX - drag.left;
    y = event.clientY - drag.top;
    draw();
  });
  viewport.addEventListener("lostpointercapture", () => { drag = null; viewport.classList.remove("dragging"); });
  new ResizeObserver(draw).observe(viewport);
  draw();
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
      <span class="farm-main"><strong>${plot.number} · ${plot.id}</strong><small>${plot.community} · ${plot.district}</small></span>
      <span class="farm-risk"><strong>${format(plot.overlap)}% overlap</strong><small>Investigate first</small></span>`;
    list.append(button);
  });
  const more = document.createElement("button");
  more.type = "button";
  more.className = "list-more";
  more.innerHTML = showAllFarms
    ? `<span>Showing all ${farmRecords.length} shortlisted plots</span><strong>Show top five</strong>`
    : `<span>Showing the five highest-ranked plots</span><strong>Show all ${farmRecords.length}</strong>`;
  more.addEventListener("click", () => { showAllFarms = !showAllFarms; renderFarms(); });
  list.append(more);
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
        community: row.community.replaceAll("`", "'"), district: row.district.replaceAll("`", "'"),
        overlap: Number(row.overlap_pct_of_modeled_plot), band: `${row.overlap_groundwater_bands_mg_l} mg/L`,
        ecw: Number(mock.well_ecw_ds_m), ece: Number(mock.soil_ece_ds_m),
      };
    });
    renderFarms();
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
    $("plot-dialog-title").textContent = `${plot.number} · ${plot.id}`;
    $("plot-dialog-location").textContent = `${plot.community} · ${plot.district}`;
    $("dialog-overlap").textContent = `${format(plot.overlap)}% of modeled plot`;
    $("dialog-band").textContent = plot.band;
    $("dialog-ecw").textContent = `${format(plot.ecw)} dS/m`;
    $("dialog-ece").textContent = `${format(plot.ece)} dS/m`;
    dialog.showModal();
  });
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

    $("well-ec-output").textContent = `${wellValue.toFixed(2)} dS/m`;
    $("target-ec-output").textContent = `${targetValue.toFixed(2)} dS/m`;
    $("awg-ec-output").textContent = `${awgValue.toFixed(2)} dS/m`;
    $("daily-demand-output").textContent = `${formatInteger(demandValue)} L/day`;
    $("freshwater-share").textContent = `${(share * 100).toFixed(2)}%`;
    $("freshwater-volume").textContent = formatInteger(freshwaterVolume);
    $("groundwater-volume").textContent = formatInteger(groundwaterVolume);
    $("freshwater-bar").style.width = `${share * 100}%`;
    $("groundwater-bar").style.width = `${groundwaterShare * 100}%`;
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

  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Close" : "Menu";
  });
  nav.addEventListener("click", (event) => {
    if (!event.target.closest("a")) return;
    nav.classList.remove("open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = "Menu";
  });

  const links = [...nav.querySelectorAll("a")];
  const sections = links.map((link) => document.querySelector(link.hash)).filter(Boolean);
  const spy = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      links.forEach((link) => link.classList.toggle("active", link.hash === `#${entry.target.id}`));
    });
  }, { rootMargin: "-30% 0px -60%", threshold: 0 });
  sections.forEach((section) => spy.observe(section));
}

function setupReveal() {
  const nodes = [...document.querySelectorAll(".reveal")];
  if (reducedMotion.matches || typeof IntersectionObserver === "undefined") return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.remove("is-waiting");
      observer.unobserve(entry.target);
    });
  }, { threshold: .12, rootMargin: "0px 0px -5%" });

  nodes.forEach((node, index) => {
    node.style.transitionDelay = `${Math.min(index % 3, 2) * 70}ms`;
    const bounds = node.getBoundingClientRect();
    if (bounds.top < innerHeight * .96 && bounds.bottom > 0) return;
    node.classList.add("is-waiting");
    observer.observe(node);
  });
}

function setupHeroMotion() {
  if (reducedMotion.matches) return;
  const hero = $("home");
  hero.addEventListener("pointermove", (event) => {
    const rect = hero.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width - .5) * -18;
    const y = ((event.clientY - rect.top) / rect.height - .5) * -12;
    hero.style.setProperty("--hero-x", `${x}px`);
    hero.style.setProperty("--hero-y", `${y}px`);
  });
  hero.addEventListener("pointerleave", () => {
    hero.style.setProperty("--hero-x", "0px");
    hero.style.setProperty("--hero-y", "0px");
  });
}

setProjectFacts();
renderFarms();
loadAllFarms();
setupPlotDialog();
setupBlendLab();
setupNavigation();
setupReveal();
setupHeroMotion();
setLayer("coverage");
setupMap();
document.querySelectorAll("[data-layer]").forEach((button) => button.addEventListener("click", () => setLayer(button.dataset.layer)));
