// Figures on the homepage repeat those on the results and map pages. dashboard.js fills
// those in from the project data, so each copy follows its original instead of keeping
// a second set of numbers.
for (const copy of document.querySelectorAll('[data-copy]')) {
  const source = document.getElementById(copy.dataset.copy);
  if (!source) continue;
  const sync = () => {
    if (copy.textContent !== source.textContent) copy.textContent = source.textContent;
  };
  sync();
  new MutationObserver(sync).observe(source, { childList: true, characterData: true, subtree: true });
}
