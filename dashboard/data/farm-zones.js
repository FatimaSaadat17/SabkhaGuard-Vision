// Six high-risk 60 m map cells around the FRM5 (plot 341792) coordinate, January-March 2026 composite
// (data release liwa-data-v1, data/raw/liwa-stac-2026.tif). NDVI = (B8-B4)/(B8+B4), SI1 = sqrt(B2*B4).
// The parcel boundary is not in the repo, so treating these six cells as the farm is an assumption.
window.sabkhaZones = [
  { id: 1, col: 1, row: 0, ndvi: 0.294, si1: 0.1415 },
  { id: 2, col: 0, row: 1, ndvi: 0.137, si1: 0.2174 },
  { id: 3, col: 1, row: 1, ndvi: 0.207, si1: 0.1487 },
  { id: 4, col: 0, row: 2, ndvi: 0.188, si1: 0.1610 },
  { id: 5, col: 1, row: 2, ndvi: 0.166, si1: 0.1419 },
  { id: 6, col: 2, row: 2, ndvi: 0.199, si1: 0.0954 },
];
