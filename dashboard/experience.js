"use strict";

(() => {
  const byId = (id) => document.getElementById(id);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const agent = window.sabkhaAgent;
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
      label: "Environment",
      title: "Why does the soil get salty?",
      fallback: [
        "Salty well water leaves salt in the soil as it dries.",
        "Too much salt makes it harder for roots to take in water. Crops may grow less.",
        "Our maps point to 25 plots where a visit could tell us more. A visit checks the water source, the well water and the soil."
      ],
      context: "Explain the environmental value of allocating limited AWG freshwater under fixed irrigation demand. Do not claim the prototype has measured ecosystem improvement."
    },
    mahawa: {
      label: "Ma Hawa",
      title: "What could a farm buy?",
      fallback: [
        "A farm could buy a machine that turns moisture in the air into fresh water.",
        "Ma Hawa could also charge to maintain the machine each year.",
        "Try the sliders to see how changing the price or number of machines changes sales. The numbers are examples before costs."
      ],
      context: "Explain what the allocation optimizer can and cannot contribute to a Ma Hawa agricultural business case. Treat every financial figure on the card as a prototype assumption."
    },
    community: {
      label: "Farmers and community",
      title: "Better water decisions and more ways to sell",
      fallback: [
        "The farm list helps growers choose where to test soil and water first.",
        "The water chart shows how fresh water could replace some well water without changing the daily litres.",
        "At the festival, visitors could meet growers and scan a pack to order again. Local youth could run visits, tell farm stories, and help with orders."
      ],
      context: "Explain how SabkhaGuard could support farmers and Al Dhafra youth while clearly separating proposed community pathways from measured results."
    },
    technical: {
      label: "How accurate is it?",
      title: "How much can we learn from an older map?",
      fallback: [
        "The model matched 81 of 82 squares on an older soil map. It spotted two of the three high-risk squares.",
        "Current soil and water tests would show how well those results apply today.",
        "The water calculator works out a mix. The saved plan uses a fixed rule to share water, and the AI explains that plan."
      ],
      context: "Explain the deterministic decision authority, the U-Net validation limitation, and why the local Qwen layer is read-only. Use the allocation tools for any quantities."
    }
  };

  const builtInAnswers = {
    blend: ["Adding fresh water lowers the salt level of the mix.", "The water lab keeps the total litres per day the same and shows how much should come from each source."],
    groundwater: ["In the example, each litre from Ma Hawa replaces one litre the farm would have pumped from its well.", "This assumes the farm waters its crops with the same total litres per day."]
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

  function renderAnswer(content, kicker = "In plain English") {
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
          .join(", ");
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
        { value: year.hardware, color: "hardware", label: "Machine sales" },
        { value: year.service, color: "service", label: "Upkeep" }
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
      { label: "People reached", segments: [{ value: contacts, color: "hardware" }] },
      { label: "Repeat customers", segments: [{ value: buyers, color: "service" }] }
    ], contacts, (value) => integer.format(value));
  }

  function updateFarmerWater({ demand, share }) {
    const freshwater = Math.round(demand * share);
    renderBars(byId("farmer-water-chart"), [
      { label: "Using only well water", segments: [{ value: demand, color: "groundwater" }] },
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
    try {
      apiOnline = await agent.health();
    } catch (_error) {
      apiOnline = false;
    }
    setConnection(apiOnline ? "online" : "offline", apiOnline ? "Live AI answers on" : "Built-in answers");
  }

  async function askAgent(question, topic, useCardGuide = false) {
    const cleanQuestion = String(question || "").trim();
    if (!cleanQuestion || submitButton.disabled) return;
    // The built-in answer appears straight away, so the box never sits empty.
    const local = window.sabkhaLocalGuide.answer(cleanQuestion, { blend: window.sabkhaInputs });
    const builtIn = builtInAnswers[topic] || (useCardGuide && !local.matched ? guideContent[currentCard].fallback : local.lines);
    const showBuiltInAnswer = (message) => {
      renderAnswer(builtIn, "Built-in answer");
      if (message) {
        const note = document.createElement("p");
        note.className = "agent-note";
        note.textContent = message;
        answer.append(note);
      }
    };
    showBuiltInAnswer();
    if (!agent?.configured) return;
    const revision = guideRevision;
    const context = guideContent[currentCard].context;
    submitButton.disabled = true;
    if (!apiOnline) await checkAgent();
    if (revision !== guideRevision || !apiOnline) {
      if (revision === guideRevision && !apiOnline) showBuiltInAnswer("Live AI answers are off right now, so this is the built-in answer. Try again in a moment.");
      submitButton.disabled = false;
      return;
    }

    answer.classList.add("loading");
    showBuiltInAnswer("The AI is looking up the example water plan. This can take up to a minute.");
    try {
      const reply = await agent.ask(`Reply in plain English for a first-time visitor, in up to three short bullets. Explain any essential units. ${context}\n\nVisitor question: ${cleanQuestion.slice(0, 300)}`);
      setConnection("online", "Live AI answers on");
      if (revision === guideRevision) {
        renderAnswer(reply, "Live AI answer");
        if (questionInput.value.trim() === cleanQuestion) questionInput.value = "";
      }
    } catch (error) {
      if (error.status === 429) {
        if (revision === guideRevision) showBuiltInAnswer("The AI is busy with another question, so this is the built-in answer. Ask again in a few seconds.");
        return;
      }
      apiOnline = false;
      setConnection("offline", "Built-in answers");
      if (revision === guideRevision) {
        showBuiltInAnswer(error.name === "AbortError"
          ? "The AI took too long, so this is the built-in answer."
          : "The AI couldn't answer, so this is the built-in answer.");
      }
    } finally {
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
    button.addEventListener("click", () => askAgent(button.dataset.agentPrompt, button.dataset.guideTopic, true));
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
  submitButton.disabled = false;
  if (agent?.configured) checkAgent();
  else setConnection("offline", "Built-in answers");
})();
