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
  let heroMap = null;
  let wantedLayer = "coverage";
  const listeners = { select: () => {}, tour: () => {} };

  const collection = (features) => ({ type: "FeatureCollection", features });
  const zones = () => collection(geo.highRiskZones.map((rings) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: rings } })));
  const flagged = () => collection(geo.highRiskCells.map((cell) => ({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: cell } })));

  function style() {
    const image = (name, type = "png") => ({ type: "image", url: `assets/geo/${name}.${type}`, coordinates: geo.corners });
    return {
      version: 8,
      sources: {
        local: image("satellite", "webp"),
        esri: { type: "raster", tiles: [ESRI], tileSize: 256, maxzoom: 18, attribution: "Imagery © Esri, Maxar, Earthstar Geographics" },
        dem: { type: "raster-dem", tiles: [DEM], tileSize: 256, maxzoom: 13, encoding: "terrarium", attribution: "Terrain: Mapzen / AWS Open Data" },
        shade: { type: "raster-dem", tiles: [DEM], tileSize: 256, maxzoom: 13, encoding: "terrarium" },
        coverage: image("coverage"), unet: image("unet"), ndvi: image("ndvi"),
      },
      layers: [
        { id: "bg", type: "background", paint: { "background-color": "#c98a55" } },
        { id: "local", type: "raster", source: "local" },
        { id: "esri", type: "raster", source: "esri" },
        { id: "hillshade", type: "hillshade", source: "shade", paint: { "hillshade-exaggeration": 0.35, "hillshade-shadow-color": "#3d2410" } },
        ...["coverage", "unet", "ndvi"].map((id) => ({ id, type: "raster", source: id, layout: { visibility: "none" }, paint: { "raster-opacity": 0.85, "raster-resampling": "nearest" } })),
      ],
      sky: { "sky-color": "#0b2b3a", "horizon-color": "#f2b880", "fog-color": "#d9a574", "sky-horizon-blend": 0.6, "horizon-fog-blend": 0.6, "fog-ground-blend": 0.75, "atmosphere-blend": 0.8 },
    };
  }

  function create(container, options) {
    const map = new maplibregl.Map({ container, style: style(), maxPitch: 80, attributionControl: { compact: true }, canvasContextAttributes: { antialias: true }, ...options });
    map.once("style.load", () => map.setTerrain({ source: "dem", exaggeration: 1.8 }));
    return map;
  }

  // AI flags: a heat surface when zoomed out that resolves into the exact 60 m squares up close.
  function addFlags(map) {
    map.addSource("flag-points", { type: "geojson", data: flagged() });
    map.addSource("zones", { type: "geojson", data: zones(), tolerance: 0 });
    map.addLayer({ id: "flag-heat", type: "heatmap", source: "flag-points", maxzoom: 15, paint: {
      "heatmap-radius": ["interpolate", ["exponential", 2], ["zoom"], 10, 12, 14, 46],
      "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 10, 0.9, 14, 1.6],
      "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(255,80,40,0)", 0.15, "rgba(255,170,60,0.45)", 0.45, "rgba(255,90,45,0.8)", 1, "rgba(255,30,60,0.95)"],
      "heatmap-opacity": ["interpolate", ["linear"], ["zoom"], 12.5, 1, 14.5, 0],
    } });
    map.addLayer({ id: "zone-fill", type: "fill", source: "zones", paint: { "fill-color": "#ff2d2d", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 11.5, 0.15, 13.5, 0.6] } });
    map.addLayer({ id: "zone-edge", type: "line", source: "zones", paint: { "line-color": "#fff1e8", "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.4, 15, 2], "line-opacity": ["interpolate", ["linear"], ["zoom"], 11, 0.3, 13.5, 1] } });
  }

  // Farm pins. Pins that would overlap merge into one bubble; clicking it zooms in until they separate.
  function addPins(map, interactive) {
    let markers = [];
    const draw = () => {
      markers.forEach((marker) => marker.remove());
      const groups = [];
      plots.forEach((plot) => {
        const at = map.project([plot.lon, plot.lat]);
        const group = groups.find((item) => Math.hypot(item.at.x - at.x, item.at.y - at.y) < 34);
        if (group) group.plots.push(plot);
        else groups.push({ at, plots: [plot] });
      });
      markers = groups.map(({ plots: members }) => {
        const [first] = members;
        const many = members.length > 1;
        const pin = document.createElement(interactive ? "button" : "span");
        pin.className = many ? "farm-pin farm-pin-group" : "farm-pin";
        pin.textContent = many ? members.length : first.rank;
        const label = many ? `${members.length} farms, including rank ${first.rank}. Zoom in.` : `Farm ${first.number}, rank ${first.rank}. ${Math.round(first.overlap)}% flagged.`;
        if (interactive) {
          pin.type = "button";
          pin.title = label;
          pin.setAttribute("aria-label", label);
          pin.addEventListener("click", (event) => {
            event.stopPropagation();
            stopTour();
            if (!many) { select(first.id); return; }
            const bounds = new maplibregl.LngLatBounds();
            members.forEach((plot) => bounds.extend([plot.lon, plot.lat]));
            map.fitBounds(bounds, { padding: 110, maxZoom: 15.5, pitch: map.getPitch(), bearing: map.getBearing(), duration: calm ? 0 : 1400 });
          });
        }
        const lon = members.reduce((sum, plot) => sum + plot.lon, 0) / members.length;
        const lat = members.reduce((sum, plot) => sum + plot.lat, 0) / members.length;
        return new maplibregl.Marker({ element: pin }).setLngLat([lon, lat]).addTo(map);
      });
    };
    draw();
    map.on("moveend", draw);
    map.once("idle", draw);
    map.redrawPins = draw;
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
      addFlags(map);
      addPins(map, false);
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
  function explorer(container) {
    main = create(container, { ...HOME, cooperativeGestures: true });
    main.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    main.addControl(new maplibregl.FullscreenControl(), "top-right");
    main.addControl(new maplibregl.ScaleControl(), "bottom-right");
    main.once("style.load", () => {
      addFlags(main);
      addPins(main, true);
      ready = true;
      setLayer(wantedLayer);
    });
    main.on("mousemove", (event) => {
      const readout = document.getElementById("map-coordinate");
      readout.textContent = `${event.lngLat.lat.toFixed(4)}° N  ${event.lngLat.lng.toFixed(4)}° E`;
    });
    ["mousedown", "touchstart", "wheel"].forEach((name) => main.on(name, stopTour));
  }

  function setPlots(records) {
    plots = records.filter((p) => Number.isFinite(p.lon) && Number.isFinite(p.lat));
    [heroMap, main].forEach((map) => map?.redrawPins?.());
  }

  // Each view shows only its own data. The AI view also mutes the photo so the flags stand out.
  function setLayer(layer) {
    wantedLayer = layer;
    if (!ready) return;
    const show = (id, on) => main.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    show("coverage", layer === "coverage");
    show("ndvi", layer === "ndvi");
    show("unet", false);
    ["flag-heat", "zone-fill", "zone-edge"].forEach((id) => show(id, layer === "unet"));
    ["local", "esri"].forEach((id) => {
      main.setPaintProperty(id, "raster-saturation", layer === "unet" ? -0.85 : 0);
      main.setPaintProperty(id, "raster-brightness-max", layer === "unet" ? 0.7 : 1);
    });
  }

  function setOpacity(value) {
    if (ready) ["coverage", "ndvi"].forEach((id) => main.setPaintProperty(id, "raster-opacity", value));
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
    hero, explorer, setPlots, setLayer, setOpacity, select, home, topDown,
    toggleTour: () => (tourTimer === null ? startTour() : stopTour()),
    on: (name, handler) => { listeners[name] = handler; },
  };
})();
