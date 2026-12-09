"use strict";

(() => {
  // Set this to the HTTPS URL of the SabkhaGuard agent gateway.
  const hostedBaseUrl = "https://transition-que-recall-drug.trycloudflare.com";
  const hostedProvider = "ollama"; // Use "qwen" for a hosted Qwen provider.
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
  let baseUrl = hostedBaseUrl.trim();
  if (local) {
    baseUrl = "http://127.0.0.1:8080";
    try {
      baseUrl = window.localStorage.getItem("sabkhaguardAgentApi")?.trim() || baseUrl;
    } catch {
      // Browsers can disable storage. The default local API still works.
    }
  }
  baseUrl = baseUrl.replace(/\/+$/, "");

  async function request(path, timeoutMs, options) {
    if (!baseUrl) throw new Error("The hosted agent is not configured.");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`${baseUrl}${path}`, { ...options, signal: controller.signal });
      if (!response.ok) {
        const error = new Error(`Agent request failed with HTTP ${response.status}.`);
        error.status = response.status;
        throw error;
      }
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  window.sabkhaAgent = Object.freeze({
    configured: Boolean(baseUrl),
    async health() {
      const data = await request("/health", 3200);
      return data.status === "ok";
    },
    async ask(question) {
      const data = await request("/agent/query", 75_000, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, provider: local ? "ollama" : hostedProvider })
      });
      // Some Ollama responses include a reasoning block before the final answer.
      const answer = typeof data.answer === "string"
        ? data.answer.split(/<\/think\s*>/i).at(-1).replace(/<think\b[^>]*>[\s\S]*$/i, "").trim()
        : "";
      if (!answer) {
        throw new Error("The agent returned an empty answer.");
      }
      return answer;
    }
  });
})();
