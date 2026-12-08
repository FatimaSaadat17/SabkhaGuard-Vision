"use strict";

// 3D terrain maps (MapLibre GL). The local Sentinel-2 image sits underneath the online
// basemap, so the maps still show the study area if the tile servers are unreachable.
window.sabkhaMaps = (() => {
  const geo = window.liwaGeo;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
  const DEM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
  const HOME = { center: [53.755, 23.128], zoom: 11.7, pitch: 60, bearing: -14 };
  let main = null;
  let plots = [];
  let tourTimer = null;
  let ready = false;
  let wantedLayer = "coverage";
  const listeners = { select: () => {}, tour: () => {} };

  function circle([lon, lat], metres) {
    const ring = [];
    for (let i = 0; i <= 24; i += 1) {
      const a = (i / 24) * Math.PI * 2;
      const dy = (metres * Math.sin(a)) / 111320;
      const dx = (metres * Math.cos(a)) / (111320 * Math.cos(lat * Math.PI / 180));
      ring.push([lon + dx, lat + dy]);
    }
    return [ring];
  }

  const collection = (features) => ({ type: "FeatureCollection", features });
  const zones = () => collection(geo.highRiskZones.map((rings) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: rings } })));
  const points = () => collection(plots.map((p) => ({ type: "Feature", properties: { id: p.id, rank: p.rank }, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })));
  const pillars = () => collection(plots.map((p) => ({ type: "Feature", properties: { id: p.id, height: 35 * p.pixels }, geometry: { type: "Polygon", coordinates: circle([p.lon, p.lat], 9) } })));

  function style() {
    const image = (name, type = "png") => ({ type: "image", url: `assets/geo/${name}.${type}`, coordinates: geo.corners });
    return {
      version: 8,
      sources: {
        local: image("satellite", "webp"),
        esri: { type: "raster", tiles: [ESRI], tileSize: 256, maxzoom: 18, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" },
        dem: { type: "raster-dem", tiles: [DEM], tileSize: 256, maxzoom: 13, encoding: "terrarium", attribution: "Terrain: Mapzen / AWS Open Data" },
        coverage: image("coverage"), unet: image("unet"), ndvi: image("ndvi"),
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": "#c98a55" } },
        { id: "local", type: "raster", source: "local" },
        { id: "esri", type: "raster", source: "esri" },
        ...["coverage", "unet", "ndvi"].map((id) => ({ id, type: "raster", source: id, layout: { visibility: "none" }, paint: { "raster-opacity": 0.85, "raster-resampling": "nearest" } })),
      ],
      sky: { "sky-color": "#0b2b3a", "horizon-color": "#f2b880", "fog-color": "#d9a574", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.75, "atmosphere-blend": 0.8 },
    };
  }

  function create(container, options) {
    const map = new maplibregl.Map({ container, style: style(), maxPitch: 80, attributionControl: { compact: true }, canvasContextAttributes: { antialias: true }, ...options });
    map.once("style.load", () => map.setTerrain({ source: "dem", exaggeration: 2.2 }));
    return map;
  }

  function addRisk(map) {
    map.addSource("zones", { type: "geojson", data: zones(), tolerance: 0 });
    map.addSource("pillars", { type: "geojson", data: pillars() });
    map.addSource("points", { type: "geojson", data: points() });
    // Draped vector shapes stay sharp at any zoom: soft fill, outer glow, bright edge.
    const round = { "line-join": "miter" };
    map.addLayer({ id: "zone-fill", type: "fill", source: "zones", paint: { "fill-color": "#ff2d2d", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 10, 0.85, 14, 0.38] } });
    map.addLayer({ id: "zone-glow", type: "line", source: "zones", layout: round, paint: { "line-color": "#ff3b2f", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 5, 15, 14], "line-blur": ["interpolate", ["linear"], ["zoom"], 10, 2, 15, 10] } });
    map.addLayer({ id: "zone-edge", type: "line", source: "zones", layout: round, paint: { "line-color": "#fff1e8", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.6, 15, 2.2] } });
    map.addLayer({ id: "glow", type: "circle", source: "points", paint: { "circle-color": "#d8ff6d", "circle-blur": 1, "circle-radius": 16, "circle-opacity": 0.7 } });
    map.addLayer({ id: "pillars", type: "fill-extrusion", source: "pillars", paint: { "fill-extrusion-color": "#d8ff6d", "fill-extrusion-height": ["get", "height"], "fill-extrusion-opacity": 0.85 } });
    map.addLayer({ id: "dots", type: "circle", source: "points", paint: { "circle-color": "#082b22", "circle-radius": 5, "circle-stroke-color": "#d8ff6d", "circle-stroke-width": 2 } });
  }

  function pulse(map, visible) {
    if (calm) return;
    let last = 0;
    const frame = (time) => {
      if (visible() && time - last > 60 && map.getLayer("glow")) {
        const t = (time % 1800) / 1800;
        map.setPaintProperty("glow", "circle-radius", 8 + 24 * t);
        map.setPaintProperty("glow", "circle-opacity", 0.8 * (1 - t));
        last = time;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  function watch(element) {
    let seen = false;
    new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; }).observe(element);
    return () => seen && !document.hidden;
  }

  function hero(container) {
    const map = create(container, { center: [53.755, 23.125], zoom: 11.2, pitch: 68, bearing: 10, interactive: false });
    const visible = watch(container);
    map.once("style.load", () => {
      addRisk(map);
      pulse(map, visible);
      if (calm) return;
      let previous = performance.now();
      const orbit = (time) => {
        if (visible()) map.setBearing(map.getBearing() + Math.min(time - previous, 50) * 0.0022);
        previous = time;
        requestAnimationFrame(orbit);
      };
      requestAnimationFrame(orbit);
    });
    heroMap = map;
  }
  let heroMap = null;

  function explorer(container) {
    main = create(container, { ...HOME, cooperativeGestures: true });
    main.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    main.addControl(new maplibregl.FullscreenControl(), "top-right");
    main.addControl(new maplibregl.ScaleControl(), "bottom-right");
    const visible = watch(container);
    main.once("style.load", () => {
      addRisk(main);
      pulse(main, visible);
      ready = true;
      setLayer(wantedLayer);
      main.on("click", "dots", (event) => select(event.features[0].properties.id));
      main.on("mouseenter", "dots", () => { main.getCanvas().style.cursor = "pointer"; });
      main.on("mouseleave", "dots", () => { main.getCanvas().style.cursor = ""; });
    });
    main.on("mousemove", (event) => {
      const readout = document.getElementById("map-coordinate");
      readout.textContent = `${event.lngLat.lat.toFixed(4)}° N  ${event.lngLat.lng.toFixed(4)}° E`;
    });
    ["mousedown", "touchstart", "wheel"].forEach((name) => main.on(name, stopTour));
  }

  function setPlots(records) {
    plots = records.filter((p) => Number.isFinite(p.lon) && Number.isFinite(p.lat));
    [heroMap, main].forEach((map) => {
      map?.getSource("points")?.setData(points());
      map?.getSource("pillars")?.setData(pillars());
    });
  }

  function setLayer(layer) {
    wantedLayer = layer;
    if (!ready) return;
    ["coverage", "unet", "ndvi"].forEach((id) => main.setLayoutProperty(id, "visibility", id === layer ? "visible" : "none"));
  }

  function setOpacity(value) {
    if (ready) ["coverage", "unet", "ndvi"].forEach((id) => main.setPaintProperty(id, "raster-opacity", value));
  }

  function setExaggeration(value) {
    if (ready) main.setTerrain({ source: "dem", exaggeration: value });
  }

  function flyTo(plot, bearing = -30) {
    main.flyTo({ center: [plot.lon, plot.lat], zoom: 14.6, pitch: 66, bearing, duration: calm ? 0 : 3200, essential: true });
  }

  function select(id) {
    stopTour();
    const plot = plots.find((p) => p.id === String(id));
    if (!plot || !main) return;
    flyTo(plot);
    listeners.select(plot);
  }

  function startTour() {
    if (!main || !plots.length) return;
    let index = 0;
    const next = () => {
      const plot = plots[index % Math.min(plots.length, 5)];
      flyTo(plot, -40 + index * 55);
      listeners.select(plot);
      index += 1;
      tourTimer = setTimeout(next, 5200);
    };
    next();
    listeners.tour(true);
  }

  function stopTour() {
    if (tourTimer === null) return;
    clearTimeout(tourTimer);
    tourTimer = null;
    main.stop();
    listeners.tour(false);
  }

  function home() {
    stopTour();
    main?.flyTo({ ...HOME, duration: calm ? 0 : 2000 });
    listeners.select(null);
  }

  function topDown() {
    stopTour();
    main?.easeTo({ pitch: main.getPitch() > 10 ? 0 : 62, bearing: 0, duration: calm ? 0 : 900 });
  }

  return {
    hero, explorer, setPlots, setLayer, setOpacity, setExaggeration, select, home, topDown,
    toggleTour: () => (tourTimer === null ? startTour() : stopTour()),
    on: (name, handler) => { listeners[name] = handler; },
  };
})();
