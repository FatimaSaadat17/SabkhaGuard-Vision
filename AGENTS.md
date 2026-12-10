# Handoff notes for Codex and other coding agents

Read this before editing. It exists so work on the `frontend-redesign` branch can be merged cleanly with the work Fatima is doing on `main`.

## Branch rules
- Commit to `frontend-redesign` only. Do not commit to `main` or `frontend`.
- `main` already contains everything up to commit `7a8d595` (the redesign). Fatima merges this branch into `main`; do not merge it yourself.
- Before starting, run `git fetch origin` and `git merge origin/main` into this branch, so it carries whatever Fatima has added on `main`.
- Add one line to the changelog at the bottom of this file in every commit.

## What this branch adds on top of `main`
- `dashboard/local-guide.js`: answers typed questions on the device (about 20 topics), using the current example's numbers. Exposed as `window.sabkhaLocalGuide.answer(question, { blend, extra })`.
- `dashboard/agent-client.js`: adds the `?agent=<https url>` override (stored in `localStorage` under `sabkhaguardAgentOverride`; `?agent=reset` clears it) and a 15 second health-check cache.
- `dashboard/experience.js` (main-page guide drawer) and `dashboard/pipeline.js` (step-by-step page): a typed question shows the built-in answer first, then replaces it with the live Qwen reply if the gateway answers.
- `dashboard/index.html`, `dashboard/how-it-works.html`: script tags only. Order matters: `local-guide.js`, then `agent-client.js`, then the page script, all `defer`.

## Likely merge conflicts
- `experience.js` and `pipeline.js`: the `askAgent` and `askLiveAgent` functions and the status wording. Keep the built-in-answer-first flow and the plain wording from the redesign ("Built-in answers", "Live AI answers on").
- Script tags in the two HTML files. Bump the `?v=` query when a script changes, otherwise browsers serve the cached copy.

## Files at a glance (`dashboard/`)
- `index.html`, `site.css`, `site.js`: main page and the slide-out guide.
- `how-it-works.html`, `pipeline.js`, `pipeline.css`: 8-step walkthrough that runs the U-Net in the browser.
- `unet-core.js`, `unet-worker.js`, `data/model-weights.js`, `samples/`: the in-browser model and its sample inputs. Rebuild with `python3 tools/build_pipeline_assets.py <data root>`. Output must match PyTorch with 0 mismatched pixels.
- `map3d.js`, `water3d.js`, `journey3d.js`, `allocation.js`: MapLibre and Three.js scenes and the priority-first allocation.
- `tools/ollama_demo_gateway.py`, `vercel.json`: public demo gateway and hosting.

## Rules that keep the project honest
- The built-in guide is scripted text, not a language model. Never describe it as live AI. Only the Qwen reply is live AI.
- Sample well salinity, the 3 dS/m target and the 12,500 L/day demand are mock values. `DEMO` rows in `samples/*.csv` are made-up points. Keep that visible wherever they appear.
- The model output is a screening result against an old soil map, not a salinity measurement. Do not state accuracy without the "3 high-risk test squares" caveat.
- The gateway rejects questions over 1,000 characters. Keep prompts under that.
- Do not commit tunnel secrets, tokens or `.env` files.

## Known open issues
- The Ma Hawa business card assumes 4,800 L per machine per day, while the water calculator and walkthrough use up to 6,000 L (datasheet). Reconcile or explain.
- The business card ignores electricity (350 Wh per litre).
- The tunnel address in `agent-client.js` is temporary and probably dead. Use `?agent=` to test a new one.

## Checks before every commit
1. `node --check` on each changed `.js` file.
2. Serve `dashboard/` with `python3 -m http.server 8000` and open both pages. No console errors, no horizontal scroll at 390 px wide.
3. Walkthrough: run a sample through all 8 steps.
4. Guide: ask a question with the gateway off (built-in answer must appear) and with it on.

## Changelog (newest first)
- 2026-12-10: Guide always answers (built-in first, Qwen second), `?agent=` override, this file.
