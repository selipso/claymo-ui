import assert from "node:assert/strict";
import { test } from "node:test";
import { dayOf, formatDay, formatDayRange, isoOf } from "./calendar-dates.ts";
import { parseDay, parseDayRange } from "./calendar-parse.ts";

// A Wednesday.
const today = dayOf("2026-07-08")!;
const day = (text: string, locale = "en-US", from = today) => {
  const found = parseDay(text, locale, from);
  return found === undefined ? undefined : isoOf(found);
};
const range = (text: string, locale = "en-US", from = today) =>
  parseDayRange(text, locale, from)?.map(isoOf).join("/");

test("English dates, words and offsets", () => {
  const cases: Record<string, string> = {
    "2026-07-06": "2026-07-06",
    "7/6/2026": "2026-07-06",
    "7/6/26": "2026-07-06",
    "7/6": "2026-07-06",
    "25/12/2026": "2026-12-25",
    "20260706": "2026-07-06",
    "Jul 6, 2026": "2026-07-06",
    "Monday, July 6, 2026": "2026-07-06",
    "6 july": "2026-07-06",
    "July 6th": "2026-07-06",
    "the 6th of sept": "2026-09-06",
    today: "2026-07-08",
    " Tomorrow ": "2026-07-09",
    yesterday: "2026-07-07",
    wednesday: "2026-07-08",
    fri: "2026-07-10",
    "on Friday": "2026-07-10",
    "next friday": "2026-07-10",
    "next wednesday": "2026-07-15",
    "last wednesday": "2026-07-01",
    "last friday": "2026-07-03",
    "in 3 days": "2026-07-11",
    "in 1 day": "2026-07-09",
    "in a week": "2026-07-15",
    "2 weeks ago": "2026-06-24",
    "next month": "2026-08-08",
    "+2w": "2026-07-22",
    "2w": "2026-07-22",
    "-3d": "2026-07-05",
    "+10": "2026-07-18",
    "feb 29": "2028-02-29",
  };
  for (const [text, expected] of Object.entries(cases)) assert.equal(day(text), expected, text);
});

test("text that is not a date stays undefined", () => {
  for (const text of [
    "",
    "soon",
    "2/30/2026",
    "13/13/2026",
    "july",
    "15",
    "2026",
    "friday monday",
    "july 6 party",
    "<b>",
  ])
    assert.equal(day(text), undefined, text);
});

test("the locale decides the order of day and month", () => {
  assert.equal(day("06/07/2026", "en-GB"), "2026-07-06");
  assert.equal(day("06/07/2026", "en-US"), "2026-06-07");
});

test("a date without a year moves to next year once it is long past", () => {
  const december = dayOf("2026-12-27")!;
  assert.equal(day("jan 5", "en", december), "2027-01-05");
  assert.equal(day("nov 20", "en", december), "2026-11-20");
});

test("German, Japanese and other languages use their own words", () => {
  const cases: [string, string, string][] = [
    ["de", "6.7.2026", "2026-07-06"],
    ["de", "06.07.", "2026-07-06"],
    ["de", "6. Juli 2026", "2026-07-06"],
    ["de", "3. März", "2027-03-03"],
    ["de", "morgen", "2026-07-09"],
    ["de", "übermorgen", "2026-07-10"],
    ["de", "Freitag", "2026-07-10"],
    ["de", "nächsten Mittwoch", "2026-07-15"],
    ["de", "letzten Freitag", "2026-07-03"],
    ["de", "in 3 Tagen", "2026-07-11"],
    ["de", "vor 2 Wochen", "2026-06-24"],
    ["de", "tomorrow", "2026-07-09"],
    ["ja", "2026/7/6", "2026-07-06"],
    ["ja", "2026年7月6日", "2026-07-06"],
    ["ja", "7月6日", "2026-07-06"],
    ["ja", "明日", "2026-07-09"],
    ["ja", "金曜日", "2026-07-10"],
    ["ja", "3日後", "2026-07-11"],
    ["fr", "vendredi prochain", "2026-07-10"],
    ["fr", "1 août 2026", "2026-08-01"],
    ["es", "6 de julio de 2026", "2026-07-06"],
    ["es", "mañana", "2026-07-09"],
    ["ru", "6 июля", "2026-07-06"],
    ["ar-EG", "٦ يوليو ٢٠٢٦", "2026-07-06"],
  ];
  for (const [locale, text, expected] of cases)
    assert.equal(day(text, locale), expected, `${locale}: ${text}`);
});

test("what a field shows can be read back, in every locale", () => {
  const start = dayOf("2026-07-06")!;
  for (const locale of [
    "en-US",
    "en-GB",
    "de",
    "ja",
    "fr",
    "es",
    "it",
    "nl",
    "pt-BR",
    "zh",
    "ko",
    "ru",
    "ar-EG",
    "tr",
    "pl",
  ]) {
    for (const style of ["field", "long", "full", "numeric"] as const)
      assert.equal(
        day(formatDay(start, style, locale), locale),
        "2026-07-06",
        `${locale} ${style}`,
      );
    for (const end of ["2026-07-10", "2026-08-02", "2027-01-03"])
      assert.equal(
        range(formatDayRange(start, dayOf(end)!, locale), locale),
        `2026-07-06/${end}`,
        `${locale} ${formatDayRange(start, dayOf(end)!, locale)}`,
      );
  }
});

test("ranges", () => {
  const cases: Record<string, string> = {
    "2026-07-06/2026-07-10": "2026-07-06/2026-07-10",
    "today - friday": "2026-07-08/2026-07-10",
    "today/+6d": "2026-07-08/2026-07-14",
    "Jul 10 to Jul 6": "2026-07-06/2026-07-10",
    "7/6-7/10": "2026-07-06/2026-07-10",
    "Dec 28 – Jan 3": "2026-12-28/2027-01-03",
    "Dec 28 – Jan 3, 2027": "2026-12-28/2027-01-03",
  };
  for (const [text, expected] of Object.entries(cases)) assert.equal(range(text), expected, text);
  assert.equal(range("6. bis 10. Juli", "de"), "2026-07-06/2026-07-10");
  assert.equal(range("today"), undefined);
  assert.equal(range("today to never"), undefined);
});

test("an impossible ISO date is not read as another date", () => {
  for (const text of ["2026-13-01", "2026/13/01", "20261301"])
    assert.equal(day(text), undefined, text);
  assert.equal(range("2026-13-01/2026-07-10"), undefined);
  // Without the year first, only one order makes sense.
  assert.equal(day("13/1/2026"), "2026-01-13");
});

test("February 29 without a year is always in a leap year", () => {
  assert.equal(day("feb 29", "en", dayOf("2028-02-10")!), "2028-02-29");
  assert.equal(day("feb 29", "en", dayOf("2028-07-01")!), "2032-02-29");
  assert.equal(day("feb 29", "en", dayOf("2096-12-01")!), "2104-02-29");
  assert.equal(day("feb 30"), undefined);
});
