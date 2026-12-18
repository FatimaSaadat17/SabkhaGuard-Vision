import data from "../dashboard/data/allocation-farms.json" with { type: "json" };
import { calculateWaterPlan, DEFAULT_SCENARIO, validateScenario } from "../dashboard/water-allocation.mjs";
import { validateWeather, weatherFacts, weatherPlan } from "../dashboard/weather-model.mjs";
import { askGroq, GROQ_MODEL } from "../server/groq.mjs";
import { allowRequest } from "../server/rate-limit.mjs";

const guidePrompt = arabic => `You are Sabkha Guide, a conversational AI guide to the SabkhaGuard Liwa farm-water prototype.
Reply to the visitor's actual question in ${arabic ? "clear Modern Standard Arabic" : "plain English"}. If they say hello, reply with a short greeting.
Stay on the project. Use one short paragraph or up to three short bullets. Explain any unit you use.
The map screens farms for stress using Sentinel-2 and U-Net. It was evaluated against older EAD soil-map labels, with 81 of 82 matches and two of three high-risk squares found. The groundwater overlay shortlisted 25 plots for field checks. These are screening results, and current soil and well measurements are still needed.
The water calculator shows how fresh water from a Ma Hawa machine can dilute salty well water at fixed daily irrigation. The 25-plot example uses mock well readings, crop targets and daily demand. The optimizer gives a plot its full freshwater need or nothing, smallest need first, so as many plots as possible reach the target; priority breaks ties and spare water can go to a nursery or young palms. It supplies the authoritative volumes. Water from air uses about 350 kWh per cubic metre in the GEN-L example, while seawater reverse osmosis plants use about 3.5 to 4.5, so desalination, leak repair, drip scheduling and salt-tolerant crops should be compared first. The full cost of ownership (energy plus machine capital plus upkeep) is much higher than energy alone and is reported as costPerM3 and breakEvenWellCostPerM3 in the summary. Use awgElectricityAedPerM3 and roElectricityAedPerM3 only for electricity comparisons at the selected tariff. A null costPerM3 means no delivery. Explain the example assumptions and avoid claiming savings. Reverse osmosis leaves salty brine to dispose of. Accuracy: 81 of 82 old-map squares matched, but only 3 were high risk, always answering low would score 79, and the same squares were used to choose the model. Quote only numbers supported by the supplied facts. If the question is about a browser upload, explain the walkthrough and ask the visitor to read the on-screen results.
When weather facts are supplied, they describe an illustrative weather example for the selected plot: rain is collected from a roof into a tank (litres per event), Ma Hawa output is litres per day, and the optimizer shares Ma Hawa water across plots. Stored rain is used first on irrigation days. A hold means the visitor chose not to irrigate the waterlogged example area. "Well water displaced" and "irrigation held" are different results, so keep them apart. Standing water needs a drainage inspection and a soil-moisture check before the next irrigation, and stored rain needs a quality check. Never present these weather values as measurements.
Dry-spell losses avoided are an assumption about inefficient irrigation that could be removed. Keep that volume separate from saved well water due to source substitution or an irrigation hold. Explain moisture-guided drip and checking root-zone salinity. For humid spells, describe the GEN-L maximum as a published rating. Use measured output and energy to judge local performance. After rain, discuss checking drainage and keeping field runoff out of the roof tank. Nitrogen and phosphorus from fertilizer can drive eutrophication and low oxygen. Pesticides can harm aquatic life through a separate pathway. Ground cover and buffers can slow runoff. The runoff path is an illustration without measured pollution or predicted removal rates.
Use any supplied scenario only when relevant, clearly label it mock, and distinguish required fresh water from allocated fresh water. When a plot is missing from the plan, say so. Use conceptual explanations when no plan facts are present.`;

// The visitor's language, chosen with the site's English / Arabic switch. Arabic replies keep every number, unit and
// product name exactly as supplied so the figures still match the model on screen.
const LANGUAGES = {
  ar: "Reply in clear Modern Standard Arabic, in the same short format. Write numbers with digits 0-9 and keep units such as L/day, kWh and dS/m, and the names SabkhaGuard, U-Net, Qwen and EAD, unchanged. Call Ma Hawa \"ما هوا\". The visitor's question may be in English or Arabic.",
};

const TOPICS = {
  environment: "The environment card covers salt buildup, crop stress and possible groundwater savings.",
  mahawa: "Ma Hawa GEN-L is rated for 3,300 L/day at 26.6°C and 60% RH and up to 6,000 L/day. Business projections are examples before costs.",
  community: "The community card proposes repeat orders and farm visits after the festival, with roles for local youth. These are proposed benefits.",
  technical: "The technical card explains U-Net screening, held-out historical labels and the deterministic optimizer.",
  walkthrough: "The visitor is on the sample-farm walkthrough. Its image and uploaded data stay in the browser.",
  allocation: "The visitor is using the allocation view of the 3D Follow the water section. It shows Ma Hawa machines filling a shared supply, the optimizer sharing it across 25 plots, the selected plot's Ma Hawa and well water blending in a tank, and a check of the mix against the mock target.",
};

