import { calculateWaterPlan, DEFAULT_SCENARIO, MAX_UNITS } from "./water-allocation.mjs";

const $ = selector => document.querySelector(selector);
const chapters = [...document.querySelectorAll("main section")];
const tabs = [...document.querySelectorAll("nav button")];
const motion = matchMedia("(prefers-reduced-motion: reduce)");
const interval = 12000;
const duration = interval * chapters.length;
let active = -1;
let elapsed = 0;
let playing = false;
let lastFrame, raf;
<<<<<<< HEAD
const asked = new URLSearchParams(location.search).get("lang");
const saved = (() => { try { return localStorage.getItem("sabkha-lang"); } catch { return null; } })();
let arabic = asked ? asked === "ar" : saved === "ar"; // same choice as the main site's language switch
=======
let arabic = document.documentElement.lang === "ar";
>>>>>>> 3f1c1b1 (merged value-per-cubic-metre branch)
const choose = (en, ar) => arabic ? ar : en;
const labels = [...document.querySelectorAll("[data-ar]")].map(element => [element, element.textContent]);
const refresh = new Map();
const format = new Intl.NumberFormat("en-US").format;

function translate() {
  document.documentElement.lang = choose("en", "ar");
  document.documentElement.dir = choose("ltr", "rtl");
  document.title = choose("A minute in Liwa", "دقيقة في ليوا") + " · SabkhaGuard";
  for (const [element, en] of labels) element.textContent = choose(en, element.dataset.ar);
  $("#language").lang = choose("ar", "en");
  $("#language").textContent = choose("العربية", "English");
  $("nav").setAttribute("aria-label", choose("Tour chapters", "فصول الجولة"));
  $("#season")?.setAttribute("aria-label", choose("Satellite year", "سنة الصورة"));
  $("#previous").setAttribute("aria-label", choose("Previous chapter", "الفصل السابق"));
  $("#next").setAttribute("aria-label", choose("Next chapter", "الفصل التالي"));
  $("#exit").setAttribute("aria-label", choose("Exit tour", "العودة للجزيرة"));
  $(".tag img").alt = choose("Scan or open the prototype festival farm pass", "امسح الرمز أو افتح نموذج بطاقة الزائر");
  for (const update of refresh.values()) update();
  paint();
  playbackLabel();
}

function dial(count) {
  $("#plot-count").textContent = count;
  const ticks = Array.from({ length: count }, (_, i) =>
    '<g transform="rotate(' + (360 * i / count) + ')"><circle cy="-123" r="3.2" fill="#c8fa9e"/><path d="M0-134v8" stroke="#ffffff80"/></g>');
  $("#dial-marks").innerHTML = '<circle r="138" fill="none" stroke="#ffffff55"/><circle r="107" fill="none" stroke="#ffffff70" stroke-dasharray="1 4"/>' + ticks.join("");
}

// Each column represents one 60 m square. The vertical axis encodes NDVI,
// not terrain elevation. Draw back to front so adjacent faces occlude correctly.
function terrain(record) {
  const plot = record.plots["341792"];
  const slider = $("#season");
  const colours = ["#b69264","#d4b175","#d5ce74","#b6cd57","#8ac754","#6cba5d","#4abb72","#28a973","#179668"];
  const grid = $("#grid");
  const side = record.side;
  const block = "m0 0 15 7.5 -15 7.5 -15 -7.5Z";
  const indices = Array.from({ length: side ** 2 }, (_, i) => i);
  const x = i => i % side;
  const y = i => Math.floor(i / side);
  const order = i => x(i) + y(i);
  indices.sort((a, b) => order(a) - order(b));
  grid.innerHTML = indices.map(i => {
    return `<g transform="translate(${(x(i)-y(i))*16} ${order(i)*8})">
      <path/><path fill="#09291b" fill-opacity=".38"/>
      <g><path d="${block}" stroke="#e1fbd9" stroke-opacity=".15"/></g>
    </g>`;
  }).join("");
  const blocks = [...grid.children];
  // Pin each sampled cell from above so taller neighbours cannot hide it.
  const pins = document.createElementNS(grid.namespaceURI, "g");
  grid.append(pins);
  const columnHeight = value => value == null ? 0 : 3 + Math.max(0, value) * .1;
  slider.max = record.years.length - 1;
  function render() {
    const season = plot.seasons[slider.value];
    const year = record.years[slider.value];
    $("#year").textContent = year;
    $("#satellite .more").href = "./?season=" + year + "#study-" + plot.id;
    slider.setAttribute("aria-valuetext", String(year));
    $("#ndvi").textContent = season.ndvi == null ? "–" : season.ndvi.toFixed(3);
    blocks.forEach((column, index) => {
      const value = season.tile[indices[index]];
      const height = columnHeight(value);
      column.setAttribute("fill", value == null ? "#87948e" : colours[Math.min(8, Math.max(0, Math.round(value / 100)))]);
      column.children[0].setAttribute("d", `M-15 7.5v-${height}l15 7.5 15-7.5v${height}l-15 7.5Z`);
      column.children[1].setAttribute("d", `M0 15v-${height}l15-7.5v${height}Z`);
      column.children[2].setAttribute("transform", "translate(0 -" + height + ")");
    });
    const top = Math.max(...plot.cells.map(i => columnHeight(season.tile[i]))) + 26;
    pins.innerHTML = plot.cells.map(i => {
      const length = top - columnHeight(season.tile[i]);
      return `<g transform="translate(${(x(i)-y(i))*16} ${order(i)*8+7.5-top})">
        <path d="M0 0v${length}" stroke="#ffffffc9" stroke-width="1.2"/>
        <circle r="5.4" fill="white" stroke="#112617" stroke-width="1.4"/>
      </g>`;
    }).join("");
  }
  slider.addEventListener("input", () => {
    stop();
    // Resume from the selected season instead of jumping back to the start.
    elapsed = interval * (active + (+slider.value + .5) / (record.years.length * 1.18));
    render();
    paint();
  });
  render();
  return progress => {
    if (motion.matches) return;
    const index = Math.min(+slider.max, Math.floor(progress * record.years.length * 1.18));
    if (+slider.value !== index) {
      slider.value = index;
      render();
    }
  };
}

