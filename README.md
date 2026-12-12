# SabkhaGuard Vision

**[Open the live Vercel demo](https://sabkha-guard-vision.vercel.app/)**

SabkhaGuard is a Ma Hawa Environment Award prototype for farms in Liwa, Abu Dhabi. Salty irrigation water can leave salt in the soil and make it harder for crops to take up water. The project helps farmers decide where to test first and shows how freshwater made from air could supplement irrigation.

## Try the demo

1. **Find farms to check.** See the 25 plots shortlisted by combining satellite predictions of possible crop or soil stress with a historical groundwater map from the Environment Agency – Abu Dhabi (EAD). [View the shortlist](https://sabkha-guard-vision.vercel.app/#farms)
2. **Follow one sample farm.** Run the U-Net model in your browser and see how a satellite image becomes a risk map and a water-mixing example. [Open the walkthrough](https://sabkha-guard-vision.vercel.app/how-it-works.html)
3. **Share limited fresh water.** Change the number of Ma Hawa machines and see the water each plot receives. Select a plot to watch the mix in 3D. **Run pipeline agent** explains the allocation and suggests field checks. [Open freshwater allocation](https://sabkha-guard-vision.vercel.app/#allocation)

Use the **Weather demo** slider in the header to switch the whole site between Dry, Humid and Rainy. Open **3D demo** to try the selected scenario. **Ask the AI Guide** explains the water plan and field checks.

Open **Farm plan** to see the actions before, during and after each weather scenario. In **Rainy**, play the side-by-side storm to see how soil cover and a buffer can change erosion and the risk of algal growth. The [Liwa field pilot plan](docs/liwa-weather-pilot.md) covers the trial, measurements and criteria for expansion.

## What the results show

The model matched **81 of 82 squares** on a historical EAD soil map in areas held back from training. It flagged **two of the three high-risk squares**. Field validation still requires a confirmed irrigation source, a current well-water test, and a lab soil sample for each shortlisted plot.

The water demo uses **mock well readings, irrigation demand and salt targets**. In the default scenario, ten machines supply 33,000 litres per day and the example blends still fall short of their salt targets. The calculator shows how that limited supply could be shared.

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
