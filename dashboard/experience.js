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
  let hasAsked = false;

  const guideContent = {
    environment: {
      label: "Environment",
      title: "Why does the soil get salty?",
      fallback: [
        "Salty well water leaves salt in the soil as it dries.",
        "Too much salt makes it harder for roots to take in water. Crops may grow less.",
        "Our maps point to 25 plots where a visit could tell us more. A visit checks the water source, the well water and the soil."
      ]
    },
    mahawa: {
      label: "Ma Hawa",
      title: "What could a farm buy?",
      fallback: [
        "A farm could buy a machine that turns moisture in the air into fresh water.",
        "Ma Hawa could also charge to maintain the machine each year.",
        "Try the sliders to see how changing the price or number of machines changes sales. The numbers are examples before costs."
      ]
    },
    community: {
      label: "Farmers and community",
      title: "Better water decisions and more ways to sell",
      fallback: [
        "The farm list helps growers choose where to test soil and water first.",
        "The water chart shows how fresh water could replace some well water without changing the daily litres.",
        "At the festival, visitors could meet growers and scan a pack to order again. Local youth could run visits, tell farm stories, and help with orders."
      ]
    },
    technical: {
      label: "How accurate is it?",
      title: "How much can we learn from an older map?",
      fallback: [
        "It spotted two of the three high-risk squares on an older soil map. That is a very small test.",
        "It matched 81 of 82 squares, but always answering low would match 79, and the same squares were used to choose the model.",
        "Current soil and water tests would show how well those results apply today.",
        "The water calculator works out a mix. The saved plan uses a fixed rule to share water, and the AI explains that plan."
      ]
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


  function setConnection(state, text) {
    connection.classList.remove("online", "offline");
    connection.classList.add(state);
    connection.querySelector("span").textContent = text;
  }

  async function askAgent(question, topic, suggested = false) {
    const cleanQuestion = String(question || "").trim();
    if (!cleanQuestion || submitButton.disabled) return;
    // While the allocation view is open, the guide describes the same plot and scenario the visitor sees in 3D.
    const view = window.sabkhaAllocationState;
    const local = window.sabkhaLocalGuide.answer(cleanQuestion, { blend: window.sabkhaInputs, allocation: view?.facts });
    const builtIn = builtInAnswers[topic] ?? (suggested && !local.matched ? guideContent[currentCard].fallback : local.lines);
    const showBuiltInAnswer = (message) => {
      renderAnswer(builtIn, "Built-in answer");
      if (message) {
        const note = document.createElement("p");
        note.textContent = message;
        answer.append(note);
      }
    };
    showBuiltInAnswer();
    if (!agent) return;
    hasAsked = true;
    const revision = guideRevision;
    submitButton.disabled = true;
    submitButton.textContent = "Waiting…";
    try {
      const reply = await agent.ask(cleanQuestion, view ? { topic: currentCard, scenario: view.scenario, plotId: view.plotId, weather: view.weather } : { topic: currentCard });
      setConnection("online", "Live AI answers on");
      if (revision === guideRevision) {
        renderAnswer(reply, "Live AI answer");
        if (questionInput.value.trim() === cleanQuestion) questionInput.value = "";
      }
    } catch (error) {
      setConnection("offline", "Built-in answers");
      if (revision === guideRevision) {
        showBuiltInAnswer(error.status === 429 ? "The live guide is busy. Try again in a moment." : "The live guide is currently unavailable.");
      }
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = "Ask";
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
  // Links into a closed section open it first, even when the address already ends in that anchor.
  document.querySelectorAll('a[href^="#"]').forEach((link) => link.addEventListener("click", () => {
    for (let box = byId(link.hash.slice(1))?.closest("details"); box; box = box.parentElement.closest("details")) box.open = true;
  }));
  document.querySelectorAll(".project-detail").forEach((details) => {
    details.addEventListener("toggle", () => {
      if (details.open) window.dispatchEvent(new Event("resize"));
    });
  });

  document.querySelectorAll("[data-agent-prompt]").forEach((button) => {
    button.addEventListener("click", () => askAgent(button.dataset.agentPrompt, button.dataset.guideTopic, true));
  });
  questionForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    askAgent(questionInput.value);
  });

  setCard("environment");
  followHash();
  submitButton.disabled = false;
  agent?.health().then((online) => {
    if (!hasAsked) setConnection(online ? "online" : "offline", online ? "Live AI answers on" : "Built-in answers");
  });
})();