function audit({truth, predictions}) {
  const choices = document.querySelectorAll("[data-prediction]");
  let selected = "10";
  function update() {
    const predicted = predictions[selected];
    const high = predicted.filter((_, i) => truth[i] === 1);
    const hits = high.filter(Boolean).length;
    const matches = predicted.filter((value, i) => value === truth[i]).length;
    $(".cases").innerHTML = high.map(hit => `<i class="${hit ? "found" : ""}"><svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="${hit ? "M6 20l10 10 18-20" : "M9 9l22 22M31 9 9 31"}"/></svg></i>`).join("");
    $(".score").textContent = choose(
      `${hits} of ${high.length} found · ${matches}/${truth.length} labels matched`,
      `رصد ${hits} من ${high.length} · طابق ${matches} من ${truth.length} تصنيفاً`
    );
    for (const button of choices) button.setAttribute("aria-pressed", String(selected === button.dataset.prediction));
  }
  for (const button of choices) button.addEventListener("click", () => {
    stop();
    selected = button.dataset.prediction;
    update();
  });
  refresh.set("evidence", update);
  update();
}

function irrigation(data) {
  const slider = $("#machines");
  slider.max = MAX_UNITS;
  slider.value = DEFAULT_SCENARIO.units;
  const grove = $(".grove");
  // One palm per plot, always in screening order. Only the allocation determines colour.
  const farms = [...data.farms].sort((a,b) => a.screeningRank - b.screeningRank);
  grove.innerHTML = farms.map(() => '<svg viewBox="0 0 44 44" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 37Q24 26 22 14Q12 8 3 20Q12 4 22 14Q14 1 6 8M22 14Q34 3 41 18Q32 10 22 14Q29 1 36 7M22 14Q13 13 9 26Q15 19 22 14Q30 14 36 26Q30 20 22 14Q18 7 23 2Q26 8 22 14M10 39Q22 35 34 39"/></svg>').join("");
  function update() {
    const units = Number(slider.value);
    const { rows, summary } = calculateWaterPlan(data, { ...DEFAULT_SCENARIO, units });
    $("#water .more").href = "./?machines=" + units + "#allocation";
    const supplied = new Set(rows.filter(row => row.status === "Target reached").map(row => row.id));
    $("#served").textContent = summary.targetsMet + "/" + summary.farms;
    $("#units").textContent = units;
    $("#litres").textContent = format(summary.available) + choose(" L/day", " لتر يومياً");
    slider.setAttribute("aria-valuetext", choose(
      `${units} machines, ${summary.targetsMet} of ${summary.farms} plots reach target`,
      `${units} جهازاً، ${summary.targetsMet} من ${summary.farms} قطعة وصلت إلى الهدف`
    ));
    farms.forEach((farm, i) => grove.children[i].classList.toggle("served", supplied.has(farm.id)));
  }
  slider.addEventListener("input", () => { stop(); update(); });
  refresh.set("water", update);
  update();
}

let sweep;
async function load(id, name, init) {
  try {
    const response = await fetch("data/" + name + ".json");
    if (!response.ok) throw Error(response.status);
    init(await response.json());
  } catch (error) {
    console.warn("Could not load " + name, error);
    const target = $("#" + id + " .visual");
    target.classList.add("visual-error");
    const update = () => { target.textContent = choose("Data unavailable. Reload or open the full tool.", "تعذر تحميل البيانات. أعد تحميل الصفحة أو افتح الأداة."); };
    refresh.set(id, update);
    update();
  }
}

