// The site assumes Liwa's usual dry weather; there is no weather switch. The 3D walkthrough still reads
// the mode from here, so the exports stay.
export const SITE_WEATHER_CHANGE = "sabkha:weather-change";
export function getSiteWeather() { return "dry"; }
export function setSiteWeather() {}
document.documentElement.dataset.siteWeather = "dry";
