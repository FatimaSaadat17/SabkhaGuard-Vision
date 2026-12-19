# SabkhaGuard Vision · Working MVP

**Where should a Liwa grower test for salt first, and would fixing a leak or blending water help more?** Salty irrigation can leave salt around roots. Heavy rain can carry soil and fertilizer off the farm. SabkhaGuard helps growers and irrigation crews in Al Dhafra choose a plot to inspect, then compare options before spending money.

[Open the live demo](https://sabkha-guard-vision.vercel.app/) · [العربية](https://sabkha-guard-vision.vercel.app/?lang=ar) · [60-second tour](https://sabkha-guard-vision.vercel.app/tour.html) · [Download the narrated walkthrough](https://raw.githubusercontent.com/FatimaSaadat17/SabkhaGuard-Vision/main/docs/media/sabkhaguard-demo.mp4) (4:57, 15 MB, English captions)

[![Frame at 02:05 showing the shared tank and three green plots that reach their example salt target. Open the interactive water planner.](docs/media/allocation.jpg)](https://sabkha-guard-vision.vercel.app/#allocation)

**Hardware status.** This is a software MVP. The recording shows the working website. The machines, tanks and water flows are 3D simulations. We use [Ma Hawa GEN-L specifications](https://connect.mahawa.ae/api/v1/public/machines/gen-l/documents/specification) for output and energy. We have no connected equipment, installation footage or measured production in Liwa.

## Try it with one plot

**One minute to judge?** Open [FRM5](https://sabkha-guard-vision.vercel.app/#study-341792), move the year slider, then [share ten machines](https://sabkha-guard-vision.vercel.app/#allocation). Only three plots can reach their example target. The table follows the recording from the start.

| Video | Try this | What to look for |
| --- | --- | --- |
| 00:24 | [Choose Mahdar Latir](https://sabkha-guard-vision.vercel.app/how-it-works.html), press **Run the analysis** and go to step 4. | Your browser runs the U-Net image model. It flags **95 squares** in this sample. Each covers 60 × 60 metres. |
| 00:33 | [Compare Always low and 10 years](https://sabkha-guard-vision.vercel.app/#project-evidence). | The model found **2 of 3** high-risk squares and matched **81 of 82** historical map labels. Always guessing low matched **79 of 82** and missed all three. |
| 00:50 | [Open the first of 25 plots](https://sabkha-guard-vision.vercel.app/#farms), then [slide FRM5 from 2017 to 2026](https://sabkha-guard-vision.vercel.app/#study-341792). | The same six squares became less green on average. Salt is one possible explanation. Check the water source, well and soil before acting. |
| 01:19 | [Compare repair and blending](https://sabkha-guard-vision.vercel.app/#study-341792). Try four machines, then [change the well salinity](https://sabkha-guard-vision.vercel.app/#blend). | Repair lowers pumping. Blending lowers salt concentration. Four machines could reach the example target while still delivering 12,500 L/day. |
| 01:48 | [Follow the water](https://sabkha-guard-vision.vercel.app/#allocation) through **Generate → Share → Mix → Check**. | Ten machines at reference output supply 33,000 L/day. The planner assigns 30,902.49 L to **3 of 25** plots. The remainder cannot fill another request. |
| 02:09 | Select **Dry spell**. Set **Assumed losses avoided** to 10%, then return to 0%. | If those losses were confirmed, the daily volume for FRM5 would fall from 12,500 to 11,250 L. |
| 02:43 | Select **Warm, humid day**. Compare **Reference** and **Published maximum**. | The number reaching target changes from 3 to 5. The maximum is an upper bound. Switch back to **Reference**. |
| 03:17 | Select **After heavy rain**. Move from day 1 to day 2. Then try **Heavy rain** in [Farm plan](https://sabkha-guard-vision.vercel.app/#farm-plan). | Irrigation pauses on storm day. The example tank holds 2,500 L and overflows by 1,500 L. Compare bare soil with ground cover. Only tested roof water could enter the blend. |
| 04:11 | [Reopen the default planner](https://sabkha-guard-vision.vercel.app/#allocation). Change **Cost settings**, then try **Run pipeline agent** and **Ask the AI Guide about this plot**. | The starting cost is **AED 128.94 per m³ of machine water**. The guide explains the calculation. The recording shows the built-in answer. |

## What is real?

- **Historical data.** Ten January–March seasons of Sentinel-2 imagery (2017–2026), Environment Agency – Abu Dhabi (EAD) soil classes and its 2017 groundwater map support the screening. The [25 mapped parcels](dashboard/data/candidate-plots.csv) are candidates for visits. A groundwater band cannot identify a farm's irrigation source.
- **Model evidence.** The [82 evaluation squares](dashboard/data/model-review.json) were geographically separated from training but also used to select the model. One and ten seasons produced identical predictions on these squares. The score measures agreement with an older soil map. Current soil salinity remains unknown.
- **Live software.** Image processing, the plot slider, water allocation, costs and CSV exports work in the browser. The hosted [guide](api/guide.mjs) and [pipeline agent](api/allocation-plan.mjs) can use Qwen via Groq. **Live AI answer** and **Qwen review complete** identify generated responses. Built-in explanations remain available if the service is unavailable. Code computes the litres and costs.
- **Simulated inputs.** Well and machine water readings, crop targets, demand, leaks, weather, runoff and equipment prices are examples. The animations illustrate processes. No crop, biodiversity or financial gains have been measured.
- **Field evidence.** **0 of 25** plots have all three [visit checks](dashboard/data/field-verification-template.csv) recorded. [Two students tested the website](https://sabkha-guard-vision.vercel.app/#field-feedback). The environmental science student asked for field verification. The agricultural engineering student asked to compare alternatives. The visit sheet and repair comparison address those requests. Grower testing and a local partnership are still pending.

## How the data fits together

```mermaid
flowchart TD
    A["Ten winters of satellite imagery"] --> C["Python U-Net training and 2026 screening"]
    B["Historical EAD soil labels"] --> C
    C --> D["Saved 60 m risk map"]
    C --> E["Weights and three sample images"]
    E --> F["Run U-Net in the browser"]
    D --> G["25 plots ranked for field checks"]
    H["Groundwater map and parcel boundaries"] --> G
    G --> I["Plot history and visit sheet"]
    G --> J["Water planner by plot ID"]
    K["Example water inputs, weather and machine ratings"] --> J
    J --> L["3D allocation, costs and CSV"]
    J --> M["Optional AI explanation"]
    classDef observed fill:#e5f3e9,stroke:#43805d,color:#123c2b
    classDef example fill:#fff0d6,stroke:#ba812d,color:#603700
    classDef tool fill:#e3f2fa,stroke:#457c95,color:#123c4c
    class A,B,H observed
    class K example
    class C,D,E,F,G,I,J,L,M tool
```

The [browser demo](dashboard/pipeline.js) runs the [trained model](dashboard/unet-core.js) in a [worker](dashboard/unet-worker.js) on 128 × 128 pixel patches. It checks within 100 m of sample points. Rows marked `DEMO` are invented locations.

The [regional screen](sabkhaguard/groundwater.py) uses parcel boundaries. A plot qualifies when a flagged square has its centre inside the parcel and in a historical groundwater band starting at 4,000 mg/L of dissolved solids or higher.

Follow **plot ID 341792** across the files.

| File | Structure and meaning |
| --- | --- |
| [Shortlist](dashboard/data/candidate-plots.csv) | One row per `plot_id`. Rank uses the number of overlapping squares, then their share of the plot's modeled squares. |
| [Plot history](dashboard/data/plot-seasons.json) | `plots["341792"].seasons` follows the shared `years` array. Each record contains mean greenness (NDVI), valid cell count and a 15 × 15 local grid. |
| [Water scenarios](dashboard/data/allocation-farms.json) | `farms[].id` links to the plot. `dataStatus` is `mock`. Demand is in L/day. Water salinity uses electrical conductivity (ECw) in dS/m. |

## What we built and why it matters

[EAD uses remote sensing in soil monitoring](https://www.ead.gov.ae/en/Media-Centre/News/Soil-Quality-Monitoring-Programme) and [ADAFSA offers an irrigation calculator](https://adafsa.gov.ae/en/Pages/irrigationcalculator.aspx). Our contribution is connecting a specific plot's screening evidence to two decisions a crew can test.

**1. Would a repair pay for itself?** In [Plot explorer](https://sabkha-guard-vision.vercel.app/#study-341792), scroll to **What would one year cost?** We added this comparison after filming. Enter a repair quote and download the four options as CSV.

- The [plot budget](dashboard/plot-budget.mjs) holds crop delivery constant. Fixing a 10% well-line leak on FRM5 would avoid **506.94 m³ of pumping per year**. Pump electricity savings alone would cover **AED 11.41** of a repair bill.
- The example assumes 365 days, 0.5 kWh/m³ for pumping ([AGEDI Water–Energy Nexus, Annex B, p. 76](https://leap.sei.org/documents/TechnicalReportUAEWaterEnergyNexus.pdf#page=76)) and a [2025 agricultural tariff of AED 0.045/kWh](https://www.addc.ae/en-US/business/Documents/2025%20Tariff%20%28English%29.pdf#page=6). Actual pump use depends on well depth.

**2. Who can reach the salt target with a shared fleet?** For a target between the two source readings, the [planner](dashboard/water-allocation.mjs) uses

```text
fresh litres = daily demand × (well ECw − target ECw) / (well ECw − fresh ECw)
```

The [weather scenario](dashboard/weather-model.mjs) can credit suitable stored rain first. The planner fills the smallest remaining requests first to maximize the number of complete blends. Mapped risk and freshwater share break ties. Larger requests can go unserved.

The fleet example uses separate assumptions of AED 0.30/kWh, 350 Wh/L, AED 150,000 per machine over ten years and AED 12,000 annual upkeep per machine. Electricity plus daily equipment and upkeep costs are divided by **machine water actually allocated**. This excludes well pumping and distribution.

## Run and verify

From the repository root, serve the site with Python 3. This example uses Python 3.12. Substitute `python3` or `py` for your installation. No build, account or API key is needed.

```bash
python3.12 -m http.server 8000 --bind 127.0.0.1 --directory dashboard
```

Open [localhost](http://127.0.0.1:8000/). The static server uses built-in explanations. For hosted AI, see [Vercel configuration](docs/technical-guide.md#set-up-the-freshwater-allocation-agent).

In a second terminal at the repository root, use Node.js 22.

```bash
node --test tests/judges.test.mjs
node --test tests/*.test.mjs
```

The [focused tests](tests/judges.test.mjs) check that all three browser class maps match the saved Python results pixel for pixel, both calculators reproduce [FAO Example 5](https://www.fao.org/4/t0234e/t0234e03.htm) to rounding, and a separate calculation confirms the allocation across 302 fleet scenarios. These are software checks by the project team. Independent field validation is the next step.

[Source data and training files](data/README.md) · [Reproduce the plot analysis](docs/plot-study.md) · [Proposed Liwa pilot](docs/liwa-weather-pilot.md)
