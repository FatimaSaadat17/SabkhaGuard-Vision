# SabkhaGuard frontend handoff for Claude

Clone the merged redesign from `main` and make your changes on a new branch.

```bash
git clone --branch main https://github.com/FatimaSaadat17/SabkhaGuard-Vision.git
cd SabkhaGuard-Vision
git switch -c polish-allocation-demo
python3 -m http.server 8000 --bind 127.0.0.1
```

Open `http://127.0.0.1:8000/dashboard/`. The allocation demo is inside the 3D **Follow the water** section at `/dashboard/index.html#allocation`. The old `water-plan.html` page is retired and redirects there on Vercel. The live Vercel project loads static pages from `dashboard/` and runs the two routes in `api/` on the same origin. `GROQ_API_KEY` belongs in the Vercel project settings. The static preview can use the calculator, 3D scene and built-in guide with no key.

## Copy this brief into Claude

> Help polish the SabkhaGuard demo on my feature branch. Keep the existing redesign, animated 3D assets and plain-language copy. Start by running `node --test tests/*.test.mjs` and walking through the homepage guide and the Freshwater allocation page on desktop and at 390 px wide.
>
> Make the story easy to follow. Set how much Ma Hawa water is available, see how it is shared across the 25 shortlisted plots, select one plot and watch its allocated mix in 3D. In the 3D view, make it easy to see how many litres come from Ma Hawa and the well and whether the mix reaches the example salt target. Keep the current links, controls and fallback answers working.
>
> The pipeline agent and chatbot share Groq-hosted Qwen. The pipeline agent runs the selected scenario and suggests field checks. The chatbot responds conversationally and can explain the selected plot. Use `water-allocation.mjs` for every allocation number. Preserve the 65% mapped-risk and 35% blending-need weights and the per-plot cap. The water readings, daily demand and targets are mock. The U-Net and historical EAD overlap support screening, with current field measurements still needed. Keep the labels that make these limits clear.
>
> Work on your feature branch and send me the diff and a short test summary so I can review it before merging.

## Where to make changes

- `dashboard/index.html`, `site.css`, `experience.js` and `local-guide.js` contain the redesigned homepage and the guide drawer. The built-in guide uses the fallback your frontend branch introduced.
- `dashboard/journey3d.js` holds the "Follow the water" scene. Its second mode (`setMode("alloc")`) adds the shared supply, the 25 plot tiles, the moving arrows and the labels. `allocation-story.mjs` turns the optimizer plan into the panel text and 3D labels, so everything reads one plan. `allocation-ui.js` owns the fleet form, plot picker, **Run pipeline agent**, the 25-row table and the CSV. It also sets `window.sabkhaAllocationState` so the guide drawer answers about the same plot and scenario. `water3d.js` still renders the calculator diorama; its `sabkha:allocation` listener is no longer fired by anything.
- `dashboard/water-allocation.mjs` is the shared optimizer. The 3D view and CSV read its output. `dashboard/data/allocation-farms.json` can be regenerated with `python3 tools/build_allocation_inputs.py`.
- `api/guide.mjs` serves the chatbot. `api/allocation-plan.mjs` serves the pipeline review. `server/groq.mjs` shares the provider connection.

## Check the handoff

- Ask “Hi” on the homepage. On Vercel with the key configured, the reply is marked **Live AI answer**. In the static preview, the built-in answer stays visible.
- Open `#allocation`, keep plot `341792` selected, then set machines to zero and to a positive value. Confirm the 3D labels, selected plot summary and table show the same allocated water. Ask the chatbot whether the blend reaches its target.
- Click **Run pipeline agent** on Vercel and look for **Qwen review complete**. Download the CSV and confirm it has all 25 plots.

## Weather scenarios (branch `weather-responsive-farm`)

- The switch **Explore weather scenarios** sits inside the 3D "Follow the water" section (share-across-25-plots view): Dry spell, Warm humid day, After heavy rain, all for the selected plot (default 341792).
- `dashboard/weather-model.mjs` is a layer on top of the optimizer. It keeps a daily rain-tank ledger (storm counted once on day 1, irrigation resumes day 2) and passes stored rain to `calculateWaterPlan(..., {prefilled})`, so the optimizer still produces every litre. Rain maths: 1 mm on 1 m2 = 1 L.
- `dashboard/weather-story.mjs` builds all text, labels, checklist, benefits and scorecard from one result, so the panel, 3D labels and table agree.
- `journey3d.js` adds the shed roof, rain tank, separate pooling area, per-mode palette, rain and intake droplets. `journey-gate.js` loads it, or `journey-text.js` when WebGL is missing.
- `/api/guide` and `/api/allocation-plan` accept `weather` and recompute the numbers server-side. Built-in fallbacks work without `GROQ_API_KEY`.
- Rain, roof, tank, low-area share and humid output are illustrative. Field data still needed: rainfall, tank meter readings, real Ma Hawa output in Liwa, well salinity, drainage and soil EC before and after storms.
