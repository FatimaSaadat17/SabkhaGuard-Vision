"use strict";

(() => {
  const byId = (id) => document.getElementById(id);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const API_BASE = (localStorage.getItem("sabkhaguardAgentApi") || "http://127.0.0.1:8080").replace(/\/$/, "");
  const cards = [...document.querySelectorAll("[data-card]")];
  const cardTabs = [...document.querySelectorAll("[data-card-target]")];
  const cardLinks = [...document.querySelectorAll("[data-card-link]")];
  const answer = byId("agent-answer");
  const connection = byId("agent-connection");
  const questionInput = byId("agent-question");
  const questionForm = byId("agent-form");
  const submitButton = questionForm?.querySelector("button[type='submit']");
  let currentCard = "environment";
  let guideRevision = 0;
  let apiOnline = false;

  const guideContent = {
    environment: {
      label: "Environment · Why salinity matters",
      title: "Salty irrigation water can create a repeating soil-pressure loop.",
      fallback: [
        "In hot, dry conditions, irrigation water evaporates while dissolved salts can remain in the root zone.",
        "Salt can make water and nutrient uptake harder, weaken soil structure, increase erosion, and reduce habitat quality.",
        "Targeting does not solve salinity by itself. It helps scarce freshwater and field sampling reach the strongest candidates first."
      ],
      context: "Explain the environmental value of allocating limited AWG freshwater under fixed irrigation demand. Do not claim the prototype has measured ecosystem improvement."
    },
    mahawa: {
      label: "Ma Hawa · Prototype business case",
      title: "Unit sales and servicing create two potential revenue streams.",
      fallback: [
        "New installations generate unit sales. The installed fleet can generate maintenance and monitoring fees each year.",
        "The two charts use your mock assumptions to show how the fleet and annual revenue grow over four years.",
        "Real commercial conclusions still need verified equipment output, energy use, installation cost, operating cost, price, and customer demand."
      ],
      context: "Explain what the allocation optimizer can and cannot contribute to a Ma Hawa agricultural business case. Treat every financial figure on the card as a prototype assumption."
    },
    community: {
      label: "Community · Farmers and youth",
      title: "The idea links farm resilience with year-round local opportunity.",
      fallback: [
        "Farmers gain an evidence-based shortlist for field checks and water planning instead of relying only on visible crop decline.",
        "Visitors can meet producers during festival season, then reconnect through farm visits, QR stories, and direct reordering.",
        "Youth roles and outcome metrics are proposed pathways, not achieved impact. They must be piloted and measured."
      ],
      context: "Explain how SabkhaGuard could support farmers and Al Dhafra youth while clearly separating proposed community pathways from measured results."
    },
    technical: {
      label: "Technical · Evidence and safeguards",
      title: "The model flags risk, the optimizer calculates allocations, and Qwen explains the saved plan.",
      fallback: [
        "The U-Net metrics measure agreement with held-out historical EAD mapped classes. They are not independent current field validation.",
        "The blend equation calculates freshwater share from measured ECw values, a chosen target, and fixed irrigation demand.",
        "The deterministic allocator ranks and distributes available water. The local Qwen agent has read-only tools and cannot change calculated quantities."
      ],
      context: "Explain the deterministic decision authority, the U-Net validation limitation, and why the local Qwen layer is read-only. Use the allocation tools for any quantities."
    }
  };


  function appendRichText(parent, text) {
    const parts = String(text).split(/(\*\*[^*]+\*\*)/g);
    parts.forEach((part) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        const strong = document.createElement("strong");
        strong.textContent = part.slice(2, -2);
        parent.append(strong);
      } else {
        parent.append(document.createTextNode(part));
      }
    });
  }

  function renderAnswer(content, kicker = "Verified page guide") {
    answer.replaceChildren();
    const tag = document.createElement("p");
    tag.className = "agent-kicker";
    tag.textContent = kicker;
    answer.append(tag);

    const lines = Array.isArray(content) ? content.map((line) => `- ${line}`) : String(content || "").split(/\r?\n/);
    let list = null;
    lines.forEach((rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      const bullet = line.match(/^(?:-|\*)\s+(.*)$/);
      if (bullet) {
        if (!list) {
          list = document.createElement("ul");
          answer.append(list);
        }
        const item = document.createElement("li");
        appendRichText(item, bullet[1]);
        list.append(item);
      } else {
        list = null;
        const paragraph = document.createElement("p");
        appendRichText(paragraph, line.replace(/^#+\s*/, ""));
        answer.append(paragraph);
      }
    });
  }

  function updateGuide() {
    const guide = guideContent[currentCard];
    byId("agent-context-label").textContent = guide.label;
    byId("agent-context-title").textContent = guide.title;
    renderAnswer(guide.fallback);
  }


  function setCard(name, { focus = false, updateHash = false } = {}) {
    if (!guideContent[name]) return;
    currentCard = name;
    guideRevision += 1;
    answer.classList.remove("loading");
    cardTabs.forEach((tab) => {
      const selected = tab.dataset.cardTarget === name;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focus) tab.focus();
    });
    cards.forEach((card) => { card.hidden = card.dataset.card !== name; });
    cardLinks.forEach((link) => link.classList.toggle("active", link.dataset.cardLink === name));
    if (updateHash) history.replaceState(history.state, "", `#tab-${name}`);
    updateGuide();
  }

  function cardKeyNavigation(event) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const index = cardTabs.indexOf(event.currentTarget);
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % cardTabs.length;
    if (event.key === "ArrowLeft") next = (index - 1 + cardTabs.length) % cardTabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = cardTabs.length - 1;
    setCard(cardTabs[next].dataset.cardTarget, { focus: true, updateHash: true });
  }


  const integer = new Intl.NumberFormat("en-AE");
  const MOCK_OUTPUT_PER_UNIT = 4800;

  function compactAed(value) {
    if (value >= 1_000_000) return `AED ${(value / 1_000_000).toFixed(2)}M`;
    if (value >= 1_000) return `AED ${Number((value / 1_000).toFixed(1))}k`;
    return `AED ${integer.format(value)}`;
  }

  function renderBars(container, rows, maximum, format) {
    const list = document.createElement("ul");
    list.className = "chart-rows";
    rows.forEach(({ label, segments }) => {
      const row = document.createElement("li");
      const caption = document.createElement("div");
      caption.className = "chart-row-label";
      const title = document.createElement("span");
      title.textContent = label;
      const value = document.createElement("strong");
      value.textContent = format(segments.reduce((sum, segment) => sum + segment.value, 0));
      caption.append(title, value);

      const track = document.createElement("div");
      track.className = "chart-track";
      track.setAttribute("aria-hidden", "true");
      for (const segment of segments) {
        const bar = document.createElement("span");
        bar.className = `chart-segment ${segment.color}`;
        bar.style.width = `${(segment.value / (maximum || 1)) * 100}%`;
        track.append(bar);
      }
      row.append(caption, track);
      if (segments.length > 1) {
        const breakdown = document.createElement("small");
        breakdown.textContent = segments
          .map((segment) => `${segment.label} ${format(segment.value)}`)
          .join(" · ");
        row.append(breakdown);
      }
      list.append(row);
    });
    container.replaceChildren(list);
  }

  function updateFinance() {
    const units = Number(byId("finance-units").value);
    const price = Number(byId("finance-price").value);
    const service = Number(byId("finance-service").value);
    const installed = [1, 2, 3, 4].map((year) => Math.round(units * year / 4));
    const years = installed.map((count, index) => ({
      label: `Year ${index + 1}`,
      count,
      hardware: (count - (installed[index - 1] ?? 0)) * price,
      service: count * service
    }));
    const annualRevenue = years.map((year) => year.hardware + year.service);
    const fourYearRevenue = annualRevenue.reduce((sum, amount) => sum + amount, 0);

    byId("finance-units-output").textContent = integer.format(units);
    byId("finance-price-output").textContent = compactAed(price);
    byId("finance-service-output").textContent = compactAed(service);
    byId("finance-total").textContent = compactAed(annualRevenue[0]);
    byId("finance-water").textContent = `${integer.format(units * MOCK_OUTPUT_PER_UNIT)} L/day`;
    byId("finance-recurring").textContent = `${compactAed(units * service)}/year`;
    byId("finance-four-year").textContent = compactAed(fourYearRevenue);

    renderBars(byId("finance-growth-chart"), years.map(({ label, count }) => ({
      label, segments: [{ value: count, color: "hardware" }]
    })), units, (value) => `${value} ${value === 1 ? "unit" : "units"}`);

    renderBars(byId("finance-value-chart"), years.map((year) => ({
      label: year.label,
      segments: [
        { value: year.hardware, color: "hardware", label: "Unit sales" },
        { value: year.service, color: "service", label: "Service" }
      ]
    })), Math.max(...annualRevenue), compactAed);
  }

  function updateCommunity() {
    const farms = Number(byId("community-farms").value);
    const contactsPerFarm = Number(byId("community-contacts").value);
    const conversion = Number(byId("community-conversion").value);
    const spend = Number(byId("community-spend").value);
    const contacts = farms * contactsPerFarm;
    const buyers = Math.round(contacts * conversion / 100);
    const sales = buyers * spend;

    byId("community-farms-output").textContent = integer.format(farms);
    byId("community-contacts-output").textContent = integer.format(contactsPerFarm);
    byId("community-conversion-output").textContent = `${conversion}%`;
    byId("community-spend-output").textContent = compactAed(spend);
    byId("community-sales-total").textContent = compactAed(sales);
    byId("community-sales-per-farm").textContent = compactAed(Math.round(sales / farms));
    renderBars(byId("community-benefit-chart"), [
      { label: "Festival or QR contacts", segments: [{ value: contacts, color: "hardware" }] },
      { label: "Repeat customers", segments: [{ value: buyers, color: "service" }] }
    ], contacts, (value) => integer.format(value));
  }

  function updateFarmerWater({ demand, share }) {
    const freshwater = Math.round(demand * share);
    renderBars(byId("farmer-water-chart"), [
      { label: "All-well baseline", segments: [{ value: demand, color: "groundwater" }] },
      {
        label: "With a Ma Hawa blend",
        segments: [
          { value: demand - freshwater, color: "groundwater", label: "Well" },
          { value: freshwater, color: "service", label: "Freshwater" }
        ]
      }
    ], demand, (value) => `${integer.format(value)} L/day`);
  }

  function setConnection(state, text) {
    connection.classList.remove("online", "offline");
    connection.classList.add(state);
    connection.querySelector("span").textContent = text;
  }

  async function checkAgent() {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 3200);
    try {
      const response = await fetch(`${API_BASE}/health`, { signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const payload = await response.json();
      apiOnline = payload.status === "ok";
      setConnection(apiOnline ? "online" : "offline", apiOnline ? "Local API ready · Qwen on demand" : "Verified offline guide");
    } catch (_error) {
      apiOnline = false;
      setConnection("offline", "Offline guide · start local AI for live answers");
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async function askAgent(question) {
    const cleanQuestion = String(question || "").trim();
    if (!cleanQuestion || submitButton.disabled) return;
    const revision = guideRevision;
    const context = guideContent[currentCard].context;
    submitButton.disabled = true;
    if (!apiOnline) await checkAgent();
    if (revision !== guideRevision) {
      submitButton.disabled = false;
      return;
    }
    if (!apiOnline) {
      updateGuide();
      const note = document.createElement("p");
      note.textContent = "Live Qwen is offline, so I kept the verified explanation above. Start the local AI stack, then ask again.";
      answer.append(note);
      questionInput.value = cleanQuestion;
      submitButton.disabled = false;
      return;
    }

    answer.classList.add("loading");
    renderAnswer(["Qwen is consulting the read-only allocation tools. The optimizer’s quantities cannot be changed."], "Working locally");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 75_000);
    try {
      const response = await fetch(`${API_BASE}/agent/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: `${context}\n\nVisitor question: ${cleanQuestion}`, provider: "ollama" }),
        signal: controller.signal
      });
      if (!response.ok) {
        let detail = `HTTP ${response.status}`;
        try { detail = (await response.json()).detail || detail; } catch (_ignored) { /* keep status */ }
        throw new Error(detail);
      }
      const payload = await response.json();
      setConnection("online", "Local Qwen connected · deterministic plan");
      if (revision === guideRevision) {
        renderAnswer(payload.answer, "Local Qwen · optimizer read-only");
        if (questionInput.value.trim() === cleanQuestion) questionInput.value = "";
      }
    } catch (error) {
      apiOnline = false;
      setConnection("offline", "Local Qwen unavailable");
      if (revision === guideRevision) {
        updateGuide();
        const note = document.createElement("p");
        note.textContent = error.name === "AbortError"
          ? "The local model took too long to answer. You can ask again."
          : "The local service could not complete your question. You can ask again.";
        answer.append(note);
      }
    } finally {
      window.clearTimeout(timeout);
      answer.classList.remove("loading");
      submitButton.disabled = false;
    }
  }

  function followHash() {
    const target = byId(window.location.hash.slice(1));
    if (!target) return;
    if (target.dataset.cardTarget && target.dataset.cardTarget !== currentCard) {
      setCard(target.dataset.cardTarget);
    }
    const details = target.closest(".project-detail");
    if (details && !details.open) {
      details.open = true;
      window.requestAnimationFrame(() => {
        target.scrollIntoView({ behavior: reducedMotion.matches ? "instant" : "smooth" });
      });
    }
  }

  cardTabs.forEach((tab) => {
    tab.addEventListener("click", () => setCard(tab.dataset.cardTarget, { updateHash: true }));
    tab.addEventListener("keydown", cardKeyNavigation);
  });
  window.addEventListener("hashchange", followHash);
  document.querySelectorAll(".project-detail").forEach((details) => {
    details.addEventListener("toggle", () => {
      if (details.open) window.dispatchEvent(new Event("resize"));
    });
  });

  ["finance-units", "finance-price", "finance-service"].forEach((id) => byId(id)?.addEventListener("input", updateFinance));
  ["community-farms", "community-contacts", "community-conversion", "community-spend"].forEach((id) => {
    byId(id).addEventListener("input", updateCommunity);
  });
  window.addEventListener("sabkha:blend", (event) => updateFarmerWater(event.detail));

  document.querySelectorAll("[data-agent-prompt]").forEach((button) => {
    button.addEventListener("click", () => askAgent(button.dataset.agentPrompt));
  });
  questionForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    askAgent(questionInput.value);
  });

  updateFinance();
  updateCommunity();
  if (window.sabkhaInputs) updateFarmerWater(window.sabkhaInputs);
  setCard("environment");
  followHash();
  checkAgent();
})();
