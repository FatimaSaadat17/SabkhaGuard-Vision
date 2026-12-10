"use strict";

// Phase-by-phase walkthrough: read inputs, run the real U-Net in a worker, then do the water maths.
(() => {
  const $ = (id) => document.getElementById(id);
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const n0 = (x) => Math.round(x).toLocaleString("en-US");
  const n2 = (x) => x.toFixed(2);
  const pct = (x) => `${Math.round(x * 100)}%`;
  const UNIT_L = 6000;   // Ma Hawa GEN-L datasheet: up to 6,000 L/day
  const WH_PER_L = 350;  // and 350 Wh per litre
  const agent = window.sabkhaAgent;
  const SAMPLES = [
    { key: "latir", name: "Mahdar Latir", note: "Western Liwa farms" },
    { key: "mzeerah", name: "Mzeer'ah", note: "Densest high-risk cluster" },
    { key: "east", name: "East of Mzeer'ah", note: "Few high-risk cells" },
  ];

  const state = { phase: 0, image: null, farms: null, source: "", run: null, running: false, progress: 0, error: "", units: 10, farm: 0, done: false };
  let timer = null;
  let autoTimer = null;

  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([key, value]) => {
      if (key === "class") node.className = value;
      else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (key in node) node[key] = value;
      else node.setAttribute(key, value);
    });
    node.append(...children.filter((c) => c !== null && c !== undefined));
    return node;
  }
  const stats = (items) => el("div", { class: "stats" }, ...items.map(([value, label]) => el("div", {}, el("strong", { textContent: value }), el("span", { textContent: label }))));
  const table = (head, rows) => el("div", { class: "table" }, el("table", {},
    el("thead", {}, el("tr", {}, ...head.map((h) => el("th", { textContent: h })))),
    el("tbody", {}, ...rows)));
  const tr = (cells, props = {}) => el("tr", props, ...cells.map((c) => el("td", {}, c instanceof Node ? c : document.createTextNode(String(c)))));
  const legend = (items) => el("div", { class: "legend" }, ...items.map(([color, text]) => el("span", {}, el("i", { style: `background:${color}` }), document.createTextNode(text))));

  // ---------- reading inputs ----------
  async function readImage(buffer, name) {
    const tiff = await GeoTIFF.fromArrayBuffer(buffer);
    const image = await tiff.getImage();
    const width = image.getWidth();
    const height = image.getHeight();
    const count = image.getSamplesPerPixel();
    if (count !== 6 && count !== 7) throw new Error(`${name} has ${count} band(s). The model needs 6 Sentinel-2 bands (B2, B3, B4, B8, B11, B12), plus an optional land-cover band. Ordinary photos will not work.`);
    const keys = image.getGeoKeys() ?? {};
    if (keys.ProjectedCSTypeGeoKey !== 32639) throw new Error(`${name} must be in UTM zone 39N (EPSG:32639), like the Liwa training grid.`);
    const [resX] = image.getResolution();
    if (Math.abs(resX - 60) > 0.5) throw new Error(`${name} has ${resX} m pixels. The model was trained at 60 m.`);
    if (width * height > 600 * 600) throw new Error("Please use a crop of at most 600 x 600 pixels.");
    const rasters = await image.readRasters();
    const bands = [...rasters].map((band) => Float32Array.from(band));
    const [originX, originY] = image.getOrigin();
    const nodata = image.getGDALNoData() ?? -9999;
    return { name, width, height, bands, originX, originY, resolution: 60, nodata, hasLandcover: count === 7 };
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let value = "";
    let quoted = false;
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (ch === '"') {
        if (quoted && text[i + 1] === '"') { value += '"'; i += 1; } else quoted = !quoted;
      } else if (ch === "," && !quoted) { row.push(value); value = ""; }
      else if ((ch === "\n" || ch === "\r") && !quoted) {
        if (ch === "\r" && text[i + 1] === "\n") i += 1;
        row.push(value); value = "";
        if (row.some(Boolean)) rows.push(row);
        row = [];
      } else value += ch;
    }
    if (value || row.length) { row.push(value); rows.push(row); }
    return rows;
  }

  function readFarms(text, name) {
    const [head = [], ...rows] = parseCsv(text.replace(/^﻿/, ""));
    const required = ["plot_id", "longitude", "latitude", "well_ecw_ds_m", "irrigation_l_per_day"];
    const missing = required.filter((column) => !head.includes(column));
    if (missing.length) throw new Error(`${name} is missing column(s): ${missing.join(", ")}.`);
    if (!rows.length) throw new Error(`${name} has no farm rows.`);
    const farms = rows.map((cells, index) => {
      const r = Object.fromEntries(head.map((column, i) => [column, cells[i] ?? ""]));
      const num = (column, fallback) => {
        const value = r[column] === "" || r[column] === undefined ? fallback : Number(r[column]);
        if (!Number.isFinite(value)) throw new Error(`${name}, row ${index + 2}: ${column} is not a number.`);
        return value;
      };
      const farm = {
        id: r.plot_id, label: r.plot_number || r.plot_id, community: r.community || "", band: r.groundwater_band_mg_l || "not given",
        lon: num("longitude"), lat: num("latitude"), well: num("well_ecw_ds_m"), demand: num("irrigation_l_per_day"),
        target: num("target_ecw_ds_m", 3), awg: num("awg_ecw_ds_m", 0.1), mock: /mock/i.test(r.data_status || ""),
      };
      if (farm.demand <= 0 || farm.well < 0 || farm.awg < 0 || farm.target <= 0) throw new Error(`${name}, row ${index + 2}: water values must be positive.`);
      return farm;
    });
    // Plot numbers repeat between communities, so add the ID where needed.
    const repeats = farms.filter((f, i) => farms.some((g, k) => k !== i && g.label === f.label));
    repeats.forEach((f) => { f.label = `${f.label} · ${f.id}`; });
    return farms;
  }

  function reset() {
    state.run = null;
    state.done = false;
    state.error = "";
  }

  async function loadSample(sample) {
    reset();
    state.source = sample.key;
    try {
      const [tif, csv] = await Promise.all([fetch(`samples/${sample.key}.tif`), fetch(`samples/${sample.key}-farms.csv`)]);
      if (!tif.ok || !csv.ok) throw new Error("Sample files not found.");
      state.image = await readImage(await tif.arrayBuffer(), `${sample.key}.tif`);
      state.farms = readFarms(await csv.text(), `${sample.key}-farms.csv`);
    } catch (error) {
      state.image = state.farms = null;
      state.error = error.message;
    }
    show(0, false);
  }

  async function takeFiles(files) {
    state.error = "";
    for (const file of files) {
      try {
        if (/\.tiff?$/i.test(file.name)) {
          if (file.size > 30e6) throw new Error("That GeoTIFF is over 30 MB. Use a smaller crop.");
          state.image = await readImage(await file.arrayBuffer(), file.name);
        } else if (/\.csv$/i.test(file.name)) state.farms = readFarms(await file.text(), file.name);
        else throw new Error(`${file.name}: please add a .tif satellite image or a .csv of farm data.`);
        if (state.source !== "upload") state.source = "upload";
        state.run = null;
        state.done = false;
      } catch (error) { state.error = error.message; }
    }
    show(0, false);
  }

  // ---------- geometry and analysis ----------
  // WGS84 longitude/latitude to UTM zone 39N.
  function toUtm(lon, lat) {
    const a = 6378137;
    const e2 = 0.00669437999;
    const ep2 = e2 / (1 - e2);
    const phi = lat * Math.PI / 180;
    const dl = (lon - 51) * Math.PI / 180;
    const N = a / Math.sqrt(1 - e2 * Math.sin(phi) ** 2);
    const T = Math.tan(phi) ** 2;
    const C = ep2 * Math.cos(phi) ** 2;
    const A = Math.cos(phi) * dl;
    const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * phi - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * phi)
      + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * phi) - (35 * e2 ** 3 / 3072) * Math.sin(6 * phi));
    const x = 500000 + 0.9996 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120);
    const y = 0.9996 * (M + N * Math.tan(phi) * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720));
    return [x, y];
  }

  function analyseFarms(image, risk) {
    const list = state.farms.map((farm) => {
      const [x, y] = toUtm(farm.lon, farm.lat);
      const col = (x - image.originX) / 60;
      const row = (image.originY - y) / 60;
      const inside = col >= 0 && col < image.width && row >= 0 && row < image.height;
      let high = 0;
      if (inside) {
        for (let r = Math.floor(row) - 2; r <= Math.floor(row) + 2; r += 1) {
          for (let c = Math.floor(col) - 2; c <= Math.floor(col) + 2; c += 1) {
            if (r < 0 || c < 0 || r >= image.height || c >= image.width) continue;
            if (Math.hypot(c + 0.5 - col, r + 0.5 - row) * 60 <= 100 && risk[r * image.width + c] === 3) high += 1;
          }
        }
      }
      const share = farm.well > farm.target && farm.well > farm.awg ? Math.min(1, (farm.well - farm.target) / (farm.well - farm.awg)) : 0;
      return { ...farm, col, row, inside, high, share, need: farm.demand * share };
    });
    const selected = list.filter((f) => f.inside && f.high > 0).sort((a, b) => b.high - a.high || b.well - a.well);
    return { list, selected, skipped: list.length - selected.length };
  }

  // Limited supply: fill farms in priority order. Demand stays fixed, so AWG water replaces groundwater.
  function allocate(farms, units) {
    let left = units * UNIT_L;
    const rows = farms.map((farm) => {
      const given = Math.min(farm.need, left);
      left -= given;
      const mix = (given * farm.awg + (farm.demand - given) * farm.well) / farm.demand;
      const status = farm.need === 0 ? "not needed" : given >= farm.need - 0.5 ? "meets target" : given > 0 ? "partial" : "no supply";
      return { ...farm, given, mix, status };
    });
    const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
    return { rows, given: sum("given"), need: sum("need"), demand: sum("demand"), met: rows.filter((r) => r.status === "meets target").length };
  }

  function startRun() {
    if (!state.image || !state.farms || state.running) return;
    state.running = true;
    state.progress = 0;
    state.error = "";
    show(0, false);
    const image = state.image;
    const worker = new Worker("unet-worker.js?v=2");
    const fail = (message) => { state.running = false; state.error = message; worker.terminate(); show(0, false); };
    worker.onerror = () => fail("The model could not start. Serve this folder with: python3 -m http.server 8000");
    worker.onmessage = ({ data }) => {
      if (data.type === "progress") {
        state.progress = data.done / data.total;
        const bar = document.querySelector(".bar i");
        if (bar) bar.style.width = pct(state.progress);
        return;
      }
      if (data.type === "error") { fail(data.message); return; }
      worker.terminate();
      state.running = false;
      state.done = true;
      const { prepared, risk, tiles, seconds } = data;
      const count = (test) => { let n = 0; for (let i = 0; i < risk.length; i += 1) if (test(i)) n += 1; return n; };
      const farms = analyseFarms(image, risk);
      state.run = {
        prepared, risk, tiles, seconds, farms,
        observed: count((i) => prepared.observed[i]),
        farmland: count((i) => prepared.valid[i]),
        high: count((i) => risk[i] === 3),
      };
      const need = farms.selected.reduce((t, f) => t + f.need, 0);
      state.maxUnits = Math.max(1, Math.ceil(need / UNIT_L));
      state.units = Math.max(1, Math.round(state.maxUnits / 3));
      state.farm = 0;
      show(1);
    };
    worker.postMessage({ bands: image.bands, width: image.width, height: image.height, nodata: image.nodata, originX: image.originX, originY: image.originY, resolution: image.resolution });
  }

  // ---------- drawing ----------
  const SCALE = 3;
  function raster(image, colour) {
    const base = el("canvas", { width: image.width, height: image.height });
    const context = base.getContext("2d");
    const pixels = context.createImageData(image.width, image.height);
    for (let i = 0; i < image.width * image.height; i += 1) {
      const c = colour(i) ?? [28, 51, 44];
      pixels.data.set([c[0], c[1], c[2], 255], i * 4);
    }
    context.putImageData(pixels, 0, 0);
    const canvas = el("canvas", { class: "map", width: image.width * SCALE, height: image.height * SCALE, role: "img" });
    const out = canvas.getContext("2d");
    out.imageSmoothingEnabled = false;
    out.drawImage(base, 0, 0, canvas.width, canvas.height);
    return canvas;
  }
  function trueColour(image) {
    const [blue, green, red] = image.bands;
    const stretch = (v) => Math.round(Math.max(0, Math.min(1, (v - 0.035) / 0.44)) ** 0.88 * 255);
    return (i) => (red[i] === image.nodata || !Number.isFinite(red[i]) ? null : [stretch(red[i]), stretch(green[i]), stretch(blue[i])]);
  }
  const dim = (colour, k = 0.55) => (i) => { const c = colour(i); return c && c.map((v) => Math.round(v * k)); };
  function ramp(values, valid, from, to) {
    const sample = [];
    for (let i = 0; i < values.length; i += 3) if (valid[i] && Number.isFinite(values[i])) sample.push(values[i]);
    sample.sort((a, b) => a - b);
    const low = sample[Math.floor(sample.length * 0.02)] ?? 0;
    const high = sample[Math.floor(sample.length * 0.98)] ?? 1;
    return (i) => {
      if (!Number.isFinite(values[i])) return null;
      const t = Math.max(0, Math.min(1, (values[i] - low) / (high - low || 1)));
      return from.map((v, k) => Math.round(v + (to[k] - v) * t));
    };
  }
  function riskColour(image) {
    const base = dim(trueColour(image));
    const { risk } = state.run;
    return (i) => (risk[i] === 3 ? [255, 70, 55] : risk[i] === 1 ? [70, 205, 140] : base(i));
  }
  // Single 60 m pixels vanish on screen, so give high-risk ones a larger red block.
  function emphasise(context) {
    const { risk } = state.run;
    context.fillStyle = "#ff3b2f";
    for (let i = 0; i < risk.length; i += 1) {
      if (risk[i] === 3) context.fillRect((i % state.image.width) * SCALE - 2, Math.floor(i / state.image.width) * SCALE - 2, SCALE + 4, SCALE + 4);
    }
  }
  function markers(canvas, farms, highlight) {
    const c = canvas.getContext("2d");
    farms.forEach((farm, index) => {
      if (!farm.inside) return;
      const x = farm.col * SCALE;
      const y = farm.row * SCALE;
      c.beginPath();
      c.arc(x, y, index === highlight ? 16 : 7, 0, Math.PI * 2);
      c.lineWidth = index === highlight ? 5 : 3;
      c.strokeStyle = index === highlight ? "#ffffff" : "#d8ff6d";
      c.stroke();
    });
  }

  // ---------- phases ----------
  const riskLegend = () => legend([["#46cd8c", "Low stress risk"], ["#ff4637", "High stress risk"], ["#555", "Not farmland (dimmed)"]]);

  const PHASES = [
    {
      short: "Pick an example", title: "Pick a sample from Liwa",
      plain: "Pick one of the three places below, then press “Run the analysis.” The demo uses real satellite images and example well readings. It will show which farms to check and how a mix of fresh and well water could work.",
      flow: ["A satellite image and a list of farms", "Check that the files match the model", "A sample ready to run"],
      draw(root) {
        const cards = el("div", { class: "samples" });
        SAMPLES.forEach((sample) => {
          const holder = el("canvas", { width: 250, height: 250 });
          preview(sample.key, holder);
          cards.append(el("button", { type: "button", "aria-pressed": String(state.source === sample.key), onclick: () => loadSample(sample) },
            holder, el("strong", { textContent: sample.name }), el("small", { textContent: sample.note })));
        });
        const input = el("input", { type: "file", accept: ".tif,.tiff,.csv", multiple: true, onchange: (e) => takeFiles([...e.target.files]) });
        const drop = el("label", { class: "drop" }, el("strong", { textContent: "Have your own files? Drop them here or click to browse." }),
          el("small", { textContent: "Use a six-band Sentinel-2 GeoTIFF (60 m, UTM 39N) and a farm CSV." }), input);
        drop.addEventListener("dragover", (e) => { e.preventDefault(); drop.classList.add("over"); });
        drop.addEventListener("dragleave", () => drop.classList.remove("over"));
        drop.addEventListener("drop", (e) => { e.preventDefault(); takeFiles([...e.dataTransfer.files]); });
        const downloads = el("p", { class: "files" }, document.createTextNode("Sample files to try uploading: "),
          ...SAMPLES.flatMap((s) => [el("a", { href: `samples/${s.key}.tif`, download: `${s.key}.tif`, textContent: `${s.key}.tif` }), el("a", { href: `samples/${s.key}-farms.csv`, download: `${s.key}-farms.csv`, textContent: `${s.key}-farms.csv` })]));
        root.append(cards, drop, downloads);
        if (state.error) root.append(el("p", { class: "error", role: "alert", textContent: state.error }));
        if (state.image) root.append(el("p", { textContent: `Image ready: ${state.image.name}, ${state.image.width} x ${state.image.height} pixels (${(state.image.width * 0.06).toFixed(0)} km wide)${state.image.hasLandcover ? "" : ". No land-cover band, so every pixel is treated as farmland"}.` }));
        if (state.farms) root.append(el("p", { textContent: `Farm data ready: ${state.farms.length} farms${state.farms.some((f) => f.mock) ? " (water values are mock)" : ""}.` }));
        if (state.running) root.append(
          el("p", { textContent: "The model is scanning your sample. The next step opens as soon as it finishes." }),
          el("div", { class: "bar" }, el("i", { style: `width:${pct(state.progress)}` }))
        );
        root.append(el("button", { type: "button", class: "run", disabled: !state.image || !state.farms || state.running, textContent: state.running ? "Model running…" : "Run the analysis ▶", onclick: startRun }));
      },
      guide: () => ({
        say: "You’ll see how we go from a satellite picture to a list of farms to visit. The last steps show an example of mixing and sharing water.",
        found: state.image && state.farms ? `Your files are loaded: ${state.farms.length} farms to check. Press “Run the analysis”.` : "Start by choosing a sample. Then press “Run the analysis.” It may take a minute or longer.",
        careful: "The images give us clues about the surface. A soil sample is needed to confirm how much salt is there.",
      }),
      questions: [
        ["What is the problem?", () => "Liwa farms water crops with salty groundwater. The desert evaporates the water and leaves salt behind, which makes it harder for plants to drink."],
        ["Why not upload a photo?", () => "The model reads light our eyes cannot see (near-infrared and shortwave infrared). A normal photo does not have those bands."],
        ["What is in the CSV?", () => "One row per farm: location, well water salinity, target salinity and daily irrigation. The samples use mock water values until real tests exist. Rows called DEMO are made-up points for comparison."],
      ],
    },
    {
      short: "Keep farmland", title: "Keep the parts of the image we can use",
      plain: "We leave out gaps in the image and use a land map to focus on places where crops or trees are likely to grow. Compare the original image with what the model sees.",
      flow: ["The whole satellite image", "Set aside gaps and land outside farms", "Map squares to examine"],
      draw(root) {
        const { image } = state;
        const { prepared, observed, farmland } = state.run;
        const colour = trueColour(image);
        const faded = dim(colour, 0.25);
        root.append(el("div", { class: "split" },
          el("figure", {}, raster(image, colour), el("figcaption", {}, el("strong", { textContent: "As the satellite sees it" }), document.createTextNode("Natural colour, bands B4, B3, B2"))),
          el("figure", {}, raster(image, (i) => (prepared.valid[i] ? colour(i)?.map((v) => Math.min(255, v * 1.5)) : faded(i))), el("figcaption", {}, el("strong", { textContent: "What the model will judge" }), document.createTextNode("Everything else is darkened")))));
        root.append(stats([[n0(image.width * image.height), "pixels in the image"], [n0(observed), "with usable data"], [n0(farmland), "are farmland"], [`${n0(farmland * 0.36)} ha`, "farmland area (60 m pixels)"]]));
      },
      guide: () => ({
        say: "First we tidy the image. Each pixel is a 60 m square, about half a football pitch.",
        found: `Only ${n0(state.run.farmland)} of ${n0(state.image.width * state.image.height)} pixels are farmland (${pct(state.run.farmland / (state.image.width * state.image.height))}).`,
        careful: "The farm mask comes from a 2021 global land-cover map, so newer or removed fields can be wrong.",
      }),
      questions: [
        ["What counts as farmland?", () => "Pixels that the ESA WorldCover map labels as cropland or tree cover. Date palm gardens often show up as tree cover."],
        ["Why 60 m pixels?", () => "That is the grid the model was trained on. Sharpening the picture would not add real detail."],
      ],
    },
    {
      short: "Look for clues", title: "Look for clues in plants and soil",
      plain: "The satellite picks up different types of reflected light. We use it to compare plant greenness, moisture and how bright the ground looks.",
      flow: ["Six types of light", "Work out three extra clues", "Nine readings for each map square"],
      draw(root) {
        const { image } = state;
        const { features, valid } = state.run.prepared;
        const base = dim(trueColour(image), 0.3);
        const card = (index, title, text, from, to) => {
          const colour = ramp(features[index], valid, from, to);
          return el("figure", {}, raster(image, (i) => (valid[i] ? colour(i) : base(i))), el("figcaption", {}, el("strong", { textContent: title }), document.createTextNode(text)));
        };
        root.append(el("div", { class: "three" },
          card(6, "Greenness (NDVI)", "Brighter green: more healthy leaves.", [120, 80, 40], [90, 240, 110]),
          card(7, "Moisture (NDMI)", "Brighter blue: more water in the plants.", [110, 70, 50], [60, 200, 255]),
          card(8, "Salt clue (SI1)", "Brighter yellow: brighter ground, which salt crust can cause.", [60, 40, 70], [255, 225, 60])));
        const mean = (index) => { let t = 0; let n = 0; features[index].forEach((v, i) => { if (valid[i]) { t += v; n += 1; } }); return t / (n || 1); };
        root.append(stats([[mean(6).toFixed(3), "average NDVI on farmland"], [mean(7).toFixed(3), "average NDMI"], [mean(8).toFixed(3), "average SI1"]]),
          el("div", { class: "equation" }, el("div", { textContent: "NDVI = (NIR − Red) ÷ (NIR + Red)" }), el("div", { textContent: "NDMI = (NIR − SWIR) ÷ (NIR + SWIR)" }), el("div", { textContent: "SI1  = √(Blue × Red)" })));
      },
      guide: () => ({
        say: "Healthy leaves reflect a lot of near-infrared light and soak up red light. That difference is what NDVI measures.",
        found: "The model now has 9 clues for every farm pixel: 6 raw bands and 3 indices.",
        careful: "SI1 is only a clue. Bare bright sand scores high even when it is not salty.",
      }),
      questions: [
        ["Can NDVI detect salt?", () => "Not directly. It shows weak plants, and salt is only one reason a plant can be weak. Young plants or missed watering look similar."],
        ["What are NIR and SWIR?", () => "Near-infrared and shortwave infrared: light just beyond what our eyes see. Leaves and water react strongly to them."],
      ],
    },
    {
      short: "Flag areas", title: "See where the model flags stress",
      plain: "The model (U-Net) compares each map square with the area around it. Red means “worth checking first.” The model learned from older maps made by the Environment Agency – Abu Dhabi.",
      flow: ["Nine readings for each map square", "Look for patterns learned from older maps", "A map showing where to check first"],
      draw(root) {
        const { image } = state;
        const { tiles, risk, seconds, high, farmland } = state.run;
        const canvas = raster(image, dim(trueColour(image)));
        const context = canvas.getContext("2d");
        const finalPixels = riskColour(image);
        const paint = (tile) => {
          for (let r = tile.rows[0]; r < tile.rows[1]; r += 1) {
            for (let c = tile.cols[0]; c < tile.cols[1]; c += 1) {
              const i = r * image.width + c;
              if (!risk[i]) continue;
              context.fillStyle = `rgb(${finalPixels(i).join(",")})`;
              context.fillRect(c * SCALE, r * SCALE, SCALE, SCALE);
            }
          }
          context.strokeStyle = "#ffffff66";
          context.strokeRect(tile.cols[0] * SCALE, tile.rows[0] * SCALE, (tile.cols[1] - tile.cols[0]) * SCALE, (tile.rows[1] - tile.rows[0]) * SCALE);
        };
        if (calm) { tiles.forEach(paint); emphasise(context); }
        else {
          let index = 0;
          timer = setInterval(() => { if (index >= tiles.length) { clearInterval(timer); emphasise(context); return; } paint(tiles[index]); index += 1; }, 320);
        }
        root.append(el("div", { class: "split" }, el("figure", {}, canvas, riskLegend(), el("figcaption", { textContent: "Red blocks are drawn slightly larger than one pixel so they are visible." })),
          el("div", {}, stats([[n0(high), "high-risk pixels"], [`${n0(high * 0.36)} ha`, "high-risk area"], [pct(high / (farmland || 1)), "of farmland"], [`${seconds.toFixed(1)} s`, `to process ${tiles.length} patches`]]),
            table(["Model", "Macro F1, unseen areas"], [tr(["U-Net (used here)", "0.897"]), tr(["Random Forest", "0.491"])]),
            el("p", { class: "note", textContent: "In areas held back for testing, the model matched 81 of 82 squares on the older soil map. It caught 2 of the 3 high-risk squares. Current soil samples are still needed." }))));
      },
      guide: () => ({
        say: "This is the AI step. A U-Net is good at pictures because it looks at shape and surroundings, not just one dot.",
        found: state.run.high ? `It marked ${n0(state.run.high)} pixels (${n0(state.run.high * 0.36)} ha) as high risk. Red squares on the map.` : "It found no high-risk pixels in this image.",
        careful: "“High risk” means “go and test here”. It is not a salinity measurement.",
      }),
      questions: [
        ["How did it learn?", () => "We laid the Environment Agency’s historical soil-salinity map over satellite images. Each pixel took the class of the area it sat in, and the model learned to reproduce it."],
        ["Why not Random Forest?", () => "We tried it. On areas held back from training it missed all three high-risk pixels. The U-Net caught two of the three."],
        ["Can we trust 98.78%?", () => "Be careful with that number. Almost all test pixels are low risk, so guessing “low” everywhere would also score about 96%."],
      ],
    },
    {
      short: "Find farms", title: "Pick farms to visit first",
      plain: "Compare the farm locations with the red squares. The demo puts farms with more red squares nearby first. If they tie, the saltier example well comes first.",
      flow: ["The red squares and farm locations", "Count red squares within 100 metres of each farm", "Farms to check first"],
      draw(root) {
        const { selected, skipped } = state.run.farms;
        if (!selected.length) { root.append(el("p", { class: "note", textContent: "No farm in this CSV sits near a high-risk pixel in this image, so there is nothing to prioritise." })); return; }
        const holder = el("figure", {});
        const drawMap = () => {
          const canvas = raster(state.image, riskColour(state.image));
          emphasise(canvas.getContext("2d"));
          markers(canvas, selected, state.farm);
          holder.replaceChildren(canvas, riskLegend());
        };
        const rows = selected.map((farm, index) => {
          const row = tr([index + 1, farm.label, farm.high, n2(farm.well), farm.band], { class: "pick", tabIndex: 0, "aria-selected": String(index === state.farm) });
          const pick = () => { state.farm = index; rows.forEach((r, i) => r.setAttribute("aria-selected", String(i === index))); drawMap(); };
          row.addEventListener("click", pick);
          row.addEventListener("keydown", (e) => { if (e.key === "Enter") pick(); });
          return row;
        });
        drawMap();
        holder.classList.add("wide");
        root.append(holder, stats([[state.farms.length, "farms in the CSV"], [selected.length, "near high-risk pixels"], [skipped, "set aside"]]),
          table(["#", "Farm", "Risk pixels", "Well dS/m", "Groundwater mg/L"], rows));
        if (state.farms.some((farm) => farm.id.startsWith("DEMO"))) root.append(el("p", { class: "note", textContent: "The sample includes real plots previously flagged by this model. The rows marked DEMO are made-up locations that show what happens when a farm has no red squares nearby." }));
      },
      guide: () => {
        const { selected } = state.run.farms;
        const top = selected[0];
        return {
          say: "Now we connect the map to real places. Click a farm to find it.",
          found: top ? `${selected.length} of ${state.farms.length} farms need a check. First is ${top.label}: ${top.high} high-risk pixel(s) nearby and well water at ${n2(top.well)} dS/m.` : "No farms qualified in this run.",
          careful: "We use a 100 m circle because exact farm boundaries are not in these files. Well values in the samples are mock.",
        };
      },
      questions: [
        ["What is dS/m?", () => "A measure of how salty water is, using how well it conducts electricity. Fresh water is near 0. Higher means saltier."],
        ["How is the order decided?", () => "Most high-risk pixels first. If two farms tie, the saltier well goes first."],
      ],
    },
    {
      short: "Mix water", title: "See how fresh water could dilute a salty well",
      plain: "Pick a farm to see how many litres could come from fresh water and how many from the well. The daily total stays the same. A higher reading in dS/m means saltier water.",
      flow: ["Salt readings, a salt goal and daily water use", "Calculate the share from each source", "Litres of fresh water and well water"],
      draw(root) {
        const { selected } = state.run.farms;
        if (!selected.length) { root.append(el("p", { class: "note", textContent: "No farms to calculate." })); return; }
        const f = selected[state.farm];
        const select = el("select", { "aria-label": "Farm", onchange: (e) => { state.farm = Number(e.target.value); show(5, false); } },
          ...selected.map((farm, i) => el("option", { value: String(i), textContent: farm.label, selected: i === state.farm })));
        root.append(el("p", {}, el("strong", { textContent: "Worked example for farm " }), select),
          el("div", { class: "equation" },
            el("div", { textContent: "clean share = (well − target) ÷ (well − clean)" }),
            el("div", {}, document.createTextNode(`            = (${n2(f.well)} − ${n2(f.target)}) ÷ (${n2(f.well)} − ${n2(f.awg)}) = `), el("em", { textContent: pct(f.share) }))),
          el("div", { class: "mix", "aria-hidden": "true" }, el("i", { style: `width:${f.share * 100}%` }), el("i", { style: `width:${(1 - f.share) * 100}%` })),
          legend([["#38bfe0", `Fresh water: ${n0(f.need)} L/day`], ["#d89b2b", `Well water: ${n0(f.demand - f.need)} L/day`]]),
          table(["Farm", "Daily water (L)", "Fresh water share", "Ma Hawa (L)", "Well (L)"], selected.map((x, i) => tr([x.label, n0(x.demand), pct(x.share), n0(x.need), n0(x.demand - x.need)], { "aria-selected": String(i === state.farm) }))),
          el("p", { class: "note", textContent: "The 3 dS/m target in the samples is a prototype screening value. A real target depends on the crop, soil and drainage." }));
      },
      guide: () => {
        const f = state.run.farms.selected[state.farm];
        return {
          say: "The more fresh water you add, the less salty the mix gets. The calculator uses the salt level and amount of each water.",
          found: f ? `For ${f.label}, ${pct(f.share)} of its water would need to come from Ma Hawa: ${n0(f.need)} L a day.` : "No farms to calculate.",
          careful: "These daily water amounts and well tests are examples. A real farm needs its own readings and a goal suited to its crops.",
        };
      },
      questions: [
        ["Why so much clean water?", () => "The wells are very salty compared with the target, so most of the mix has to be clean to bring it down."],
        ["What is Ma Hawa?", () => "A UAE maker of atmospheric water generators: machines that condense drinking water out of the air."],
      ],
    },
    {
      short: "Share water", title: "See what happens when fresh water runs out",
      plain: "Move the slider to try more or fewer machines. This browser demo gives water to the first farm on the list, then the next. Farms may get only part of what they need.",
      flow: ["Farms, their water needs and number of machines", "Share the fresh water in list order", "Who receives water in this example"],
      draw(root) {
        const { selected } = state.run.farms;
        if (!selected.length) { root.append(el("p", { class: "note", textContent: "No farms to share water between." })); return; }
        const body = el("div", {});
        const update = () => {
          const plan = allocate(selected, state.units);
          label.textContent = `${state.units} Ma Hawa GEN-L machine(s) = up to ${n0(state.units * UNIT_L)} L a day`;
          body.replaceChildren(
            stats([[`${plan.met} / ${selected.length}`, "farms reach their target"], [n0(plan.given), "litres of clean water used"], [pct(plan.given / (plan.need || 1)), "of total need covered"], [`${n0(plan.given * WH_PER_L / 1000)} kWh`, "energy per day"]]),
            table(["#", "Farm", "Needs L", "Gets L", "Mix dS/m", "Result"], plan.rows.map((r, i) => tr([i + 1, r.label, n0(r.need), n0(r.given), n2(r.mix), el("span", { class: `tag ${r.status === "meets target" ? "full" : r.status === "partial" ? "part" : ""}`, textContent: r.status })]))));
        };
        const label = el("span", {});
        const slider = el("input", { type: "range", min: "0", max: String(state.maxUnits), step: "1", value: String(state.units), oninput: (e) => { state.units = Number(e.target.value); update(); } });
        root.append(el("label", { class: "supply" }, label, slider), body,
          el("p", { class: "note", textContent: "6,000 L/day and 350 Wh/L are datasheet figures for the largest unit. Output in dry desert air may be lower." }));
        update();
      },
      guide: () => {
        const plan = allocate(state.run.farms.selected, state.units);
        return {
          say: "The table shows what each farm asked for, how much it received, and whether the mix reached the example salt goal.",
          found: state.run.farms.selected.length ? `With ${state.units} machine(s), ${plan.met} of ${plan.rows.length} farms reach the target. Meeting every farm would take about ${state.maxUnits}.` : "No farms to share water between.",
          careful: "A real setup needs tests of how much water the machines make in Liwa and how much electricity they use.",
        };
      },
      questions: [
        ["Why not split it equally?", () => "A small amount for every farm could leave all of their mixes above the salt goal. This demo lets you see how serving farms in order changes that result."],
        ["Is this scalable?", () => "Not for whole fields at today’s energy use. It makes more sense for small, high-value uses such as nurseries and young palms."],
      ],
    },
    {
      short: "Review results", title: "Review the example and plan the field checks",
      plain: "Review which plots were flagged and how much water the demo could provide. Before changing how a farm waters its crops, confirm the water source and test the well and soil.",
      flow: ["The results from your sample", "Read who gets water and how much", "An example to check against field tests"],
      draw(root) {
        const { selected } = state.run.farms;
        const plan = allocate(selected, state.units);
        root.append(el("div", { class: "chain" },
          ...[[n0(state.run.farmland), "farm pixels screened"], [n0(state.run.high), "marked high risk"], [selected.length, "farms shortlisted"], [plan.met, "farms fully supplied"], [n0(plan.given), "L of groundwater replaced per day"]].map(([v, t]) => el("div", {}, el("b", { textContent: v }), document.createTextNode(t)))));
        root.append(el("p", { class: "note", textContent: "The demo assumes the farm uses the same total litres each day. Every litre from Ma Hawa replaces a litre from the well in this example." }));
        const download = () => {
          const quote = (v) => `"${String(v).replace(/^([=+\-@])/, "'$1").replaceAll('"', '""')}"`;
          const lines = [["priority", "plot_id", "farm", "risk_pixels", "ma_hawa_l_per_day", "mix_ecw_ds_m", "status"],
            ...plan.rows.map((r, i) => [i + 1, r.id, r.label, r.high, Math.round(r.given), r.mix.toFixed(2), r.status])];
          const link = el("a", { href: URL.createObjectURL(new Blob([lines.map((l) => l.map(quote).join(",")).join("\n")], { type: "text/csv" })), download: "sabkhaguard-water-plan.csv" });
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        };
        root.append(el("div", { class: "links" },
          el("a", { href: "index.html#journey", textContent: "Watch the water travel in 3D →" }),
          el("a", { href: "index.html#map", textContent: "See Liwa on the 3D map →" }),
          el("button", { type: "button", textContent: "Download this plan (CSV)", onclick: download, disabled: !selected.length })));
      },
      guide: () => ({
        say: "That is the whole idea: see stress from space, find the farms with salty water, work out the mix, and send clean water where it matters first.",
        found: `This run went from ${n0(state.image.width * state.image.height)} pixels to ${state.run.farms.selected.length} farms to visit.`,
        careful: "Before anyone changes how they irrigate: confirm the water source, test the well, and sample the soil.",
      }),
      questions: [
        ["What makes this useful?", () => "Testing every farm is slow. This narrows thousands of map squares down to a short list to visit first."],
        ["What is still missing?", () => "Current soil samples, real well tests, true farm water demand, and measured AWG output in Liwa."],
      ],
    },
  ];

  const previews = new Map();
  async function preview(key, canvas) {
    try {
      if (!previews.has(key)) previews.set(key, fetch(`samples/${key}.tif`).then((r) => r.arrayBuffer()).then((b) => readImage(b, `${key}.tif`)));
      const image = await previews.get(key);
      const drawn = raster(image, trueColour(image));
      canvas.getContext("2d").drawImage(drawn, 0, 0, canvas.width, canvas.height);
    } catch { /* The card still works without a thumbnail. */ }
  }

  // ---------- guide ----------
  let pending = [];
  let agentOnline = false;
  let guideRevision = 0;
  function say(title, text, you = false) {
    const message = el("div", { class: you ? "msg you" : "msg" }, title ? el("strong", { textContent: title }) : null, document.createTextNode(text));
    $("chat").append(message);
    $("chat").scrollTop = you ? $("chat").scrollHeight : message.offsetTop - $("chat").offsetTop - 8;
    return message;
  }
  function narrate(phase) {
    guideRevision += 1;
    pending.forEach(clearTimeout);
    const text = phase.guide();
    $("chat").replaceChildren();
    const parts = [["What’s happening", text.say], ["What I found", text.found], ["Be careful", text.careful]];
    pending = parts.map(([title, body], i) => setTimeout(() => { say(title, body); if (i < 2) $("chat").scrollTop = 0; }, calm ? 0 : i * 700));
    $("chips").replaceChildren(...phase.questions.map(([question, answer]) => el("button", {
      type: "button", textContent: question,
      onclick: () => { stopAuto(); say("", question, true); say("", answer()); },
    })));
  }

  function setAgentStatus(stateName, text) {
    const status = $("pipeline-agent-status");
    status.classList.remove("online", "offline");
    status.classList.add(stateName);
    status.querySelector("span").textContent = text;
  }

  async function checkAgent() {
    try {
      agentOnline = await agent.health();
    } catch (_error) {
      agentOnline = false;
    }
    setAgentStatus(agentOnline ? "online" : "offline", agentOnline ? "Live AI answers on" : "Built-in answers");
  }

  async function askLiveAgent(question) {
    const clean = String(question || "").trim();
    const button = $("pipeline-agent-form").querySelector("button");
    if (!clean || button.disabled) return;
    const revision = guideRevision;
    const phase = PHASES[state.phase];
    say("You", clean, true);
    // Built-in answer first, using this run's numbers, so the box always replies.
    const farm = state.run?.farms.selected[state.farm];
    const extra = state.run ? [`In your run: ${n0(state.run.high)} high-risk pixels, ${state.run.farms.selected.length} farms near them, and ${state.units} machine(s) in the sharing step.`] : [];
    const local = window.sabkhaLocalGuide.answer(clean, { blend: farm && { well: farm.well, target: farm.target, awg: farm.awg, demand: farm.demand }, extra });
    local.lines.forEach((line, i) => say(i ? "" : "Built-in answer", line));
    if (!agent?.configured) return;
    button.disabled = true;
    if (!agentOnline) await checkAgent();
    if (revision !== guideRevision || !agentOnline) {
      button.disabled = false;
      return;
    }
    const prompt = [
      `Visitor question: ${clean.slice(0, 300)}`,
      `Browser walkthrough phase: ${phase.short}.`,
      "You can access the saved allocation plan only. The browser demo uses a separate priority-first calculation and its current results and uploads are local to the browser. Keep saved-plan quantities separate."
    ].join("\n");
    const waiting = say("Thinking", "The AI is looking up the example water plan. The first answer can take up to a minute.");
    try {
      const reply = await agent.ask(prompt);
      setAgentStatus("online", "Live AI answers on");
      if (revision === guideRevision) {
        say("Live AI answer", reply);
        if ($("pipeline-agent-question").value.trim() === clean) $("pipeline-agent-question").value = "";
      }
    } catch (error) {
      if (error.status === 429) {
        if (revision === guideRevision) {
say("Busy", "The AI is busy with another question. The built-in answer is above. Ask again in a few seconds.");
        }
        return;
      }
      if (revision === guideRevision) {
        say("No answer", error.name === "AbortError" ? "The AI took too long. The built-in answer above still applies." : "The AI couldn't answer that question. The built-in answer above still applies.");
      }
      setAgentStatus("offline", "Built-in answers");
      agentOnline = false;
    } finally {
      waiting.remove();
      button.disabled = false;
    }
  }

  // ---------- navigation ----------
  function show(index, speak = true) {
    clearInterval(timer);
    state.phase = index;
    const phase = PHASES[index];
    $("phase-count").textContent = `Step ${index + 1} of ${PHASES.length}`;
    $("phase-title").textContent = phase.title;
    $("phase-plain").textContent = phase.plain;
    const [input, process, output] = phase.flow;
    $("flow").replaceChildren(...[["What we start with", input, ""], ["What we do", process, "process"], ["What we get", output, ""]].flatMap(([title, text, kind], i) => [
      i ? el("span", { textContent: "→", "aria-hidden": "true" }) : null,
      el("div", { class: kind }, el("strong", { textContent: title }), document.createTextNode(text)),
    ]).filter(Boolean));
    const content = $("content");
    content.replaceChildren();
    phase.draw(content);
    [...$("rail").children].forEach((button, i) => {
      button.setAttribute("aria-current", String(i === index));
      button.classList.toggle("done", state.done && i < index);
      button.disabled = i > 0 && !state.done;
    });
    $("back").disabled = index === 0;
    $("next").disabled = !state.done || index === PHASES.length - 1;
    $("auto").disabled = !state.done;
    // Re-narrate when the phase changes, or when the intro's message becomes stale.
    if (speak || index === 0) narrate(phase);
  }

  function stopAuto() {
    clearInterval(autoTimer);
    autoTimer = null;
    $("auto").textContent = "Auto-play";
    $("auto").setAttribute("aria-pressed", "false");
  }

  PHASES.forEach((phase, i) => $("rail").append(el("button", { type: "button", onclick: () => { stopAuto(); show(i); } }, el("b", { textContent: String(i + 1) }), document.createTextNode(phase.short))));
  $("back").addEventListener("click", () => { stopAuto(); show(state.phase - 1); });
  $("next").addEventListener("click", () => { stopAuto(); show(state.phase + 1); });
  $("auto").addEventListener("click", () => {
    if (autoTimer) { stopAuto(); return; }
    if (state.phase === PHASES.length - 1) show(1);
    $("auto").textContent = "Pause";
    $("auto").setAttribute("aria-pressed", "true");
    autoTimer = setInterval(() => { if (state.phase < PHASES.length - 1) show(state.phase + 1); else stopAuto(); }, 12000);
  });
  $("pipeline-agent-form").addEventListener("submit", (event) => {
    event.preventDefault();
    stopAuto();
    askLiveAgent($("pipeline-agent-question").value);
  });

  show(0);
  $("pipeline-agent-form").querySelector("button").disabled = false;
  if (agent?.configured) {
    $("pipeline-guide-note").textContent = "The guide explains the step you are on, using the sample you picked.";
    checkAgent();
  } else {
    setAgentStatus("offline", "Built-in answers");
  }
})();
