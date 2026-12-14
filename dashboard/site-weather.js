// Weather scenario for the farm plan and the 3D walkthrough, picked with cards in the farm plan.
// It always starts on dry, Liwa's usual weather.
import { DEFAULT_WEATHER, WEATHER_MODES } from "./weather-model.mjs?v=20261211-farm-actions";

export const SITE_WEATHER_CHANGE = "sabkha:weather-change";
const root = document.documentElement;
const cards = [...document.querySelectorAll("[data-weather-stop]")];
let mode = DEFAULT_WEATHER.mode;

function render() {
  root.dataset.siteWeather = mode;
  cards.forEach((card) => card.setAttribute("aria-pressed", String(card.dataset.weatherStop === mode)));
}

export function getSiteWeather() { return mode; }

export function setSiteWeather(next) {
  if (!WEATHER_MODES.includes(next) || next === mode) return;
  mode = next;
  render();
  window.dispatchEvent(new CustomEvent(SITE_WEATHER_CHANGE, { detail: mode }));
}

render();
cards.forEach((card) => card.addEventListener("click", () => setSiteWeather(card.dataset.weatherStop)));
