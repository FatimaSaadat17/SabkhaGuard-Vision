"use strict";

(() => {
  async function request(timeoutMs, options) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch("/api/guide", { ...options, signal: controller.signal });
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
    async health() {
      const data = await request(3500).catch(() => null);
      return data?.agentConfigured === true;
    },
    async ask(question, context = {}) {
      const data = await request(13000, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
<<<<<<< HEAD
        body: JSON.stringify({ ...context, question, lang: document.documentElement.lang === "ar" ? "ar" : "en" })
=======
        body: JSON.stringify({ ...context, question, lang: document.documentElement.lang })
>>>>>>> 3f1c1b1 (merged value-per-cubic-metre branch)
      });
      const answer = typeof data.answer === "string" ? data.answer.trim() : "";
      if (!answer) {
        throw new Error("The agent returned an empty answer.");
      }
      return answer;
    }
  });
})();
