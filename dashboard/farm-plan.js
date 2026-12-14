import { getSiteWeather, setSiteWeather, SITE_WEATHER_CHANGE } from "./site-weather.js?v=20261211-site-weather";

const plans = {
  "dry": {
    "heading": "Use less well water while keeping roots healthy",
    "summary": "Trial better drip timing in one zone and compare it with a zone watered as usual.",
    "stages": [
      [
        "Before",
        "Check well, soil and drippers",
        [
          "Test the well water and soil.",
          "Fix leaks and blocked drippers."
        ]
      ],
      [
        "During",
        "Water when roots need it",
        [
          "Water by soil moisture readings.",
          "Add fresh water only where the well is too salty."
        ]
      ],
      [
        "After",
        "Compare the two zones",
        [
          "Compare well litres, soil salt and crop health.",
          "Expand only if the results hold up."
        ]
      ]
    ],
    "measures": [
      "Well and fresh water litres by zone",
      "Soil moisture and soil salt",
      "Crop stress and yield"
    ],
    "demo": [
      "See the water plan in 3D",
      "#allocation"
    ]
  },
  "humid": {
    "heading": "Run Ma Hawa when it makes the most water",
    "summary": "Measure what one machine really makes on the farm before adding more.",
    "stages": [
      [
        "Before",
        "Set up a measured trial",
        [
          "Pick a tank and a priority crop zone.",
          "Test the well and machine water."
        ]
      ],
      [
        "During",
        "Log litres and energy",
        [
          "Record humidity, run time, litres and power.",
          "Stop when the tank is full."
        ]
      ],
      [
        "After",
        "Check what reached the field",
        [
          "Compare well pumping with and without it.",
          "Check the energy cost per usable litre."
        ]
      ]
    ],
    "measures": [
      "Humidity and actual litres per hour",
      "Electricity per usable litre",
      "Well water replaced"
    ],
    "demo": [
      "Compare machine supply in 3D",
      "#allocation"
    ]
  },
  "rain": {
    "heading": "Catch roof rain and keep soil on the farm",
    "summary": "Rare, but worth preparing for: store clean roof water and stop field runoff.",
    "stages": [
      [
        "Before",
        "Prepare roof and drains",
        [
          "Clear gutters and check the tank.",
          "Mark low spots and where water drains."
        ]
      ],
      [
        "During",
        "Keep the water separate",
        [
          "Store roof water. Keep field runoff out.",
          "Pause watering on waterlogged ground."
        ]
      ],
      [
        "After",
        "Check roots and runoff",
        [
          "Restart watering zone by zone.",
          "Test stored water and note erosion."
        ]
      ]
    ],
    "measures": [
      "Roof litres caught and later used",
      "How long water stands, and erosion",
      "Sediment and nutrients in runoff"
    ],
    "demo": [
      "Watch one storm on two fields",
      "#runoff-demo"
    ]
  }
};

const $ = (id) => document.getElementById(id);

function fillList(element, lines) {
  element.replaceChildren(...lines.map((line) => Object.assign(document.createElement("li"), { textContent: line })));
}

function render(mode) {
  const plan = plans[mode];
  $('farm-plan-title').textContent = plan.heading;
  $('farm-plan-summary').textContent = plan.summary;
  const panels = [...$('farm-plan-stages').children];
  plan.stages.forEach(([time, action, steps], index) => {
    panels[index].querySelector("p").textContent = time;
    panels[index].querySelector("h3").textContent = action;
    fillList(panels[index].querySelector("ul"), steps);
  });
  fillList($('farm-plan-measures'), plan.measures);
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
