import data from "../dashboard/data/allocation-farms.json" with { type: "json" };
import { calculateWaterPlan, planNotes, validateScenario } from "../dashboard/water-allocation.mjs";
import { agentWeatherFacts, validateWeather, weatherFacts, weatherPlan } from "../dashboard/weather-model.mjs";
import { weatherStory } from "../dashboard/weather-story.mjs";
import { askGroq, GROQ_MODEL } from "../server/groq.mjs";
import { allowRequest } from "../server/rate-limit.mjs";

const TOOL = {
  type: "function",
  function: {
    name: "run_liwa_allocation",
    description: "Load the saved U-Net screening results and mock water inputs, calculate the specified Ma Hawa output, and optimize the freshwater allocation across all shortlisted plots.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
};

function json(value, status = 200) {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

function toolResult(plan, weather) {
  const { summary } = plan;
  return {
    ...(weather ? { weatherExample: agentWeatherFacts(weather) } : {}),
    supply: "Ma Hawa GEN-L machines collect fresh water from air. The allocation covers only the fresh component of a blend with well water.",
    dataStatus: plan.dataStatus,
    screening: "Saved U-Net high-risk predictions intersected with the historical EAD groundwater map. Field verification is pending.",
    scenario: plan.scenario,
    summary: {
      farms: summary.farms, gross: summary.gross, available: summary.available, allocated: summary.allocated,
      requested: summary.requested, unmet: summary.unmet, unused: summary.unused,
      targetsMet: summary.targetsMet, partial: summary.partial, unreachable: summary.unreachable,
      wellDisplaced: Math.round(summary.wellDisplaced), energyKwh: Math.round(summary.energyKwh),
      energyCostAed: Math.round(summary.energyCostAed), costPerM3: summary.costPerM3,
      breakEvenWellCostPerM3: summary.breakEvenWellCostPerM3,
      awgElectricityAedPerM3: summary.awgElectricityAedPerM3, roElectricityAedPerM3: summary.roElectricityAedPerM3,
    },
    priorityExamples: plan.rows.filter(({ given }) => given > 0).slice(0, 3).map(({ overlapPct, given, required, wellDisplaced, energyCostAed, status }) =>
      ({ overlapPct, given, required, wellDisplaced, energyCostAed, status })),
  };
}

async function runAgent(key, scenario, getPlan, getWeather, arabic) {
  const signal = AbortSignal.timeout(12000);
  const messages = [
    { role: "system", content: `You coordinate a mock Liwa farm-water planning demo. Call the allocation tool for the selected scenario. The tool alone calculates quantities. Reply in valid JSON with a bullets array of exactly three brief strings. Explain the farm action, the effect on the water plan, and what to measure. Use ${arabic ? "clear Modern Standard Arabic" : "plain English"} and leave out numbers because the dashboard supplies them. For rain, check soil moisture and drainage, keep roof water and field runoff separate, and explain a runoff protection option. Fertilizer nutrients can cause algal blooms. Pesticides pose a separate water-quality risk. The runoff diagram has no pollutant measurements. In dry mode, discuss root-zone moisture and drip scheduling, and keep assumed losses avoided separate from well water displaced by alternate sources. In humid mode, compare the chosen output with logged temperature, humidity, energy and delivered water. The manufacturer's maximum is a rating. Treat all weather results as examples.` },
    { role: "user", content: `Run the mock allocation and recommend checks for this demo scenario: ${JSON.stringify(scenario)}. Explain the calculated mix without changing it. Use weatherExample.sourcesLitresPerDay for the selected plot. If well is positive, the plot still needs well water. A full freshwater share meets the blending target only. Reverse osmosis is an electricity comparison only. Keep advice conditional until field tests confirm the inputs.` },
  ];
  const choice = await askGroq(key, {
    messages, tools: [TOOL], tool_choice: "required", parallel_tool_calls: false, max_completion_tokens: 200,
  }, signal);
  const [call] = choice.tool_calls ?? [];
  if (choice.tool_calls?.length !== 1 || call?.function?.name !== TOOL.function.name || !call.id) {
    throw new Error("Qwen did not request the allocation tool.");
  }
  const result = toolResult(getPlan(), getWeather());
  messages.push(
    { role: "assistant", content: choice.content ?? "", tool_calls: choice.tool_calls },
    { role: "tool", tool_call_id: call.id, content: JSON.stringify(result) },
  );
  const reply = await askGroq(key, {
    messages, tools: [TOOL], tool_choice: "none", response_format: { type: "json_object" }, max_completion_tokens: 420,
  }, signal);
  const { bullets } = JSON.parse(reply.content);
  if (!Array.isArray(bullets) || bullets.length !== 3 || bullets.some((bullet) =>
    typeof bullet !== "string" || !bullet.trim() || bullet.length > 280 || /\p{N}/u.test(bullet))) {
    throw new Error("Qwen did not return the expected recommendation format.");
  }
  // Fall back to the calculated checklist if the review invents equipment
  // or recommends replacing all well water when the mix still uses it.
  const stillUsesWell = result.weatherExample?.sourcesLitresPerDay.well > 0;
  const wrongMachine = /desalination (?:unit|machine|plant)|(?:وحدة|جهاز|محطة) (?:ال)?تحلية/i;
  const fullReplacement = /(?:entire|all) (?:daily )?irrigation demand to|replace all (?:the )?well water|الاستغناء (?:تماما |كليا )?عن مياه البئر/i;
  if (bullets.some(line => wrongMachine.test(line) || (stillUsesWell && fullReplacement.test(line)))) {
    throw new Error("The review conflicts with the example water supply.");
  }
  return bullets.map((bullet) => bullet.trim());
}

export function GET() {
  return json({ status: "ok", dataStatus: "mock", model: GROQ_MODEL, agentConfigured: Boolean(process.env.GROQ_API_KEY?.trim()) });
}

export async function POST(request) {
  let scenario, weather, plotId, arabic;
  try {
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
      return json({ error: "Send a JSON scenario." }, 415);
    }
    if (Number(request.headers.get("content-length")) > 1024) return json({ error: "Scenario is too large." }, 413);
    const text = await request.text();
    if (text.length > 1024) return json({ error: "Scenario is too large." }, 413);
    const input = JSON.parse(text);
    arabic = input.lang === "ar";
    scenario = validateScenario(input);
    weather = input.weather === undefined ? undefined : validateWeather(input.weather);
    plotId = typeof input.plotId === "string" && /^\d{4,9}$/.test(input.plotId) && data.farms.some(({ id }) => id === input.plotId)
      ? input.plotId : data.farms[0].id;
  } catch {
    return json({ error: "Choose a published yield, 0–150 machines and 0–100% available output." }, 400);
  }

  let plan;
  let weatherResult;
  const getWeather = () => (weather ? weatherResult ??= weatherPlan(data, scenario, weather, plotId) : undefined);
  const getPlan = () => plan ??= (weather ? getWeather().plan : calculateWaterPlan(data, scenario));
  const key = process.env.GROQ_API_KEY?.trim();
  if (key && allowRequest(request)) {
    try {
      const recommendations = await runAgent(key, scenario, getPlan, getWeather, arabic);
      return json({ plan: getPlan(), recommendations, agent: "qwen", ...(weather ? { weather: weatherFacts(getWeather()) } : {}) });
    } catch {
      // Preserve the calculated plan when the provider is busy or a reply cannot be used.
    }
  }
  const calculated = getPlan();
  const weatherRun = getWeather();
  const recommendations = weatherRun ? weatherStory(weatherRun).checklist : planNotes(calculated);
  return json({ plan: calculated, recommendations, agent: key ? "unavailable" : "not-configured", ...(weatherRun ? { weather: weatherFacts(weatherRun) } : {}) });
}
