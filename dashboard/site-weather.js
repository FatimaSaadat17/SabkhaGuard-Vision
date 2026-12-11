import { DEFAULT_WEATHER, WEATHER_MODES } from "./weather-model.mjs?v=20261211-farm-actions";

export const SITE_WEATHER_CHANGE = "sabkha:weather-change";
const STORAGE_KEY = "sabkhaguard-weather";
const previews = {
  dry: ["Dry spell", "Save water with moisture-guided drip irrigation."],
  humid: ["Humid spell", "See how more water from the air could help priority crops."],
  rain: ["After heavy rain", "Collect roof rain and slow field runoff."],
};

const root = document.documentElement;
const slider = document.getElementById("site-weather");
const preview = document.getElementById("site-weather-preview");
const stops = [...document.querySelectorAll("[data-weather-stop]")];

function savedWeather() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (WEATHER_MODES.includes(saved)) return saved;
  } catch {
    // The slider still works when the browser blocks storage.
  }
}

let mode = savedWeather() ?? DEFAULT_WEATHER.mode;

function render() {
  root.dataset.siteWeather = mode;
  if (!slider) return;
  const index = WEATHER_MODES.indexOf(mode);
  slider.value = index;
  slider.setAttribute("aria-valuetext", previews[mode][0]);
  slider.style.setProperty("--weather-range", `${index * 50}%`);
  preview.textContent = previews[mode][1];
  stops.forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.weatherStop === mode)));
}

export function getSiteWeather() { return mode; }

export function setSiteWeather(next) {
  if (!WEATHER_MODES.includes(next) || next === mode) return;
  mode = next;
  render();
  try { localStorage.setItem(STORAGE_KEY, mode); } catch { /* Storage may be blocked. */ }
  window.dispatchEvent(new CustomEvent(SITE_WEATHER_CHANGE, { detail: mode }));
}

render();
slider?.addEventListener("input", () => setSiteWeather(WEATHER_MODES[slider.valueAsNumber]));
stops.forEach((button) => button.addEventListener("click", () => setSiteWeather(button.dataset.weatherStop)));
window.addEventListener("pageshow", () => setSiteWeather(savedWeather()));
