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

import { localDay, reminder } from "./farm-pass.mjs";

const date = document.getElementById("pass-date");
date.min = localDay(new Date());
date.value = localDay(new Date(), 30);
document.getElementById("pass-form").addEventListener("submit", event => {
  event.preventDefault();
  const message = document.getElementById("pass-status");
  const action = document.getElementById("pass-action").value;
  try {
    const file = new Blob([reminder(action, date.value, new Date(), document.documentElement.lang)], { type: "text/calendar;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "liwa-" + action + "-" + date.value + ".ics";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    message.textContent = "Open the .ics file to add the reminder to your calendar. No order or booking was sent.";
  } catch (error) {
    message.textContent = error.message;
  }
});
