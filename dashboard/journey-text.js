// Text-only version of the allocation walkthrough, for browsers without WebGL.
import { createAllocationUI } from "./allocation-ui.js?v=20261211-farm-actions";

const $ = (id) => document.getElementById(id);
const journey = $("journey");
let stage = 0;
let weatherMode;
let ui;
const stepList = () => ui.state().story.steps;

function render() {
  const { story, plotId, weather } = ui.state();
  if (weatherMode !== weather.mode) {
    weatherMode = weather.mode;
    stage = 0;
  }
  stage = Math.min(stage, story.steps.length - 1);
  const step = story.steps[stage];
  $("journey-step").textContent = `Step ${stage + 1} of ${story.steps.length} · Plot ${plotId}`;
  $("journey-title").textContent = step.title;
  $("journey-points").replaceChildren(...step.points.map((text) => Object.assign(document.createElement("li"), { textContent: text })));
  $("journey-data").replaceChildren(...step.data.map(([name, value]) => {
    const wrap = document.createElement("div");
    wrap.append(Object.assign(document.createElement("dt"), { textContent: name }), Object.assign(document.createElement("dd"), { textContent: value }));
    return wrap;
  }));
  $("journey-stages").replaceChildren(...story.steps.map((item, i) => {
    const button = Object.assign(document.createElement("button"), { type: "button", textContent: `${i + 1} ${item.short}` });
    button.setAttribute("aria-current", String(i === stage));
    button.addEventListener("click", () => { stage = i; render(); });
    return button;
  }));
  $("journey-fallback").textContent = `The 3D view needs WebGL, which is not available here. ${story.summaryText}`;
}

function setMode(mode) {
  if (mode === "alloc" && !ui) return;
  journey.dataset.mode = mode;
  document.querySelectorAll("[data-journey-mode]").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.journeyMode === mode)));
  ui?.setActive(mode === "alloc");
  $("journey-stages").hidden = mode !== "alloc";
  if (mode === "alloc") render();
}
document.querySelectorAll("[data-journey-mode]").forEach((button) => button.addEventListener("click", () => setMode(button.dataset.journeyMode)));
document.querySelectorAll('a[href="#allocation"]').forEach((link) => link.addEventListener("click", () => setMode("alloc")));
$("journey-next").addEventListener("click", () => { stage = (stage + 1) % stepList().length; render(); });
$("journey-back").addEventListener("click", () => { stage = Math.max(0, stage - 1); render(); });
$("journey-play").hidden = true;

createAllocationUI({ onChange: () => { if (journey.dataset.mode === "alloc") render(); } }).then((created) => {
  ui = created;
  document.querySelectorAll("[data-journey-mode='alloc']").forEach((button) => { button.disabled = false; });
  if (location.hash === "#allocation") setMode("alloc");
  window.addEventListener("hashchange", () => { if (location.hash === "#allocation") setMode("alloc"); });
});
