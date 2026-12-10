export const GROQ_MODEL = "qwen/qwen3.8-27b";

export async function askGroq(key, body, signal) {
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: GROQ_MODEL, reasoning_effort: "none", ...body }),
    signal,
  });
  if (!response.ok) {
    const error = new Error(`Groq request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  const message = (await response.json()).choices?.[0]?.message;
  if (!message) throw new Error("Qwen returned no message.");
  return message;
}
