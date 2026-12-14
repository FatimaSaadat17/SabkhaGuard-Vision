import { getSiteWeather, setSiteWeather, SITE_WEATHER_CHANGE } from "./site-weather.js?v=20261211-site-weather";

const plans = {
  dry: {
    hero: ["Keep Liwa farms growing through dry spells", "Find which farms to test first, then pick the cheapest fix that works, starting with a better irrigation schedule. Use moisture readings and working drippers to stretch water without letting salt build up around the roots."],
    heading: "Use less well water while keeping roots healthy",
    summary: "Trial a moisture-guided drip schedule in one zone and keep a similar zone on its usual schedule for comparison.",
    stages: [
      ["Before the dry spell", "Check the well, soil salt and dripper flow", ["Ask which well feeds the zone. Test its water salinity and sample soil at the same marked depths in both zones.", "Walk the drip lines with the grower. Meter flow, clear clogged emitters and fix leaks before changing irrigation."]],
      ["During the dry spell", "Irrigate where and when roots need water", ["Pair shallow and deeper moisture readings with crop stage and recent weather. Set the drip schedule with a local agronomist.", "Use suitable mulch to limit evaporation. Keep the water needed for crops and any salt flushing the soil and drainage can safely support.", "Use tested stored roof water or measured Ma Hawa output for priority zones when the well blend needs fresh water."]],
      ["After the trial", "Compare the two zones", ["Compare metered well litres per hectare, time in the agreed moisture range, root-zone salt and visible crop stress.", "Cut back only on verified losses. Review the schedule if crops show stress or soil salt rises."]],
    ],
    measures: ["Daily well and freshwater litres by zone", "Root-zone moisture and lab soil salinity", "Crop stress, marketable yield and pumping energy"],
    cards: {
      environment: ["Keep water in the root zone", "Repair leaks, limit evaporation and check how far irrigation seeps. Where soil salt is building up, agree on a salt-flushing plan before reducing irrigation."],
      mahawa: ["Use Ma Hawa where every litre counts", "Test actual dry-air output first. Use the limited supply in nursery or vulnerable zones where a tested blend can meet the crop target."],
      community: ["Help growers protect their harvest", "Farmers can compare water bills and crop condition. Local technicians could earn paid work checking meters, drippers and soil sensors."],
      technical: ["Verify water savings and crop health", "Compare a trial zone with a similar zone on the usual schedule. Check whether well use fell while crops and root-zone salt stayed within agreed limits."],
    },
    demo: ["Try the dry-spell water plan", "#allocation"],
  },
  humid: {
    hero: ["Turn humid hours into useful water for Liwa farms", "Test how much water a Ma Hawa machine actually makes on the farm. Store the usable supply for crops that need a better blend, and track how much well pumping it replaces."],
    heading: "Run Ma Hawa when it delivers the most useful water",
    summary: "Compare operating windows at the same farm. Base the decision on usable litres delivered, energy per litre and crop needs.",
    stages: [
      ["Before humid conditions", "Set up a measured trial", ["Choose a receiving tank and a priority crop zone. Test the well and Ma Hawa water, then agree on the target blend.", "Verify flow and power meters and check tank capacity. Use the manufacturer’s ratings to size an example."]],
      ["During the spell", "Record actual litres and energy", ["Log temperature, relative humidity, run time, litres, electricity and downtime in the same intervals.", "Run when measured output and energy make sense, the tank has room, and a priority plot can use the water. Keep storage covered.", "Share tested water by crop need and salinity risk. Stop when storage is full or the delivered blend falls outside its agreed limits."]],
      ["After the spell", "Check what actually reached the field", ["Compare the same irrigation volume with and without Ma Hawa. Meter well pumping and distinguish water produced from water delivered to crops.", "Review energy per usable litre, costs, tank losses and whether the mix reached its target before adding units."]],
    ],
    measures: ["Temperature, humidity and actual litres per hour", "Electricity per usable litre delivered", "Metered well water replaced at equal irrigation demand"],
    cards: {
      environment: ["Check whether air-made water displaces pumping", "Track how much tested water reaches the crops and compare well use at the same irrigation demand. Include the energy needed to produce each usable litre."],
      mahawa: ["Find the best hours to run a GEN-L", "Compare the published reference and maximum in the 3D demo. Use a farm trial to decide which hours produce usable water at a worthwhile energy cost."],
      community: ["Build local skills for water and energy monitoring", "Growers choose priority crops. Local technicians can run the machine, test its water and log when humid air yields enough to be useful."],
      technical: ["Check the machine against what reaches crops", "Compare the output meter, tank readings and irrigation meter over the same period. Pair energy readings with temperature and humidity and report downtime."],
    },
    demo: ["Compare Ma Hawa supply in 3D", "#allocation"],
  },
  rain: {
    hero: ["Protect Liwa farms when heavy rain arrives", "Store roof rain for later, keep it separate from field runoff, and give waterlogged roots time to recover. Compare how covered soil and a field-edge buffer can protect topsoil and downstream water."],
    heading: "Catch roof rain and keep soil on the farm",
    summary: "Prepare storage and safe drainage before the storm. Afterward, check moisture by zone and inspect where runoff actually went.",
    stages: [
      ["Before rain", "Prepare the roof, soil and field outlet", ["Clear gutters and screens. Check the first-flush diverter, covered tank, available storage and a safe overflow route.", "Mark low spots and trace drainage to its outlet with the grower. Protect bare soil and site a vegetated buffer where runoff can spread safely.", "Plan fertilizer and pesticide timing around the forecast, product labels and crop needs."]],
      ["During rain", "Use separate routes for roof and field water", ["Divert the first dirty roof flow, then store the cleaner roof runoff in the covered tank. Keep field runoff out of that tank.", "Hold irrigation on waterlogged zones. Observe from a safe location and keep staff away from moving or standing stormwater.", "Use protected drainage and ground cover to limit soil loss. Inspect outlets for bypass or overflow when it is safe."]],
      ["After rain", "Check roots, stored water and the outlet", ["Resume irrigation zone by zone after checking root-zone moisture and drainage. Recheck soil salt before changing the blend.", "Inspect and photograph rills, sediment, blocked drains and pooling. Record how long water stood and sample runoff at safe, agreed locations.", "Test stored roof water for its intended use. Meter how much is applied later before counting any reduction in well pumping."]],
    ],
    measures: ["Roof litres captured, overflow and litres later used", "Pooling duration, erosion photos and outlet turbidity", "Runoff flow, suspended sediment and nitrogen and phosphorus"],
    cards: {
      environment: ["Keep topsoil and excess nutrients out of waterways", "Ground cover can limit erosion. A vegetated buffer can slow runoff. Where water reaches a shared outlet, less nutrient input can reduce the risk of algal growth and low oxygen."],
      mahawa: ["Use tested roof water when it can cover demand", "After a storm, use suitable stored roof water first where it fits the crop plan. Bring in Ma Hawa for the remaining freshwater shortfall when measured output and energy justify running it."],
      community: ["Protect farm crews and downstream water users", "Growers can prepare irrigation holds and check drains with local technicians. Document where runoff goes before assessing benefits to neighbouring farms, habitats and communities."],
      technical: ["Measure what actually leaves the field", "Track weather, outlet flow and water samples. Compare suspended sediment and nitrogen and phosphorus loads for comparable storms where the outlet can be safely monitored."],
    },
    demo: ["Watch the same storm on two fields", "#runoff-demo"],
  },
};

