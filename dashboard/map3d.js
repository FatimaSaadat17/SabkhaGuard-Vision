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
  let wantedLayer = "unet";
  const listeners = { select: () => {}, tour: () => {} };

  const collection = (features) => ({ type: "FeatureCollection", features });
  const zones = () => collection(geo.highRiskZones.map((rings) => ({ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: rings } })));
  const points = () => collection(plots.map((p) => ({ type: "Feature", properties: { id: p.id, rank: p.rank }, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })));
  // Top-5 farms get a raised surface on their flagged squares only, so nothing spills outside the mapped
  // area. It is highest at the farm and lower for a lower rank. Height shows rank, not measured salt.
  const SPLIT = 6;      // each 60 m square is cut into 6 x 6 tiles so the surface slopes smoothly
  const REACH = 220;    // only squares this close to a farm, in metres
  function pillars() {
    const [topLeft, topRight, , bottomLeft] = geo.corners;
    const width = (topRight[0] - topLeft[0]) / 2256;   // one square of the 2256 x 1111 model grid
    const height = (topLeft[1] - bottomLeft[1]) / 1111;
    const tiles = new Map();
    plots.filter((p) => p.rank <= 5).forEach((plot) => {
      const east = 111320 * Math.cos(plot.lat * Math.PI / 180);
      const away = (lon, lat) => Math.hypot((lon - plot.lon) * east, (lat - plot.lat) * 111320);
      const peak = 150 - (plot.rank - 1) * 22;
      geo.highRiskCells.filter(([lon, lat]) => away(lon, lat) <= REACH).forEach(([lon, lat]) => {
        for (let i = 0; i < SPLIT; i += 1) {
          for (let j = 0; j < SPLIT; j += 1) {
            const west = lon - width / 2 + (i * width) / SPLIT;
            const south = lat - height / 2 + (j * height) / SPLIT;
            const rise = peak * Math.exp(-(away(west + width / SPLIT / 2, south + height / SPLIT / 2) ** 2) / (2 * 110 ** 2));
            const key = `${lon},${lat},${i},${j}`;
            if (rise > (tiles.get(key)?.rise ?? 0)) tiles.set(key, { west, south, rise });
          }
        }
      });
    });
    return collection([...tiles.values()].map(({ west, south, rise }) => {
      const east = west + width / SPLIT;
      const north = south + height / SPLIT;
      return { type: "Feature", properties: { height: rise }, geometry: { type: "Polygon", coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]] } };
    }));
  }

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
        ...["coverage", "unet", "ndvi"].map((id) => ({ id, type: "raster", source: id, layout: { visibility: "none" }, paint: { "raster-opacity": 0.65, "raster-resampling": "nearest" } })),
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
    map.addSource("pillars", { type: "geojson", data: pillars(), tolerance: 0 });
    map.addSource("points", { type: "geojson", data: points() });
    // Draped vector shapes stay sharp at any zoom: soft fill, outer glow, bright edge.
    const round = { "line-join": "miter" };
    map.addLayer({ id: "zone-fill", type: "fill", source: "zones", paint: { "fill-color": "#ff2d2d", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 10, 0.85, 14, 0.38] } });
    // Red edge when zoomed out so the small squares can be seen; a pale crisp edge up close.
    map.addLayer({ id: "zone-edge", type: "line", source: "zones", layout: round, paint: { "line-color": ["interpolate", ["linear"], ["zoom"], 12, "#e0142c", 14, "#fff1e8"], "line-width": ["interpolate", ["linear"], ["zoom"], 10, 2, 13, 1.2, 15, 2.2] } });
    map.addLayer({ id: "pillars", type: "fill-extrusion", source: "pillars", paint: { "fill-extrusion-color": ["interpolate", ["linear"], ["get", "height"], 0, "#ffd27a", 60, "#ff8a3a", 150, "#d7192f"], "fill-extrusion-height": ["get", "height"], "fill-extrusion-opacity": 0.85 } });
    map.addLayer({ id: "dots", type: "circle", source: "points", paint: { "circle-color": "#082b22", "circle-radius": 5, "circle-stroke-color": "#d8ff6d", "circle-stroke-width": 2 } });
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
    main.once("style.load", () => {
      addRisk(main);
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
    hero, explorer, setPlots, setLayer, select, home, topDown,
    toggleTour: () => (tourTimer === null ? startTour() : stopTour()),
    on: (name, handler) => { listeners[name] = handler; },
  };
})();