function playbackLabel() {
  const replay = elapsed === duration;
  const label = playing ? choose("Pause", "إيقاف مؤقت") : replay ? choose("Replay", "إعادة الجولة") : choose("Play", "تشغيل");
  $("#play").setAttribute("aria-label", label);
  $("#play").title = label;
  $("#play path").setAttribute("d", playing ? "M5 3h4v14H5zM12 3h4v14h-4z" :
    replay ? "M10 3a7 7 0 1 1-7 7h2a5 5 0 1 0 5-5v3L4 4l6-4Z" : "M5 2 18 10 5 18Z");
  document.body.style.setProperty("--playback", playing ? "running" : "paused");
}

function paint() {
  const index = Math.min(chapters.length - 1, Math.floor(elapsed / interval));
  const progress = elapsed / interval - index;
  if (active !== index) {
    active = index;
    chapters.forEach((chapter, i) => {
      chapter.hidden = i !== index;
      tabs[i].style.setProperty("--amount", i < index ? 1 : 0);
      if (index === i) tabs[i].setAttribute("aria-current", "step");
      else tabs[i].removeAttribute("aria-current");
    });
    document.body.dataset.scene = chapters[index].id;
    $("#previous").disabled = index === 0;
    $("#next").disabled = index === chapters.length - 1;
    if (scrollY) scrollTo(0, 0);
  }
  tabs[index].style.setProperty("--amount", progress.toFixed(4));
  const title = tabs[index].textContent;
  if ($("#active-chapter").textContent !== title) $("#active-chapter").textContent = title;
  const time = (elapsed === duration ? "1:00" : "0:" + String(Math.floor(elapsed / 1000)).padStart(2, "0")) + " / 1:00";
  if ($("#time").textContent !== time) $("#time").textContent = time;
  if (chapters[index].id === "satellite") sweep?.(progress);
}
function tick(now) {
  elapsed = Math.min(duration, elapsed + Math.max(0, now - lastFrame));
  lastFrame = now;
  paint();
  if (elapsed === duration) stop();
  else raf = requestAnimationFrame(tick);
}
function stop() {
  playing = false;
  cancelAnimationFrame(raf);
  playbackLabel();
}
function play() {
  if (playing) return;
  if (elapsed === duration) seek(0);
  playing = true;
  lastFrame = performance.now();
  playbackLabel();
  raf = requestAnimationFrame(tick);
}
function seek(index) {
  if (index < 0 || index >= chapters.length) return;
  elapsed = index * interval;
  lastFrame = performance.now();
  paint();
  playbackLabel();
}
function toggle() { if (playing) stop(); else play(); }

tabs.forEach((tab, i) => tab.addEventListener("click", () => seek(i)));
$("#play").addEventListener("click", toggle);
$("#next").addEventListener("click", () => seek(active + 1));
$("#previous").addEventListener("click", () => seek(active - 1));
$("#language").addEventListener("click", () => {
<<<<<<< HEAD
  arabic = !arabic;
  const url = new URL(location.href);
  if (arabic) url.searchParams.set("lang", "ar");
  else url.searchParams.set("lang", "en");
  try { localStorage.setItem("sabkha-lang", arabic ? "ar" : "en"); } catch { /* the choice lasts for this page only */ }
  history.replaceState(null, "", url);
=======
  window.sabkhaLanguage.set(choose("ar", "en"), true);
});
window.addEventListener("sabkha:language", () => {
  arabic = document.documentElement.lang === "ar";
>>>>>>> 3f1c1b1 (merged value-per-cubic-metre branch)
  translate();
});
document.addEventListener("keydown", event => {
  if (event.metaKey || event.altKey || event.ctrlKey || event.defaultPrevented) return;
  if (event.key === "Escape") return $("#exit").click();
  if (event.target.matches("input")) return;
  if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
    event.preventDefault();
    seek(active + ((event.key === "ArrowRight") !== arabic ? 1 : -1));
  } else if (event.code === "Space" && !event.target.closest("button,a")) {
    event.preventDefault();
    toggle();
  }
});
$("main").addEventListener("pointerdown", event => {
  if (event.target.closest("input,button")) stop();
});
$("main").addEventListener("focusin", stop);
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
motion.addEventListener("change", () => { if (motion.matches) stop(); });

dial(Number($("#plot-count").textContent));
translate();
load("satellite", "plot-seasons", data => {
  dial(Object.keys(data.plots).length);
  sweep = terrain(data);
});
load("evidence", "model-review", audit);
load("water", "allocation-farms", irrigation);
if (!motion.matches && !document.hidden) play();