const $ = (id) => document.getElementById(id);

function fillList(element, lines) {
  element.replaceChildren(...lines.map((line) => Object.assign(document.createElement("li"), { textContent: line })));
}

function render(mode) {
  const plan = plans[mode];
  [$('hero-title').textContent, $('farm-hero-intro').textContent] = plan.hero;
  $('farm-plan-title').textContent = plan.heading;
  $('farm-plan-summary').textContent = plan.summary;
  const panels = [...$('farm-plan-stages').children];
  plan.stages.forEach(([time, action, steps], index) => {
    panels[index].querySelector("p").textContent = time;
    panels[index].querySelector("h3").textContent = action;
    fillList(panels[index].querySelector("ul"), steps);
  });
  fillList($('farm-plan-measures'), plan.measures);
  for (const [card, [title, copy]] of Object.entries(plan.cards)) {
    $(`farm-${card}-title`).textContent = title;
    $(`farm-${card}-intro`).textContent = copy;
  }
  const link = $('farm-plan-demo');
  [link.textContent, link.hash] = plan.demo;
  $('runoff-demo').hidden = mode !== "rain";
}

const openRunoffFromLink = () => {
  if (location.hash !== "#runoff-demo") return;
  setSiteWeather("rain");
  $("runoff-demo").querySelector("details").open = true;
  requestAnimationFrame(() => $("runoff-demo").scrollIntoView({ behavior: "instant" }));
};
openRunoffFromLink();
render(getSiteWeather());
window.addEventListener(SITE_WEATHER_CHANGE, (event) => render(event.detail));
window.addEventListener("hashchange", openRunoffFromLink);
