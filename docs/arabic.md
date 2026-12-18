# Arabic (RTL) support

The site stays English in the HTML. `dashboard/i18n.js` translates it in the browser, and the language toggle in the header switches it. The choice is saved in `localStorage["sabkha-lang"]` and can be forced with `?lang=ar` or `?lang=en`.

## How it works
- `i18n.js` walks text nodes and the `alt`, `aria-label`, `placeholder` and `title` attributes and swaps them using the dictionary in `i18n-ar.js`. A `MutationObserver` handles text that JavaScript builds later (farm list, water story, step captions).
- Dictionary keys are the English text with every number replaced by `{}`. Arabic values reuse the numbers in order with `{}`, or by position with `{2}`. Text with no entry stays English.
- Strings are tried whole first, then split on ` · `, then by sentence.
- RTL layout uses the generated `*.rtl.css` files. `i18n.js` enables them and disables the `data-ltr` sheets in Arabic mode.
- Canvas, maps, 3D scenes and range sliders stay `direction: ltr` (see `i18n.css`).
- The AI guide gets `lang` in its request. `api/guide.mjs` then asks the model to answer in Modern Standard Arabic.

## Adding or changing a string
1. Add `"English text with {} for numbers": "النص العربي"` to `dashboard/i18n-ar.js`.
2. Run `node --test tests/i18n.test.mjs`. It checks that every string the weather story can produce has a translation.

## Regenerating the RTL stylesheets
After editing any of `site`, `site-weather`, `farm-plan`, `theme`, `study` or `studio` `.css`:

    npx rtlcss dashboard/site.css dashboard/site.rtl.css

(repeat for each file). A new stylesheet needs a `data-ltr` link and a `data-rtl` companion link in `index.html`.

## Not translated
`how-it-works.html`, the 3D and canvas labels, farm and community names, and the deeper evidence, runoff demo, model audit and sources sections stay English. The local keyword fallback of the AI guide also answers in English.