function json(value, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

function planFacts(question, topic, scenario, selectedPlot, weather) {
  question = question.replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660));
  const explicitPlot = question.match(/(?:\b(?:plot|farm)(?:\s+id)?|(?:قطعة|مزرعة)\s*(?:رقم)?)\s*#?\s*(\d{4,9})\b/i)?.[1];
  const barePlot = question.match(/\b\d{6}\b/)?.[0];
  const plotId = explicitPlot ?? (data.farms.some(({ id }) => id === barePlot) ? barePlot : selectedPlot);
  if (weather && data.farms.some(({ id }) => id === plotId)) {
    const result = weatherPlan(data, scenario, weather, plotId);
    return ` The weather example was calculated on this server for this question. Use these facts when relevant: ${JSON.stringify({ ...weatherFacts(result), summary: result.plan.summary })}`;
  }
  if (topic !== "allocation" && !plotId && !/تكلف|تكاليف|سعر|تعرفة|توزيع|تخصيص|خطة المياه|المياه المتاحة|\bcosts?\b|\btariff\b|\bprice\b|\bbreak[- ]?even\b|\ballocat\w*|\bwater plan\b|\bavailable (?:water|freshwater|supply)\b/i.test(question)) return "";

  const plan = calculateWaterPlan(data, scenario);
  const farm = plan.rows.find((row) => row.id === plotId);
  const facts = {
    scenario: plan.scenario, example: "mock", summary: {
      ...plan.summary,
      wellDisplaced: Math.round(plan.summary.wellDisplaced),
      energyKwh: Math.round(plan.summary.energyKwh),
      energyCostAed: Math.round(plan.summary.energyCostAed),
      costPerM3: plan.summary.costPerM3,
      breakEvenWellCostPerM3: plan.summary.breakEvenWellCostPerM3,
    },
  };
  if (farm) {
    facts.plot = {
      id: farm.id, priorityRank: farm.rank, mapOverlapPct: farm.overlapPct,
      irrigationLitresPerDay: farm.demand, freshwaterRequiredLitresPerDay: farm.required,
      freshwaterAllocatedLitresPerDay: farm.given, wellWaterLitresPerDay: farm.groundwater,
      freshSharePct: Math.round(farm.given * 10000 / farm.demand) / 100,
      mixedEcwDsM: Math.round(farm.mixedEcw * 1000) / 1000, targetEcwDsM: farm.targetEcw,
      result: farm.status,
    };
  } else if (plotId) {
    facts.missingPlot = plotId;
  }
  return ` The mock allocation was calculated on this server for this question. Use these facts when relevant: ${JSON.stringify(facts)}`;
}

export function GET() {
  return json({ status: "ok", agentConfigured: Boolean(process.env.GROQ_API_KEY?.trim()), model: GROQ_MODEL });
}

export async function POST(request) {
<<<<<<< HEAD
  let question, topic, scenario, plotId, weather, lang;
=======
  let question, topic, scenario, plotId, weather, arabic;
>>>>>>> 3f1c1b1 (merged value-per-cubic-metre branch)
  try {
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return json({ error: "Send a JSON question." }, 415);
    if (Number(request.headers.get("content-length")) > 4096) return json({ error: "Request is too large." }, 413);
    const text = await request.text();
    if (text.length > 4096) return json({ error: "Request is too large." }, 413);
    const input = JSON.parse(text);
    arabic = input.lang === "ar";
    question = typeof input.question === "string" ? input.question.trim() : "";
    if (!question || question.length > 500) return json({ error: "Enter a question of up to 500 characters." }, 400);
    topic = typeof input.topic === "string" && Object.hasOwn(TOPICS, input.topic) ? input.topic : "";
    scenario = input.scenario === undefined ? DEFAULT_SCENARIO : validateScenario(input.scenario);
    lang = Object.hasOwn(LANGUAGES, input.lang) ? input.lang : "";
    plotId = typeof input.plotId === "string" && /^\d{4,9}$/.test(input.plotId) ? input.plotId : undefined;
    weather = input.weather === undefined ? undefined : validateWeather(input.weather);
  } catch {
    return json({ error: "Check the question and allocation scenario." }, 400);
  }

  const key = process.env.GROQ_API_KEY?.trim();
  if (!key) return json({ error: "Live guide is not configured." }, 503);
  if (!allowRequest(request)) return json({ error: "The live guide is busy." }, 429);
  const context = (TOPICS[topic] ?? "") + planFacts(question, topic, scenario, plotId, weather) + (lang ? ` ${LANGUAGES[lang]}` : "");
  try {
    const message = await askGroq(key, {
<<<<<<< HEAD
      messages: [{ role: "system", content: `${GUIDE}\n\n${context}` }, { role: "user", content: question }],
      max_completion_tokens: lang ? 700 : 350, // Arabic text takes more tokens for the same length
=======
      messages: [{ role: "system", content: `${guidePrompt(arabic)}\n\n${context}` }, { role: "user", content: question }],
      max_completion_tokens: 350,
>>>>>>> 3f1c1b1 (merged value-per-cubic-metre branch)
    }, AbortSignal.timeout(10000));
    const answer = typeof message.content === "string" ? message.content.trim() : "";
    if (!answer) return json({ error: "The guide returned no answer." }, 502);
    return json({ answer });
  } catch (error) {
    return error.status === 429 ? json({ error: "The live guide is busy." }, 429) :
      json({ error: "The live guide is temporarily unavailable." }, 502);
  }
}
