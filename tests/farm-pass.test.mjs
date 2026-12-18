import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { localDay, reminder } from "../dashboard/farm-pass.mjs";

const now = new Date(2026, 11, 18, 0, 15);

test("the farm pass uses the local day across a year boundary", () => {
  assert.equal(localDay(now), "2026-12-18");
  assert.equal(localDay(now, 30), "2027-01-17");
});

test("both pass choices create one transparent calendar day with no booking", async () => {
  const tag = await readFile(new URL("../dashboard/assets/farm-tag.svg", import.meta.url), "utf8");
  const link = "https://sabkha-guard-vision.vercel.app/#tab-community";
  assert.ok(tag.includes(link));
  for (const [action, title] of [["walk", /guided farm walk/], ["dates", /ordering Liwa dates/]]) {
    const file = reminder(action, "2027-01-17", now);
    assert.equal(file.split("BEGIN:VEVENT").length, 2);
    assert.match(file, title);
    assert.ok(file.includes("DTSTART;VALUE=DATE:20270117\r\n"));
    assert.ok(file.includes("TRANSP:TRANSPARENT\r\n"));
    assert.ok(file.includes("URL:" + link + "\r\n"));
    assert.ok(file.endsWith("END:VCALENDAR\r\n"));
    assert.doesNotMatch(file, /ATTENDEE|ORGANIZER|REQUEST/);
    assert.ok(file.split("\r\n").every(line => Buffer.byteLength(line) <= 75));
  }
});

test("calendar text only uses known choices and valid dates", () => {
  for (const day of ["", "2026-12-17", "2027-02-30", "2027-01-17\r\nSUMMARY:Other"]) {
    assert.throws(() => reminder("walk", day, now), RangeError);
  }
  assert.throws(() => reminder("other", "2027-01-17", now), RangeError);
  assert.throws(() => reminder("toString", "2027-01-17", now), RangeError);
});
