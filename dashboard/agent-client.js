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
  // A quick tunnel gets a new address every restart. Open the site once with ?agent=https://new-address
  // to use it without redeploying, or ?agent=reset to go back to the default.
  try {
    const wanted = new URLSearchParams(window.location.search).get("agent");
    if (wanted === "reset") window.localStorage.removeItem("sabkhaguardAgentOverride");
    else if (wanted && /^(https:\/\/[\w.-]+(:\d+)?|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?)\/?$/.test(wanted)) {
      window.localStorage.setItem("sabkhaguardAgentOverride", wanted);
    }
    baseUrl = window.localStorage.getItem("sabkhaguardAgentOverride") || baseUrl;
  } catch {
    // Storage or the URL may be unavailable. The default address still works.
  }
  baseUrl = baseUrl.replace(/\/+$/, "");
  let healthy = { at: 0, ok: false };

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
    baseUrl,
    async health() {
      // Remember the last check for 15 seconds so typing questions does not repeat it.
      if (Date.now() - healthy.at < 15_000) return healthy.ok;
      let ok = false;
      try {
        ok = (await request("/health", 4500)).status === "ok";
      } finally {
        healthy = { at: Date.now(), ok };
      }
      return ok;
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
