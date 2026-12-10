import data from "../dashboard/data/allocation-farms.json" with { type: "json" };
import { calculateWaterPlan, planNotes, validateScenario } from "../dashboard/water-allocation.mjs";
import { validateWeather, weatherFacts, weatherPlan } from "../dashboard/weather-model.mjs";
import { askGroq, GROQ_MODEL } from "../server/groq.mjs";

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
  return {
    ...(weather ? { weatherExample: weatherFacts(weather) } : {}),
    dataStatus: plan.dataStatus,
    screening: "Saved U-Net high-risk predictions intersected with the historical EAD groundwater map. Field verification is pending.",
    scenario: plan.scenario,
    summary: plan.summary,
    priorityExamples: plan.rows.slice(0, 3).map(({ overlapPct, given, required, status }) =>
      ({ overlapPct, given, required, status })),
  };
}

async function runAgent(key, scenario, getPlan, getWeather) {
  const signal = AbortSignal.timeout(12000);
  const messages = [
    { role: "system", content: "You coordinate a mock Liwa farm-water planning demo. Call the allocation tool for the selected scenario. The tool alone calculates quantities. After the tool returns, reply in valid JSON with a bullets array of exactly three brief strings. Cover who to check first, how the available water affects target attainment, and which field measurements to collect. Use the returned scenario and results. Leave out all numbers and plot IDs because the dashboard shows the exact figures. Treat the plan as an example and use plain English. If a weatherExample is returned, tie the advice to it: after rain, mention the waterlogged example area and a drainage check before irrigating, a soil-moisture check, checking stored rainwater quality before use, and rechecking soil salinity afterwards. Explain a Ma Hawa machine on standby when stored rain covers the need, and keep irrigation held and well water displaced as separate ideas. Weather values are illustrations, not measurements." },
    { role: "user", content: `Run the mock allocation and recommend next checks for this demo scenario: ${JSON.stringify(scenario)}` },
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
  return bullets.map((bullet) => bullet.trim());
}

export function GET() {
  return json({ status: "ok", dataStatus: "mock", model: GROQ_MODEL, agentConfigured: Boolean(process.env.GROQ_API_KEY?.trim()) });
}

export async function POST(request) {
  let scenario, weather, plotId;
  try {
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
      return json({ error: "Send a JSON scenario." }, 415);
    }
    if (Number(request.headers.get("content-length")) > 1024) return json({ error: "Scenario is too large." }, 413);
    const text = await request.text();
    if (text.length > 1024) return json({ error: "Scenario is too large." }, 413);
    const input = JSON.parse(text);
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
  if (key) {
    try {
      const recommendations = await runAgent(key, scenario, getPlan, getWeather);
      return json({ plan: getPlan(), recommendations, agent: "qwen", ...(weather ? { weather: weatherFacts(getWeather()) } : {}) });
    } catch {
      // Preserve the calculated plan when the provider is busy or a reply cannot be used.
    }
  }
  const calculated = getPlan();
  return json({ plan: calculated, recommendations: planNotes(calculated), agent: key ? "unavailable" : "not-configured", ...(weather ? { weather: weatherFacts(getWeather()) } : {}) });
}
