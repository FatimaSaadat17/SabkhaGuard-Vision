# SabkhaGuard Vision

**Which Liwa farms should we test for salt first, and where would a limited supply of fresh water help most?**

**[Judges’ guide · Watch the demo, inspect the data flow and verify the results](JUDGES.md)**

[Open the live demo](https://sabkha-guard-vision.vercel.app/) · [Take the 60-second tour](https://sabkha-guard-vision.vercel.app/tour.html) · [العربية](https://sabkha-guard-vision.vercel.app/?lang=ar)

## The problem

In Liwa, Al Dhafra, salty well water can leave salt around crop roots as it evaporates. That makes it harder for plants to take up water. Heavy rain brings a different risk when runoff carries soil and fertilizer off the farm.

Growers and irrigation crews need to decide where to test, where to fix leaks and when a fresher irrigation mix could justify its cost.

## How it works

SabkhaGuard uses a U-Net image model to flag signs of stress in 60 × 60 metre squares across ten winters of Sentinel-2 imagery (January–March, 2017–2026). Comparing those flags with a historical groundwater salinity map from the Environment Agency – Abu Dhabi (EAD) gives crews **25 plots to visit first**.

Growers can compare three options on each plot. They can repair a leak, blend well water with fresh water that Ma Hawa machines collect from the air, or do both. The planner fills the smallest freshwater requests first so more plots can reach their example salt targets.

## Try it in your browser

No account, installation or API key required. Choose **English** or **العربية** in the header.

1. [Run the model](https://sabkha-guard-vision.vercel.app/how-it-works.html) on a sample farm, then open [the shortlist](https://sabkha-guard-vision.vercel.app/#farms).
2. [Explore FRM5, plot 341792](https://sabkha-guard-vision.vercel.app/#study-341792). Slide from 2017 to 2026. The plot became less green. What would you check before blaming salt?
3. [Follow the water in 3D](https://sabkha-guard-vision.vercel.app/#allocation). Try a dry spell, a humid day and heavy rain. Change the machine count and **Cost settings**. Ask the guide to explain the mix.
4. [Open Farm plan](https://sabkha-guard-vision.vercel.app/#farm-plan) and choose **Heavy rain** to compare runoff on bare soil and protected ground.

## What the evidence shows

| Question | Result |
| --- | --- |
| How well did the model match the historical soil map? | It found **2 of 3 high-risk squares** and matched **81 of 82** labels. Always guessing low would match **79 of 82** and miss all three high-risk squares. We used these same squares to select the model. [Compare predictions](https://sabkha-guard-vision.vercel.app/#project-evidence) |
| Has salt been confirmed on these farms? | **0 of 25 plots** have all three field checks recorded. The maps cannot confirm today's salt levels or which well a grower uses. |
| How far does the water go? | At the [Ma Hawa GEN-L reference rating](https://connect.mahawa.ae/api/v1/public/machines/gen-l/documents/specification), ten machines could supply 33,000 litres a day. The default plan allocates 30,902.49 litres, enough for **3 of 25 plots** to reach their targets. |

**The default estimate is AED 128.94 per 1,000 litres of machine water**, including electricity, equipment and upkeep. Well readings, water demand, targets and prices are examples. Growers would need local quotes to compare machine water with leak repair or improved drip scheduling.

## What we learned from two testers

- An **environmental science student** wanted soil and water tests before anyone acted on the map. The [visit worksheet](dashboard/data/field-verification-template.csv) asks crews to confirm the irrigation source, test the well and collect a soil sample for the lab.
- An **agricultural engineering student** saw that the machines could serve only a few plots and asked for alternatives. Plot explorer now compares leak repair and blending side by side.

## Next step in Liwa

In the [proposed field pilot](docs/liwa-weather-pilot.md), crews would meter well use in comparable irrigation zones, an agronomist would set crop limits and a lab would test water and soil. The trial would measure costs, pumping, crop condition, root-zone salt and runoff. Farm savings and environmental benefits remain unverified.

<details>
<summary>Run locally and inspect the data</summary>

The one-season and ten-season models gave identical predictions on the 82 evaluation squares. A field pilot would need an independent test. The winter imagery leaves summer irrigation demand unobserved.

To run the demo locally, use Git and Python 3. We tested it with Python 3.12.

```bash
git clone https://github.com/FatimaSaadat17/SabkhaGuard-Vision.git
cd SabkhaGuard-Vision/dashboard
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [the local dashboard](http://127.0.0.1:8000/). If `python3` points to an older installation, use `python3.12` if installed. On Windows, replace `python3` with `py`. The static server supports the maps, calculator, 3D walkthrough and built-in guide. Live AI replies require the hosted API.

To run the tests, use `node --test tests/*.test.mjs` from the repository root with Node.js 22. No npm installation is required.

[Data and sources](data/README.md) · [Reproduce the plot comparison](docs/plot-study.md) · [Technical guide](docs/technical-guide.md) · [Pilot log](dashboard/data/liwa-weather-pilot-log.csv)

</details>
