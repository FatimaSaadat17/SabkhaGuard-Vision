# Checking the Liwa results

## What a judge can reproduce

1. Open **Plot explorer** and select 341792. Its mean greenness (NDVI) was 0.531 in January–March 2017 and 0.181 in the same season in 2026. Compare the regional line, then download the CSV. Plot 332972 is an example with higher greenness in 2026 than in 2017.
2. In **Across the shortlist**, compare the first three seasons with the last three. The mean fell on 17 plots and rose on eight. The shortlist comes from the 2026 model, which itself uses NDVI. Selection can bias this result. Eight plots have just one modeled square each. Do not extrapolate to all farms or infer that salt caused the changes.
3. On 341792, vary well-line losses and machine count in the mock comparison. With 10% leakage and one reference machine, well-only pumping is about 13,889 L/day. Repair plus blending brings that down to 9,200 L/day for the same 12,500 L/day delivered. The blend is still about 12.65 dS/m, above the example 3 dS/m target. Four machines could meet that target under the stated assumptions.
4. Under **Our tech → Model results**, compare always predicting low against one, three and ten training seasons. The one- and ten-season models have identical predictions on these 82 squares. The three-season model adds one false alarm. These comparisons use the same split used to choose the model. They do not measure current soil salinity on farms.

## Rebuild the two research files

Use the [dataset guide](../data/README.md) for the Liwa stacks, training results and EAD sources. Run the [groundwater screen](technical-guide.md#step-2--groundwater-salinity-and-candidate-plots) if its outputs are missing. From the repository root with the project requirements installed, run

```bash
python -m sabkhaguard.plot_study
python -m sabkhaguard.validation_audit
node --test tests/*.test.mjs
```

The website ships both derived files. No Python, new imagery downloads or API keys are needed to view them.

- **plot-seasons.json** contains each parcel outline, 15 × 15 local greenness grids and means for the same modeled square centres each year. The local map includes neighbouring land. Grid values are thousandths of NDVI. Plot means are computed before rounding and stored to four decimals. The green line uses all modeled centres inside the parcel. The regional median uses 20,915 agricultural cells with valid red and near-infrared readings for every season. This fixed geography does not prove that a parcel grew the same crop in each year.
- **model-review.json** contains the historical reference labels and paired binary predictions in matching order. Zero means low and one means high. The audit reads the withheld pixel coordinates from the training archive, checks for shared polygons and spatial separation, samples each saved U-Net raster again and compares counts against the training report. It does not retrain or tune the model. A fresh evaluation should lock the model and thresholds first and recruit independent plots, including unflagged controls and areas with moderate salinity.
- **Area accounting** uses 60 m squares. One square represents 0.36 ha. The regional overlap is 187 squares (67.32 ha). Of those, 60 have centres within the shortlisted parcels (21.6 ha). These are grid estimates. Exact affected acreage and the source of water on each farm remain unknown.

## Why separate leakage and blending?

A leak ahead of the mixing tank increases pumping without changing the salt concentration of the remaining well water. Repair eliminates that assumed loss. The prototype computes gross pumping as delivered well water divided by one minus the loss fraction. It keeps crop delivery constant. It does not reduce root-zone leaching needs or price repairs.

The model caps the fresh contribution at the blend requirement and available production. Energy uses the [Ma Hawa GEN-L reference point](https://connect.mahawa.ae/api/v1/public/machines/gen-l/documents/specification) of 3,300 L/day and 350 Wh/L at 26.6°C and 60% humidity. This assumes output can be curtailed and excludes pump and delivery energy. Measure production, power, water quality and costs on site before selecting equipment.

- [USGS vegetation index guide](https://www.usgs.gov/landsat-missions/landsat-normalized-difference-vegetation-index) explains greenness from the red and near-infrared bands. We use Sentinel-2 B4 and B8.
- [Liwa groundwater study](https://www.mdpi.com/2073-4441/12/10/2816) reports sampling 41 wells in March 2018. The published study is regional context. The actual screening overlay uses [EAD's historical layer](https://edp.ead.ae/server/rest/services/Enviroportal/Groundwater/MapServer/2).
- [FAO irrigation maintenance](https://www.fao.org/4/a1336e/a1336e20.pdf) describes leak checks. The demo's 10% loss is illustrative.
- [FAO water quality guidelines](https://www.fao.org/4/t0234e/T0234E01.htm) describe general restrictions. The example target is not a prescription. A [UAE Lulu palm study](https://www.sciencedirect.com/science/article/pii/S0378377418307017) highlights the importance of seasonal demand and salinity management.
