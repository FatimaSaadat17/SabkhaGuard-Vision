// Words, labels and checklists for the three weather scenarios. Every number is read from the
// weatherPlan() result (and through it the optimizer), so the panel, the 3D labels, the table and
// the agents agree. The weather itself is an illustrative example, not a measurement.
import { allocationStory } from "./allocation-story.mjs";
import { outputPerMachine } from "./water-allocation.mjs";

export const MODE_NAMES = { dry: "Dry spell", humid: "Warm, humid day", rain: "After heavy rain" };

// The step keys the 3D scene and the panel both follow.
export const STEP_KEYS = {
  dry: ["gen", "share", "mix", "check"],
  humid: ["gen", "share", "mix", "check"],
  rain: ["roof", "store", "share", "pool", "check"],
};

const n0 = (value) => Math.round(value).toLocaleString("en-US");
const n2 = (value) => (Math.round(value * 100) / 100).toFixed(2);
const litres = (value, unit = "L") => `${n0(value)} ${unit}`;

export function weatherStory(result) {
  const { weather, row, plan, sources, ledger, event, standby, preview, irrigationDay } = result;
  const scenario = plan.scenario;
  const base = allocationStory(plan, row.id);
  const perMachine = outputPerMachine(scenario);
  const mode = weather.mode;
  const dayText = preview ? `Day 1 · storm day. Showing the next irrigation (day ${irrigationDay}).` : `Day ${weather.day}`;
  const machineText = standby.state === "standby"
    ? (standby.reason === "rain" ? "On standby: stored rain covers this plot's freshwater need." : "On standby: this plot needs no fresh water.")
    : standby.state === "off"
      ? (standby.reason === "no-supply" ? "Off: no machines or no usable output in this example." : "Running, but none of its share reaches this plot.")
      : `Running: ${litres(sources.mahawa, "L/day")} reaches this plot.`;

  // ---- numbers shared by labels and text ----
  const tankBefore = ledger.startL;
  const stormStored = weather.useRain ? event.storedL : 0;
  const stormDay = result.history[0];
  const labels = {
    ...base.labels,
    fresh: ["Ma Hawa", `${n0(sources.mahawa)} L/day`],
    plot: [`Plot ${row.id}`, `${n0(row.given)}${row.rain > 0 ? ` + ${n0(row.rain)} rain` : ""} of ${n0(row.fullRequired)} L/day`],
    rainTank: ["2 · Rain tank", `${n0(ledger.endL)} L left`],
    roof: ["1 · Roof catch", `${n0(event.potentialL)} L`],
    intake: ["Moisture in", "air drawn into the machine"],
    rainIn: ["Rain to blend", `${n0(sources.rain)} L/day`],
    stored: ["Stored", `+${n0(stormStored)} L`],
    overflow: ["Overflow", `${n0(weather.useRain ? event.overflowL : 0)} L`],
    rainOut: ["Stored rain", `${n0(sources.rain)} L used`],
    pool: weather.hold ? ["4 · Irrigation held", `${weather.poolPct}% of plot`] : ["4 · Standing water", "needs a drainage check"],
    air: ["Air moisture", `${n0(plan.summary.available)} L/day`],
    check: [`${mode === "rain" ? 5 : 4} · Mix ${n2(row.mixedEcw)} dS/m`, `target ${n2(row.targetEcw)} · ${base.result.short}`],
    standby: standby.state === "standby",
  };

  const mixData = [
    ["From Ma Hawa", litres(sources.mahawa, "L/day")],
    ["From stored rain", litres(sources.rain, "L/day")],
    ["From the well", litres(sources.well, "L/day")],
    ["To the crops", litres(sources.total, "L/day")],
  ];
  const mixPoints = [
    `Ma Hawa ${litres(sources.mahawa, "L/day")} + stored rain ${litres(sources.rain, "L/day")} + well ${litres(sources.well, "L/day")} = ${litres(sources.total, "L/day")} for the crops.`,
    sources.rain > 0 ? "Stored rain is used first. Ma Hawa tops up what is still needed." : "No stored rain is used here, so Ma Hawa and the well supply the plot.",
    machineText,
  ];
  const checkData = [
    ["Mix salinity", `${n2(row.mixedEcw)} dS/m`],
    ["Crop target (mock)", `${n2(row.targetEcw)} dS/m`],
    [base.result.ok ? "Under target by" : "Over target by", `${n2(Math.abs(row.mixedEcw - row.targetEcw))} dS/m`],
    ["Well water displaced", litres(result.wellDisplacedL, "L/day")],
  ];
  const checkPoints = [
    `Estimated mix ${n2(row.mixedEcw)} dS/m against a mock target of ${n2(row.targetEcw)} dS/m. Higher means saltier.`,
    base.result.text,
    "Well displaced is measured against supplying the same irrigation entirely from the well.",
  ];
  const heldLine = result.heldIrrigationL > 0 ? `Irrigation held on the waterlogged area: ${litres(result.heldIrrigationL, "L/day")} not applied. This is a separate saving.` : null;
  if (heldLine) checkPoints.push(heldLine);

  const poolPoints = [
    `In this example ${weather.poolPct}% of plot ${row.id} is a low area where rain stands. It is an illustration, not a surveyed spot.`,
    "Roots struggle when soil stays saturated. Good drainage can also wash salts below the root zone, so the same storm affects parts of a farm differently.",
    "The pooled field water stays out of the clean-water tank. It is a drainage question, not a supply.",
  ];
  const poolData = [
    ["Low area (example)", `${weather.poolPct}% of plot`],
    ["Irrigation", weather.hold ? "Held on this area" : "Not held"],
    ["Held irrigation", litres(result.heldIrrigationL, "L/day")],
    ["Next step", "Drainage check"],
  ];

  function shareStep() {
    const step = { ...base.steps[1], short: "Share", title: mode === "rain" ? "3 · Share what is left" : "2 · Share the supply" };
    if (row.rain > 0.005) {
      step.points = [...step.points.slice(0, 2),
        `Plot ${row.id} ranks ${row.rank} of ${plan.summary.farms}. It needs ${n0(row.fullRequired)} L/day of fresh water. Stored rain covers ${n0(row.rain)}, so it asks Ma Hawa for ${n0(row.required)} and receives ${n0(row.given)}.`];
      step.data = [step.data[0], ["Fresh water needed", `${n0(row.fullRequired)} L/day`], ["Covered by stored rain", `${n0(row.rain)} L/day`], ["Asks Ma Hawa for", `${n0(row.required)} L/day`], ["Plot receives", `${n0(row.given)} L/day`], step.data[5]];
    }
    return step;
  }
  const steps = {
    gen: mode === "humid" ? {
      short: "Draw moisture", title: "1 · Draw moisture from the air",
      points: [
        "Small droplets drawn into the machine are moisture already in the warm, humid air. The larger flow leaving it is collected water.",
        `${n0(scenario.units)} machine${scenario.units === 1 ? "" : "s"} × ${n0(perMachine)} L/day${scenario.basis === "custom" ? " (your example output)" : ""}${scenario.netPercent < 100 ? ` × ${scenario.netPercent}% usable` : ""} = ${n0(plan.summary.available)} L/day into the tank.`,
        "Real output depends on temperature, humidity and operating conditions. The datasheet lists 3,300 L/day at 26.6°C and 60% humidity and a published maximum of 6,000 L/day. Liwa output still needs measuring.",
      ],
      data: [["Output assumption", scenario.basis === "custom" ? "Your example" : scenario.basis === "maximum" ? "Published maximum" : "Datasheet reference"],
        ["Per machine", `${n0(perMachine)} L/day`], ["Reaches the tank", litres(plan.summary.available, "L/day")], ["Well still needed", litres(plan.summary.requested > 0 ? Math.max(0, row.demand - sources.mahawa - sources.rain) : row.demand, "L/day")]],
    } : { ...base.steps[0], short: "Generate", title: "1 · Generate water" },
    roof: {
      short: "Roof", title: "1 · Catch the rain on the roof",
      points: [
        `${weather.rainMm} mm of rain on a ${n0(weather.roofM2)} m² roof is ${n0(weather.rainMm * weather.roofM2)} L, before losses.`,
        `At an assumed ${weather.capturePct}% capture, up to ${n0(event.potentialL)} L can reach the storage route.`,
        "Millimetres of rain on one square metre is one litre. These are example values, not a rainfall record.",
      ],
      data: [["Rain (example)", `${weather.rainMm} mm`], ["Roof area", `${n0(weather.roofM2)} m²`], ["Capture rate", `${weather.capturePct}%`], ["Can reach storage", litres(event.potentialL)]],
    },
    store: {
      short: "Store", title: "2 · Fill the rain tank",
      points: [
        weather.useRain
          ? `The tank has ${n0(weather.tankFreeL)} L free, so ${n0(event.storedL)} L is stored and ${n0(event.overflowL)} L overflows.`
          : `Stored rain is switched off in this example, so nothing is stored. The roof would have caught ${n0(event.potentialL)} L.`,
        weather.useRain ? "Stored rain is used first when irrigation restarts. Irrigation waits for a soil-moisture check on the storm day." : "Turn on “Use stored rain first” to see how the tank changes the next irrigation.",
        `Rain is litres per event; Ma Hawa is litres per day. Day ${weather.day}: tank started at ${n0(ledger.startL)} L, added ${n0(ledger.addedL)} L, used ${n0(ledger.withdrawnL)} L, ${n0(ledger.endL)} L left.`,
      ],
      data: [["Start of day", litres(ledger.startL)], ["Added", litres(ledger.addedL)], ["Withdrawn", litres(ledger.withdrawnL)], ["Left in tank", litres(ledger.endL)],
        ["Overflow", litres(weather.useRain ? event.overflowL : 0)], ["Check before use", "Water quality"]],
    },
    share: shareStep(),
    pool: { short: "Pooling", title: "4 · Check where water stands", points: poolPoints, data: poolData },
    mix: { short: "Mix", title: "3 · Mix the sources", points: mixPoints, data: mixData },
    check: { short: "Check", title: mode === "rain" ? "5 · Check the result" : "4 · Check the result", points: checkPoints, data: checkData },
  };

  const keys = STEP_KEYS[mode];
  const list = keys.map((key) => steps[key]);
  // Rain mode folds the blend into the result step, so show where the water came from there too.
  if (mode === "rain") list[list.length - 1] = { ...steps.check, points: [mixPoints[0], ...checkPoints], data: [...mixData.slice(0, 3), ...checkData.slice(0, 1), ...checkData.slice(1, 3)] };

  const areaText = weather.hold ? "irrigation held on the low area" : "one area needs a drainage check";
  const result_ = mode === "rain"
    ? (weather.day <= 1
      ? `${n0(stormStored)} L added to storage${weather.useRain && event.overflowL > 0 ? ` · ${n0(event.overflowL)} L overflow` : ""} · ${areaText} · next irrigation could replace ${n0(result.wellDisplacedL)} L/day of well water`
      : `${n0(stormDay.addedL)} L stored on the storm day · ${n0(ledger.endL)} L left in the tank · ${n0(ledger.withdrawnL)} L used today · ${areaText} · ${n0(result.wellDisplacedL)} L/day of well water replaced`)
    : mode === "humid"
      ? `${n0(plan.summary.available)} L/day reaches the tank · plot gets ${n0(sources.mahawa)} L/day · well still supplies ${n0(sources.well)} L/day`
      : `Ma Hawa replaces ${n0(sources.mahawa + sources.rain)} L/day of well water · mix ${n2(row.mixedEcw)} dS/m vs ${n2(row.targetEcw)} target · ${base.result.short}`;

  const headline = {
    dry: "Dry spell: the farm still needs irrigation",
    humid: "Warm, humid day: moisture in the air becomes water",
    rain: "After heavy rain: catch it, drain it, then irrigate less",
  }[mode];
  const intro = {
    dry: "Salty well water keeps supplying irrigation, and salt can build up over time. Fresh water from Ma Hawa (and any rainwater left in the tank) replaces some of it.",
    humid: "Humid air holds moisture a Ma Hawa machine can collect. The output you pick below is an assumption, and it stays the same when you change the weather.",
    rain: "Some rain can be saved from a roof. Rain can also pool in low parts of a plot, which is a drainage problem rather than a water supply.",
  }[mode];

  const checklist = {
    dry: ["Test the supplying well and record its salt level.", "Measure how much water a machine really makes in Liwa heat.", "Start with a small trial on the highest-priority plots.", "Take a soil sample before and after changing the blend."],
    humid: ["Record temperature and humidity next to each day's machine output.", "Compare measured output with the datasheet figures.", "Check tank storage and the machine's air intake and filters.", "Log how much less well water the pump uses."],
    rain: ["See where water is standing and flag that area for a drainage inspection.", "Check soil moisture before scheduling the next irrigation. Hold irrigation for the waterlogged area if it is still saturated.", "Check stored rainwater quality before treating it as suitable for irrigation.", "Recheck soil salinity after the event if you want to know how the rain affected the root zone."],
  }[mode];

  const who = {
    dry: "Liwa growers can see where a limited supply of fresh water could replace some salty well water, and which priority plots still fall short.",
    humid: "Irrigation technicians and nurseries could log machine output against weather on real days, to replace the datasheet assumption with Liwa data.",
    rain: "Growers and farm workers can decide where to inspect first, which small plantings might use stored roof water (nursery seedlings, young offshoots, greenhouse crops), and where a drainage check comes before the next irrigation.",
  }[mode];

  const provenance = [
    { label: "Historical screening", detail: "Map overlap and shortlist from the U-Net and the older EAD groundwater map." },
    { label: "Scenario calculator", detail: "Litres, mixes and tank balance in this simulation. Weather, roof, tank and low area are examples." },
    { label: "Future field check", detail: "Measured rainfall, tank levels, well salinity and soil readings. Not collected yet." },
  ];

  const pilot = [
    ["Litres collected", "Tank meter readings after each storm"],
    ["Well water avoided", "Well pump meter before and after"],
    ["Time water stays pooled", "Photos and a stick or sensor in the low area"],
    ["Soil readings", "Lab EC of samples before and after storms"],
  ];

  const summaryText = `${MODE_NAMES[mode]} · ${dayText} · plot ${row.id}. ${result_}. ${machineText}`;

  return { mode, row, keys, steps: list, labels, headline, intro, result: result_, checklist, who, provenance, pilot, dayText, machineText, summaryText, outcome: base.result, tankBefore };
}
