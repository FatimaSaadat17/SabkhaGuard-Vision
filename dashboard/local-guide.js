"use strict";

// Answers typed questions on the device, so the guide still works when Qwen is offline.
(() => {
  const AWG_L_PER_UNIT = 6000; // Ma Hawa GEN-L datasheet, litres per day
  const AWG_WH_PER_L = 350;
  const n = (x) => Math.round(x).toLocaleString("en-US");

  function mix(b) {
    if (!b || !(b.demand > 0) || !(b.well > b.awg)) return null;
    const share = Math.max(0, Math.min(1, (b.well - b.target) / (b.well - b.awg)));
    const fresh = b.demand * share;
    return { share, fresh, well: b.demand - fresh, kwh: fresh * AWG_WH_PER_L / 1000, units: Math.ceil(fresh / AWG_L_PER_UNIT), b };
  }

  const TOPICS = [
    { keys: ["this plot", "هذه القطعة", "هذه المزرعة", "القطعة المختارة", "خليط القطعة", "selected plot", "that plot", "the plot", "reach its", "reach the target", "reach target", "this blend", "the blend for plot", "plot's"],
      say: (f) => f.allocation
        ? [f.allocation.summaryLine, "The water readings, targets and demand are mock values, and the optimizer calculated these volumes."]
        : ["Open “Share water across 25 plots” in the 3D section, choose a plot, and I can explain whether its blend reaches the salt target."] },
    { keys: ["runoff", "جريان", "مبيد", "أسمدة", "سماد", "تخثث", "طحالب", "تنوع حيوي", "تعرية", "pesticide", "fertiliz", "eutroph", "algal bloom", "buffer", "biodiversity"],
      say: () => ["Fertilizer can add nitrogen and phosphorus to water. Those nutrients can feed algal blooms that lower oxygen and harm aquatic life.",
        "Pesticides can also wash into nearby water and harm aquatic species. Ground cover and vegetated buffers can slow runoff. Keep roof collection separate from field drainage."] },
    { keys: ["rain", "مطر", "أمطار", "امطار", "عاصفة", "تصريف", "صرف", "تجمع المياه", "غمر", "جفاف", "في الجفاف", "هدر مياه الري", "طقس", "رطوبة", "رطب", "جاف", "فيضان", "storm", "drain", "pooling", "pool ", "waterlog", "standing water", "hold irrigation", "overflow", "humid", "dry spell", "weather", "stored rain", "standby", "stand by", "droplet"],
      say: (f) => {
        const w = f.allocation?.weather;
        if (!w) return ["Open “Share water across 25 plots” in the 3D section and use the weather switch. It shows a dry spell, a warm humid day and a day after heavy rain for the same plot.", "The weather is an illustrative example, not a measurement."];
        const s = w.sourcesLitresPerDay;
        const lines = [f.allocation.weatherSummary];
        if (w.weather === "rain") {
          lines.push(w.rain.used
            ? `Of the ${n(w.rain.potentialL)} L that can reach storage, ${n(w.rain.storedL)} L fits in the tank. Check stored water quality before using it for irrigation.`
            : `Roof collection could supply up to ${n(w.rain.potentialL)} L in this example. Stored rain is switched off.`);
          lines.push("Check soil moisture and where water drains before irrigating again. Keep field runoff away from the roof tank and slow it at the field edge with ground cover or a vegetated buffer.");
          if (w.waterloggedAreaIrrigationHeld) lines.push(`The irrigation hold leaves ${n(w.irrigationHeldL)} L/day unapplied. Stored rain and Ma Hawa displace ${n(w.wellWaterDisplacedL)} L/day of well water for the irrigation that still runs.`);
        } else if (w.weather === "humid") {
          lines.push("Compare the published maximum and reference condition with the same fleet. Measure actual production and energy at the farm alongside temperature and humidity.");
        } else {
          lines.push(`Sources for this plot: Ma Hawa ${n(s.maHawa)}, stored rain ${n(s.storedRain)}, well ${n(s.well)} L/day.`);
          lines.push(`The dry-spell scenario avoids an assumed ${n(w.avoidableIrrigationLitresPerDay ?? 0)} L/day of irrigation losses. Check root-zone moisture and salt before changing a drip schedule.`);
        }
        lines.push("Weather values and water inputs are examples. Real rainfall, tank levels and soil readings need to be measured.");
        return lines;
      } },
    { keys: ["why salt", "تملح", "تتملح", "ملح", "ملوحة التربة", "مالحة", "تبخر", "جذور", "سبخة", "مشكلة", "ملوحة", "salt build", "salty soil", "sabkha", "problem", "evaporat", "roots", "what is the point", "why does"],
      say: () => ["Well water carries some salt. In desert heat the water evaporates and the salt stays in the soil.", "Roots then find it harder to take up water, so crops grow less."] },
    { keys: ["ndvi", "اخضرار", "الخضرة", "أخضر", "الغطاء النباتي", "green"],
      say: () => ["NDVI compares near-infrared and red light. Healthy leaves reflect a lot of near-infrared, so greener plants score higher.", "Low NDVI means weak or missing plants. Salt is only one possible cause."] },
    { keys: ["si1", "سطوع", "مؤشر الملوحة", "brightness", "bright", "salinity index"],
      say: () => ["SI1 is the square root of blue times red reflectance. Salt crust makes ground brighter, so a higher SI1 is a clue.", "Bare sand is bright too, so SI1 alone cannot prove salt."] },
    { keys: ["ndmi", "رطوبة النبات", "تحت الحمراء", "moisture", "swir", "nir", "infrared"],
      say: () => ["NDMI compares near-infrared with shortwave infrared. Wetter plants and soil score higher.", "These are light bands our eyes cannot see, which is why an ordinary photo will not work."] },
    { keys: ["u-net", "نموذج", "تدريب", "يتعلم", "الذكاء", "شبكة عصبية", "تنبؤ", "توقع", "unet", "model", "neural", "learn", "train", "predict", "ai "],
      say: () => ["A U-Net is an image model. It looks at each pixel together with its neighbours and marks it low or high risk.", "It learned from Environment Agency historical soil maps laid over ten years of Sentinel-2 images.", "It outputs a screening map, not a salinity measurement."] },
    { keys: ["accura", "دقة", "الدقة", "دقيق", "صحيح", "دقته", "موثوق", "استدعاء", "تثق", "نثق", "trust", "98", "f1", "recall", "reliab", "valid", "correct", "good is"],
      say: () => ["On areas held back from training it matched the old soil map in 81 of 82 squares, with a balanced score (macro F1) of 0.897.", "Only 3 of those squares were high risk and it found 2. Guessing 'low' everywhere would score about 96%, and the same squares were used to choose the model, so treat the headline number with care.", "It was checked against an old map, not new soil samples."] },
    { keys: ["random forest", "غابة", "غابات", "مقارنة", "عشوائية", "baseline", "compare", "better than"],
      say: () => ["We also tried a Random Forest on the same data. On unseen areas it scored 0.491 macro F1 against 0.897 for the U-Net, and it missed all three high-risk squares."] },
    { keys: ["ds/m", "موصلية", "توصيل", "وحدة", "ملوحة المياه", "الناقلية", "dsm", "unit", "ec ", "conductiv", "salinity of water", "how salty"],
      say: () => ["dS/m measures how well water conducts electricity, which rises with salt. Fresh water is near 0.", "Higher means saltier. The samples use 3 dS/m as a prototype crop target."] },
    { keys: ["mix", "خلط", "نمزج", "مزج", "نخلط", "خليط", "المعادلة", "تخفيف", "كمية المياه", "نسبة الخلط", "blend", "formula", "ratio", "dilut", "target", "recipe", "how much fresh", "how much water"],
      say: (f) => {
        const m = mix(f.blend);
        const lines = ["Clean share = (well − target) ÷ (well − clean). Demand stays fixed, so the clean water replaces well water."];
        if (m) lines.push(`With a well at ${m.b.well} dS/m, a target of ${m.b.target} and clean water at ${m.b.awg}, that is ${Math.round(m.share * 100)}%: ${n(m.fresh)} L from Ma Hawa and ${n(m.well)} L from the well each day.`);
        return lines;
      } },
    { keys: ["save", "جوفية", "الجوفية", "استبدال", "توفير", "ضخ", "بئر", "replace", "groundwater", "pump"],
      say: (f) => {
        const m = mix(f.blend);
        const lines = ["Each litre of Ma Hawa water replaces a litre the farm would have pumped, because total irrigation stays the same."];
        if (m) lines.push(`In the current example that is ${n(m.fresh)} L a day less well water.`);
        lines.push("It is a scenario from mock values, not a measured saving.");
        return lines;
      } },
    { keys: ["energy", "طاقة", "كهرباء", "تشغيل", "تحلية", "تناضح", "أرخص", "تكلف", "تكاليف", "تعرفة", "سعر التعادل", "متر مكعب", "electric", "kwh", "power", "cost to run", "running cost", "reverse osmosis", "desalin", "cheaper", "cost", "cost per", "break-even", "break even", "breakeven", "worth"],
      say: (f) => {
        const m = mix(f.blend);
        const lines = ["The datasheet lists 350 Wh per litre at 26.6°C and 60% relative humidity. Actual energy use depends on conditions."];
        const a = f.allocation;
        if (a?.costPerM3 != null) {
          const [low, high] = a.roElectricityAedPerM3;
          lines.push(`This plot uses ${n(a.energyKwh)} kWh/day for water from air. Across all plots the estimated cost is AED ${a.costPerM3.toFixed(2)}/m³ including electricity, equipment and upkeep.`);
          lines.push(`Electricity alone at this tariff costs AED ${a.awgElectricityAedPerM3.toFixed(2)}/m³ for water from air and AED ${low.toFixed(2)}–${high.toFixed(2)}/m³ for seawater reverse osmosis.`);
        } else if (a?.costPerM3 === null) {
          lines.push("No Ma Hawa water was allocated. Cost per cubic metre is undefined.");
        } else {
          if (m) lines.push(`At that rate, ${n(m.fresh)} L a day needs about ${n(m.kwh)} kWh a day.`);
          lines.push("Seawater reverse osmosis plants use about 3.5 to 4.5 kWh per 1,000 L, against 350 kWh from air. Compare leak repair, drip timing, desalination and tolerant crops first, and keep Ma Hawa water for small jobs such as nurseries.");
        }
        return lines;
      } },
    { keys: ["machine", "الهواء", "ما هوا", "ماهواء", "ماهوَا", "مولد", "جهاز", "آلة", "أجهزة", "إنتاج", "ma hawa", "awg", "gen-l", "generator", "output", "6000", "6,000", "air to water", "from air"],
      say: (f) => {
        const m = mix(f.blend);
        const lines = ["Ma Hawa builds atmospheric water generators that condense water out of the air. The largest unit is rated up to 6,000 L a day.", "Real output in dry Liwa air may be lower and has not been measured here."];
        if (m) lines.push(`The current example needs about ${Math.ceil(m.fresh / 3300)} machine${m.fresh > 3300 ? "s" : ""} at the rated 3,300 L a day, or ${m.units} at the best case.`);
        return lines;
      } },
    { keys: ["priority", "أولوية", "ترتيب", "توزيع", "توزع", "تخصيص", "حصة", "الأولوية", "نوزع", "محدود", "تتقاسم", "rank", "alloc", "fair", "order", "who gets", "limited", "share the", "slider", "supply"],
      say: (f) => (f.walkthrough ? ["The sample walkthrough fills whole farms, smallest need first, so more farms reach the target."] :
        ["The 25-plot plan gives a farm all the fresh water it needs or none, smallest need first, so more farms reach the target.", "Priority from mapped salt risk and freshwater need sets the visit order and breaks ties. The riskiest farm is not always served first."]).concat(f.extra || []) },
    { keys: ["mock", "حقيقي", "حقيقية", "افتراضي", "تجريبي", "محاكاة", "مفترض", "افتراض", "fake", "real", "real data", "real or", "limit", "caveat", "honest", "assum", "demand"],
      say: () => ["The satellite and soil-map parts use real data. Well salinity, the 3 dS/m target and the 12,500 L/day demand in the samples are mock values.", "No farm has had all three field checks yet (water source, well salinity, soil sample)."] },
    { keys: ["next", "ميداني", "فحص", "الزيارة", "عينة", "عينات", "اختبار التربة", "field", "verify", "visit", "sample soil", "soil sample", "test"],
      say: () => ["Next is a farm visit: confirm the water source, test the well, and send a soil sample to a lab.", "Those results would show how well the satellite screen holds up today."] },
    { keys: ["farmland", "الأراضي", "أراض", "قناع", "بكسل", "غطاء أرضي", "mask", "landcover", "land cover", "worldcover", "pixel"],
      say: () => ["Each pixel is a 60 m square. We keep only pixels the ESA WorldCover map calls cropland or tree cover, so dunes and buildings are ignored.", "That map is from 2021, so newer or removed fields can be wrong."] },
    { keys: ["upload", "تحميل", "ملف", "رفع", "بياناتي", "file", "geotiff", "tif", "csv", "format", "own data", "my own"],
      say: () => ["Upload a Sentinel-2 GeoTIFF with 6 bands (B2, B3, B4, B8, B11, B12) and an optional land-cover band, at 60 m in UTM zone 39N, plus a farm CSV.", "The CSV needs plot_id, longitude, latitude, well_ecw_ds_m and irrigation_l_per_day. The sample files show the layout."] },
    { keys: ["money", "تجاري", "سعر", "مبيعات", "دخل", "أرباح", "إيراد", "ربح", "بيع", "business", "price", "sales", "revenue", "profit", "sell"],
      say: () => ["The business sliders are an example: machine sales plus yearly upkeep fees, shown before costs.", "Prices, output and demand still need real measurements."] },
    { keys: ["festival", "مهرجان", "المجتمع", "الشباب", "تمور", "زوار", "الظفرة", "community", "youth", "dates", "customer"],
      say: () => ["The idea is that festival visitors scan a pack to meet the family behind it and reorder directly. Local youth could run farm tours, film stories and handle orders.", "It is a proposal, not a measured result."] },
    { keys: ["red", "أحمر", "خطر", "مخاطر", "خريطة", "أولوية الفحص", "high risk", "high-risk", "risk map", "flag"],
      say: () => ["Red marks pixels the model calls high risk: places worth a soil test.", "It is a screening result, not proof of salty soil."] },
    { keys: ["3d", "ثلاثي", "صمام", "ضغط", "أنبوب", "أنابيب", "رحلة", "journey", "valve", "pressure", "pipe", "ndvi ratio"],
      say: () => ["The 3D journey follows water from machine to roots. Greener zones get more litres, and brighter soil gets a less salty mix.", "Pressures, pipes and valve times are assumed for the demo."] },
  ];

  const SUGGESTIONS = "the salt problem, the satellite clues, the model and how far to trust it, the water mix, Ma Hawa machines and energy, sharing water, and what is still mock";

  function answer(question, facts = {}) {
    const q = ` ${String(question || "").toLowerCase().replace(/[\u0640\u064b-\u065f]/g, "")} `;
    if (/^\s*(?:hi|hello|hey|مرحبا|أهلا|اهلا|هلا|السلام عليكم)[!.,؟،\s]*$/.test(q)) {
      return { matched: true, lines: ["Hi! Ask me about the Liwa maps, the water mix or the allocation demo."] };
    }
    let best = null;
    let score = 0;
    TOPICS.forEach((topic) => {
      const s = topic.keys.reduce((sum, key) => sum + (q.includes(key) ? (key.length > 4 || key === "دقة" ? 2 : 1) : 0), 0);
      if (s > score || (s === score && s > 0 && topic.keys.includes("دقة") && q.includes("دقة"))) { best = topic; score = s; }
    });
    if (!best) return { matched: false, lines: [`I can answer questions about ${SUGGESTIONS}. Try one of those.`] };
    return { matched: true, lines: best.say(facts) };
  }

  const api = Object.freeze({ answer, mix });
  if (typeof module !== "undefined") module.exports = api;
  else window.sabkhaLocalGuide = api;
})();
