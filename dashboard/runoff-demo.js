(() => {
  const section = document.getElementById("runoff-demo");
  const slider = document.getElementById("runoff-time");
  const play = document.getElementById("runoff-play");
  const note = document.getElementById("runoff-stage-note");
  const stops = [...section.querySelectorAll("[data-runoff-time]")];
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const scenes = ["bare", "protected"].map((key) => ({
    context: document.getElementById(`runoff-${key}`).getContext("2d"),
    caption: document.getElementById(`runoff-${key}-caption`),
    protectedSoil: key === "protected",
  }));
  const stages = [
    ["Before the storm", "Both sides start with the same slope and storm. The covered side adds surface protection and a field-edge buffer.",
      "Bare soil is exposed to falling drops and fast surface runoff.", "Ground cover shields the soil. Vegetation at the edge can slow shallow, spread-out flow."],
    ["During the storm", "Rain can loosen topsoil. Runoff moves that soil and can carry dissolved nutrients and nutrients attached to sediment.",
      "Muddy runoff carries soil and nutrients toward the outlet. Small channels can form in the exposed soil.", "The cover reduces soil disturbance. The buffer slows flow and catches some soil. Some water and dissolved nutrients can still pass."],
    ["After the storm", "Excess nutrients reaching water can cause eutrophication. Algae can bloom and, as they decay, dissolved oxygen can fall and affect aquatic life.",
      "Soil lost from the field can settle downstream. Fertilizer nutrients that reach water can fuel more algal growth.", "More soil stays on the field. Reducing nutrient input can lower bloom risk where the outlet drains to shared water."],
  ];

  const clamp = (value) => Math.min(1, Math.max(0, value));
  let frame = 0;
  let activeStage = -1;

  function draw({ context: ctx, protectedSoil }, time) {
    if (!ctx) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    const wet = clamp((time - .12) / .15) * clamp((.78 - time) / .12);
    const erosion = clamp((time - .23) / .44);
    const bloom = clamp((time - .73) / .27);

    function shape(points, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.fill();
    }
    function line(points, color, width) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.beginPath();
      points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.stroke();
    }
    function oval(x, y, width, height, color) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(x, y, width, height, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const sky = ctx.createLinearGradient(0, 0, 0, 150);
    sky.addColorStop(0, "#86aec3");
    sky.addColorStop(1, "#d0e7e8");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 360, 200);
    shape([[0, 68], [72, 27], [155, 76], [245, 45], [360, 82], [360, 171], [0, 171]], "#9ab1a1");
    shape([[0, 97], [68, 67], [154, 86], [238, 96], [290, 78], [360, 102], [360, 171], [0, 171]], "#bdc5a7");
    shape([[0, 100], [61, 89], [131, 105], [209, 138], [245, 157], [260, 200], [0, 200]], "#bc8b61");
    shape([[0, 145], [61, 127], [131, 143], [209, 167], [246, 182], [260, 200], [0, 200]], "#a57352");
    shape([[247, 148], [360, 148], [360, 200], [258, 200], [233, 180]], "#599ab3");
    line([[247, 148], [360, 148]], "#c8ebee", 2);
    for (let i = 0; i < 8; i += 1) {
      const x = 254 + (i * 23) % 94;
      const y = 156 + (i * 17) % 42;
      line([[x, y], [x + 13, y]], "#9bcbda", 1);
    }

    if (protectedSoil) {
      shape([[0, 100], [61, 89], [131, 105], [209, 138], [245, 157], [225, 159], [130, 118], [63, 104], [0, 112]], "#7d9060");
      for (let i = 0; i < 28; i += 1) {
        const x = i * 8.3;
        const y = x < 60 ? 102 - x * .18 : 91 + (x - 60) * .34;
        const height = x > 188 ? 13 + (i % 3) * 4 : 4 + i % 5;
        line([[x - 4, y - height + 3], [x, y], [x + 5, y - height]], "#4f714b", x > 188 ? 2.5 : 1.5);
      }
    } else if (erosion > 0) {
      ctx.globalAlpha = erosion;
      line([[26, 107], [66, 112], [124, 128], [163, 145], [207, 153], [249, 171]], "#81503b", 5);
      line([[66, 100], [103, 109], [151, 125], [194, 147], [230, 155]], "#966241", 2);
      ctx.globalAlpha = 1;
    }

    if (erosion > 0) {
      ctx.globalAlpha = (protectedSoil ? .28 : .68) * erosion;
      oval(protectedSoil ? 233 : 277, protectedSoil ? 164 : 180, protectedSoil ? 11 : 40, protectedSoil ? 4 : 13, "#966345");
      ctx.globalAlpha = 1;
    }
    if (bloom > 0) {
      ctx.globalAlpha = bloom * .88;
      for (let i = 0; i < (protectedSoil ? 3 : 13); i += 1) {
        oval(268 + (i * 19) % 84, 150 + (i * 11) % 31, (protectedSoil ? 3 : 9) * bloom, 2.5 * bloom, i % 3 ? "#5d912b" : "#83a847");
      }
      ctx.globalAlpha = 1;
    }

    if (wet > 0) {
      ctx.globalAlpha = .75 * wet;
      for (let i = 0; i < 42; i += 1) {
        const x = (i * 61) % 360;
        const y = (i * 41 + time * 1800) % 109;
        line([[x, y], [x - 4, y + 10]], "#e8f8ff", 1.4);
      }
      ctx.globalAlpha = wet;
      for (let i = 0; i < (protectedSoil ? 12 : 26); i += 1) {
        const distance = (i * .137 + time * (protectedSoil ? 2.8 : 4.6)) % 1;
        const maximum = protectedSoil && i % 3 === 0 ? 196 : 298;
        const x = 23 + distance * maximum;
        const y = 102 + Math.max(0, x - 52) * .32 + (i % 5) * 2;
        if (i % 3 === 0) oval(x, y, 2.9, 2.4, "#855037");
        else if (i % 3 === 1) oval(x, y, 2.5, 2.2, "#c47921");
        else line([[x - 8, y - 2], [x, y]], "#2185b6", 3);
      }
      ctx.globalAlpha = 1;
    }
  }

  function render(value) {
    slider.value = value;
    slider.style.setProperty("--range", `${value}%`);
    scenes.forEach((scene) => draw(scene, value / 100));
    const index = value < 16 ? 0 : value < 74 ? 1 : 2;
    if (index === activeStage) return;
    activeStage = index;
    const [label, summary, bare, covered] = stages[index];
    slider.setAttribute("aria-valuetext", label);
    note.textContent = summary;
    scenes[0].caption.textContent = bare;
    scenes[1].caption.textContent = covered;
    stops.forEach((stop, i) => stop.setAttribute("aria-pressed", String(i === index)));
  }

  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    play.textContent = Number(slider.value) >= 100 ? "Play storm" : "Resume storm";
  }

  function syncMotion() {
    if (motion.matches && frame) pause();
    play.hidden = motion.matches;
  }

  play.addEventListener("click", () => {
    if (frame) { pause(); return; }
    const before = Number(slider.value);
    const from = before >= 100 ? 0 : before;
    const start = performance.now();
    play.textContent = "Pause storm";
    function tick(now) {
      if (section.hidden) { pause(); return; }
      const value = Math.min(100, Math.round(from + (now - start) / 90));
      render(value);
      if (value < 100) frame = requestAnimationFrame(tick);
      else pause();
    }
    frame = requestAnimationFrame(tick);
  });
  slider.addEventListener("input", () => { render(slider.valueAsNumber); pause(); });
  stops.forEach((stop) => stop.addEventListener("click", () => { render(Number(stop.dataset.runoffTime)); pause(); }));
  motion.addEventListener("change", syncMotion);
  syncMotion();
  render(100);
})();
