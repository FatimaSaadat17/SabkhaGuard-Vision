// A date without a time is a calendar day in the visitor's time zone.
export function localDay(now, offset = 0) {
  const day = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + offset));
  return day.toISOString().slice(0, 10);
}

export function reminder(action, day, now, lang = "en") {
  const arabic = lang === "ar";
  const titles = arabic ? {
    dates: "السؤال عن طلب تمور ليوا مجدداً",
    walk: "السؤال عن جولة في مزارع ليوا",
  } : {
    dates: "Ask about ordering Liwa dates again",
    walk: "Ask about a guided farm walk in Liwa",
  };
  const date = new Date(day);
  if (!Object.hasOwn(titles, action) || !/^\d{4}-\d\d-\d\d$/.test(day) ||
      !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== day || day < localDay(now)) {
    throw new RangeError("Choose today or a future date.");
  }
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SabkhaGuard//Liwa Farm Pass//EN",
    "BEGIN:VEVENT", "UID:" + action + "-" + day + "@sabkha-guard-vision.vercel.app",
    "DTSTAMP:" + stamp, "DTSTART;VALUE=DATE:" + day.replaceAll("-", ""),
    "SUMMARY:" + titles[action], "TRANSP:TRANSPARENT",
    arabic ? "DESCRIPTION:تذكير شخصي فقط. لم يتم حجز أو طلب." : "DESCRIPTION:Personal reminder only. No booking or order was made.",
    "URL:https://sabkha-guard-vision.vercel.app/" + (arabic ? "?lang=ar" : "") + "#tab-community",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
