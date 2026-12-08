"use strict";

// Per-zone water plan used by the farm walkthrough. Pure functions, no DOM.
// Every hydraulic figure is a typical drip-irrigation assumption, not a measurement of any farm.
(() => {
  const ASSUMED = {
    palmsPerZone: 56,        // 8 m x 8 m spacing on a 0.36 ha cell
    drippersPerPalm: 4,
    dripperLph: 8,           // pressure-compensating, rated about 1.0 to 4.0 bar
    pumpBar: 2.5,
    filterLossBar: 0.3,      // 120 mesh disc filter
    valveLossBar: 0.2,
    lateralLossBar: 0.2,
    mainDiameterM: 0.04,     // inside diameter, HDPE
    hazenC: 150,
    pumpEfficiency: 0.5,
    salinitySwing: 0.25,     // saltiest-looking zone gets a 25% stricter mix target
  };

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

  function plan(zones, inputs) {
    const { well, target, awg, demand } = inputs;
    const ndviTotal = zones.reduce((sum, z) => sum + z.ndvi, 0);
    const siMean = zones.reduce((sum, z) => sum + z.si1, 0) / zones.length;
    const siSpread = Math.max(...zones.map((z) => Math.abs(z.si1 - siMean))) || 1;
    const flowLph = ASSUMED.palmsPerZone * ASSUMED.drippersPerPalm * ASSUMED.dripperLph;
    const flow = flowLph / 3.6e6; // m3/s

    const rows = zones.map((zone) => {
      const litres = demand * zone.ndvi / ndviTotal;
      const zoneTarget = target * (1 - ASSUMED.salinitySwing * (zone.si1 - siMean) / siSpread);
      const share = well > awg ? clamp((well - zoneTarget) / (well - awg), 0, 1) : 0;
      const mainLengthM = 40 + 60 * (zone.row + zone.col);
      // Hazen-Williams head loss in metres, converted to bar.
      const headM = 10.67 * mainLengthM * flow ** 1.852 / (ASSUMED.hazenC ** 1.852 * ASSUMED.mainDiameterM ** 4.87);
      const mainLossBar = headM * 0.0981;
      const valveBar = ASSUMED.pumpBar - ASSUMED.filterLossBar - mainLossBar;
      return {
        ...zone, litres, share,
        fresh: litres * share,
        ground: litres * (1 - share),
        mixEc: share * awg + (1 - share) * well,
        minutes: litres / flowLph * 60,
        perPalm: litres / ASSUMED.palmsPerZone,
        mainLengthM, mainLossBar, valveBar,
        dripperBar: valveBar - ASSUMED.valveLossBar - ASSUMED.lateralLossBar,
      };
    });

    const sum = (key) => rows.reduce((total, row) => total + row[key], 0);
    return {
      rows, flowLph,
      fresh: sum("fresh"), ground: sum("ground"), minutes: sum("minutes"),
      pumpKw: flow * ASSUMED.pumpBar * 1e5 / ASSUMED.pumpEfficiency / 1000,
    };
  }

  window.sabkhaAllocation = { plan, ASSUMED };
})();
