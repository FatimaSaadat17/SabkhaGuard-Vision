# SabkhaGuard Vision

**[Open the live Vercel demo](https://sabkha-guard-vision.vercel.app/)**

SabkhaGuard Vision is a Ma Hawa Environment Award prototype for **Liwa growers and irrigation crews in Al Dhafra, Abu Dhabi**.

- **The problem.** Salty well water can leave salt around roots, making it harder for crops to take up water. After heavy rain, runoff can carry soil and fertilizer off the farm.
- **Where to start.** A U-Net model screens ten winters of Sentinel-2 images for signs of stress. Comparing the flags with a historical groundwater map gives crews **25 plots to check first**. So far, **0 of 25** have all three field checks.
- **What a grower can compare.** Try repairing a leak, changing drip timing or blending salty well water with fresh water from a Ma Hawa machine. The default example costs **AED 128.94 per 1,000 litres of machine water**. Compare that with local quotes before spending money.
- **What a pilot would measure.** Can growers reduce well pumping while keeping salt around roots in check? Can ground cover limit erosion and runoff after rain? The prototype has yet to demonstrate savings or environmental gains on a farm.

## Try the demo

Choose **العربية** or **English** in the header on any page. The site remembers your choice in this browser. Share a direct link in [Arabic](https://sabkha-guard-vision.vercel.app/?lang=ar) or [English](https://sabkha-guard-vision.vercel.app/?lang=en).

Start with **60s tour** on the island. Follow one plot over ten seasons, compare the AI with always guessing low and try sharing water. Use the arrows to skip chapters or pause to try the controls.

In **Plot explorer**, choose any of the 25 plots, slide through ten January–March seasons and download its satellite readings. Compare leak repair and freshwater blending with the same crop demand. The water readings and leakage rates are examples. [How to reproduce the results](docs/plot-study.md)

1. **Find farms to check.** See the 25 plots shortlisted by combining satellite predictions of possible crop or soil stress with a historical groundwater map from the Environment Agency – Abu Dhabi (EAD). [View the shortlist](https://sabkha-guard-vision.vercel.app/#farms)
2. **Follow one sample farm.** Run the U-Net model in your browser and see how a satellite image becomes a risk map and a water-mixing example. [Open the walkthrough](https://sabkha-guard-vision.vercel.app/how-it-works.html)
3. **Share limited fresh water.** Change the number of Ma Hawa machines and see the water each plot receives. Select a plot to watch the mix in 3D. **Run pipeline agent** explains the allocation and suggests field checks. [Open freshwater allocation](https://sabkha-guard-vision.vercel.app/#allocation)

In **Farm plan**, pick the **Dry spell**, **Humid days** or **Heavy rain** card to change the plan and the 3D walkthrough. **Ask the AI Guide** explains the water plan and field checks.

Under **Impact**, try the **Festival farm pass**. The printable date-box tag links to the public community demo. Visitors can save a personal calendar reminder to ask about dates or a farm walk. The prototype takes no orders, bookings or contact details.

**Farm plan** shows the actions before, during and after a trial. The [Liwa field pilot plan](docs/liwa-weather-pilot.md) covers the trial, measurements and criteria for expansion.

## What the results show

On a historical EAD soil map, in areas held back from training, the model flagged **two of the three high-risk squares**. It matched 81 of 82 squares overall, but always answering "low" would match 79, and the same squares were used to choose the model. Training on one season and ten seasons gave identical predictions on these 82 squares. The imagery and climate data cover January to March only, not the summer peak in irrigation demand. Field validation still requires a confirmed irrigation source, a current well-water test, and a lab soil sample for each shortlisted plot.

The water demo uses **mock well readings, irrigation demand and salt targets**. In the default scenario, ten machines supply 33,000 litres per day. The calculator fills whole plots, smallest need first, so three of the 25 reach their mock salt target and the rest get none. Reaching all 25 would take about 119 machines.

## Why not make all the water from air?

At 350 Wh per litre, water from air uses 350 kWh per cubic metre, against about [3.5 to 4.5 kWh for seawater reverse osmosis plants](https://www.frontiersin.org/articles/10.3389/frsc.2020.00009/pdf). At the example tariff of AED 0.30/kWh, electricity alone costs AED 105/m³ for water from air and AED 1.05–1.35/m³ for reverse osmosis.

The default plan allocates 30,902.49 of the 33,000 available litres per day. Assuming the machines stop after delivering that volume, the estimated cost is **AED 128.94/m³** including electricity, equipment and upkeep. Try **Cost settings** in the allocation demo to change the assumptions. A farm would need local measurements and quotes to compare options for a nursery or young palms.

## Start the dashboard

If you need a local copy, use Git, Python 3, and a browser.

```bash
git clone --branch main https://github.com/FatimaSaadat17/SabkhaGuard-Vision.git
cd SabkhaGuard-Vision
python3 -m http.server 8000 --bind 127.0.0.1
```

On Windows, use `py` in place of `python3`. If port 8000 is busy, use 3000 in the command and the browser address. The maps, calculator, 3D scene and built-in guide work locally. Use Vercel for live Qwen replies. [Open the local dashboard](http://127.0.0.1:8000/dashboard/)

## More detail

- [Dataset downloads and attribution](data/README.md)
- [Technical guide, model results and deployment](docs/technical-guide.md)
- [Arabic / RTL support: how it works and how to add strings](docs/arabic.md)
