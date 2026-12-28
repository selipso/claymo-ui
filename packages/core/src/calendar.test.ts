import assert from "node:assert/strict";
import { test } from "node:test";
import {
  firstWeekday,
  monthMatrix,
  readMoment,
  regionFirstWeekday,
  shiftMonths,
  wallTime,
  zonedTime,
} from "./calendar-dates.ts";
import {
  addDays,
  addMonths,
  calendarHtml,
  calendarState,
  chooseDay,
  datePickerHtml,
  dayForKey,
  dayOf,
  dayRules,
  eventCalendarHtml,
  eventDayHtml,
  findConflicts,
  findSlots,
  focusDay,
  isoOf,
  layoutWeek,
  placeEvents,
  readTypedDate,
  slotPickerHtml,
  type CalendarEvent,
  type CalendarOptions,
  type SlotPerson,
} from "./calendar.ts";

const day = (iso: string) => dayOf(iso)!;
const month = (iso: string, start: number) =>
  monthMatrix(day(iso), start).map((week) => week.map(isoOf));
const evil = '<img src=x onerror="alert(1)">';

test("only real calendar dates are dates", () => {
  for (const text of ["2026-02-30", "2026-13-01", "2026-7-6", "2026-07-06T10:00", "", null])
    assert.equal(dayOf(text), undefined, String(text));
  assert.equal(isoOf(day("2028-02-29")), "2028-02-29");
  assert.throws(() => addDays("soon", 1), /YYYY-MM-DD/);
});

test("months clamp to their last day and years cross", () => {
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2027-12-31", 2), "2028-02-29");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(isoOf(shiftMonths(day("2028-02-29"), 12)), "2029-02-28");
});

test("the month matrix covers the month in whole weeks from any first weekday", () => {
  // February 2026 starts on a Sunday and has 28 days: four weeks exactly.
  assert.equal(month("2026-02-10", 0).length, 4);
  assert.deepEqual(month("2026-02-10", 1)[0], [
    "2026-01-26",
    "2026-01-27",
    "2026-01-28",
    "2026-01-29",
    "2026-01-30",
    "2026-01-31",
    "2026-02-01",
  ]);
  assert.equal(month("2026-08-01", 1).length, 6);
  for (const start of [0, 1, 6])
    for (const week of month("2026-03-29", start))
      assert.equal(new Date(week[0]!).getUTCDay(), start);
});

test("the locale decides the first weekday, with and without engine support", () => {
  assert.deepEqual(["en-US", "de", "ar-EG", "ja", "en-GB"].map(firstWeekday), [0, 1, 6, 0, 1]);
  assert.deepEqual(["US", "DE", "EG", "MV", "JP", ""].map(regionFirstWeekday), [0, 1, 6, 5, 0, 1]);
});

test("limits, taken dates and weekdays decide what can be chosen", () => {
  const rules = dayRules({
    min: "2026-07-02",
    max: "2026-07-30",
    disabledDates: ["2026-07-08"],
    disabledWeekdays: [0, 6],
  });
  const disabled = (iso: string) => rules.disabled(day(iso));
  assert.deepEqual(
    ["2026-07-01", "2026-07-02", "2026-07-04", "2026-07-08", "2026-07-30", "2026-07-31"].map(
      disabled,
    ),
    [true, false, true, true, false, true],
  );
  // Across a weekend is fine; across a taken date is not.
  assert.equal(rules.allows([day("2026-07-09"), day("2026-07-13")]), true);
  assert.equal(rules.allows([day("2026-07-07"), day("2026-07-09")]), false);
});

test("a range is chosen in either order and starts over at a taken day", () => {
  const options: CalendarOptions = { range: true, disabledDates: ["2026-07-15"] };
  const start = calendarState(options, day("2026-07-06"));
  const first = chooseDay(options, start, day("2026-07-10"));
  assert.equal(first.value, undefined);
  assert.equal(chooseDay(options, first.state, day("2026-07-08")).value, "2026-07-08/2026-07-10");
  assert.equal(chooseDay(options, first.state, day("2026-07-10")).value, "2026-07-10/2026-07-10");
  const beyond = chooseDay(options, first.state, day("2026-07-20"));
  assert.equal(beyond.value, undefined);
  assert.equal(beyond.state.anchor, day("2026-07-20"));
  // A taken day changes nothing.
  assert.equal(chooseDay(options, first.state, day("2026-07-15")).state.anchor, day("2026-07-10"));
});

test("keys move by day, week, month and year, mirrored in right-to-left text", () => {
  const from = day("2026-07-08");
  const to = (key: string, shiftKey = false, rtl = false) =>
    isoOf(dayForKey({ key, shiftKey }, from, 1, rtl)!);
  assert.equal(to("ArrowRight"), "2026-07-09");
  assert.equal(to("ArrowRight", false, true), "2026-07-07");
  assert.equal(to("ArrowUp"), "2026-07-01");
  assert.equal(to("Home"), "2026-07-06");
  assert.equal(to("End"), "2026-07-12");
  assert.equal(to("PageDown"), "2026-08-08");
  assert.equal(to("PageUp", true), "2025-07-08");
  assert.equal(dayForKey({ key: "a", shiftKey: false }, from, 1, false), undefined);
  const options = { max: "2026-07-10" };
  const state = focusDay(options, calendarState(options, from), day("2026-08-08"));
  assert.equal(isoOf(state.focused), "2026-07-10");
});

test("the grid has one tab stop, a full name per day and today's marker", () => {
  const options: CalendarOptions = { value: "2026-07-06", locale: "en", marks: ["2026-07-07"] };
  const markup = calendarHtml(options, calendarState(options, day("2026-07-08")));
  assert.equal(markup.match(/tabindex="0"/g)?.length, 1);
  assert.match(
    markup,
    /tabindex="0" data-date="2026-07-06" aria-label="Monday, July 6, 2026" aria-selected="true"/,
  );
  assert.match(markup, /aria-label="Tuesday, July 7, 2026, Marked"/);
  assert.match(markup, /data-date="2026-07-08"[^>]*aria-current="date"/);
});

test("typed dates respect the field's limits", () => {
  const today = day("2026-07-08");
  const options: CalendarOptions = { min: "2026-07-08", locale: "en" };
  assert.deepEqual(readTypedDate("next friday", options, today), {
    value: "2026-07-10",
    preview: "Friday, July 10, 2026",
  });
  assert.deepEqual(readTypedDate("yesterday", options, today), { problem: "dateUnavailable" });
  assert.deepEqual(readTypedDate("banana", options, today), { problem: "invalidDate" });
  assert.deepEqual(readTypedDate("  ", options, today), { value: null });
  assert.equal(
    readTypedDate("today/+6d", { range: true, locale: "en" }, today).value,
    "2026-07-08/2026-07-14",
  );
});

/* Time zones */

test("wall times survive clock changes", () => {
  const at = (iso: string, minutes: number, zone: string) =>
    new Date(zonedTime(day(iso), minutes, zone)).toISOString();
  // New York, March 8 2026: 02:00 jumps to 03:00.
  assert.equal(at("2026-03-08", 60, "America/New_York"), "2026-03-08T06:00:00.000Z");
  assert.equal(at("2026-03-08", 150, "America/New_York"), "2026-03-08T07:30:00.000Z");
  assert.equal(at("2026-03-08", 180, "America/New_York"), "2026-03-08T07:00:00.000Z");
  // November 1: 01:30 happens twice; the first one is meant.
  assert.equal(at("2026-11-01", 90, "America/New_York"), "2026-11-01T05:30:00.000Z");
  assert.equal(at("2026-07-06", 0, "Asia/Kolkata"), "2026-07-05T18:30:00.000Z");
  assert.equal(at("2026-07-06", 0, "Pacific/Kiritimati"), "2026-07-05T10:00:00.000Z");
  for (const zone of ["America/New_York", "Europe/Berlin", "Australia/Lord_Howe", "Asia/Tokyo"])
    for (const iso of ["2026-01-15", "2026-03-29", "2026-07-06", "2026-10-25"])
      assert.deepEqual(wallTime(zonedTime(day(iso), 600, zone), zone), {
        day: day(iso),
        minutes: 600,
      });
});

test("date-times with an offset move to the calendar's day", () => {
  const moment = readMoment("2026-07-06T23:30-04:00", "Europe/Berlin");
  assert.deepEqual([isoOf(moment.day), moment.minutes], ["2026-07-07", 330]);
  assert.equal(readMoment("2026-07-06T09:00", "Europe/Berlin", "America/New_York").minutes, 900);
  for (const text of ["tomorrow", "2026-07-06 10:00", "2026-02-30T10:00", "2026-07-06T25:00"])
    assert.throws(() => readMoment(text, "UTC"), RangeError, text);
});

/* Events */

const event = (id: string, start: string, end?: string, more: Partial<CalendarEvent> = {}) => ({
  id,
  title: id,
  start,
  end,
  ...more,
});

test("overlaps are conflicts; touching and all-day events are not", () => {
  const conflicts = findConflicts(
    [
      event("a", "2026-07-06T09:00", "2026-07-06T10:00"),
      event("b", "2026-07-06T10:00", "2026-07-06T11:00"),
      event("c", "2026-07-06T10:30", "2026-07-06T12:00"),
      event("d", "2026-07-06T10:45"),
      event("holiday", "2026-07-06"),
      event("abroad", "2026-07-06T11:30+02:00", "2026-07-06T11:45+02:00"),
    ],
    "UTC",
  );
  assert.deepEqual(Object.fromEntries(conflicts), {
    a: ["abroad"],
    abroad: ["a"],
    b: ["c", "d"],
    c: ["b", "d"],
    d: ["b", "c"],
  });
});

test("events cover their days: inclusive dates, and midnight ends the day before", () => {
  const spans = placeEvents(
    [
      event("trip", "2026-07-06", "2026-07-08"),
      event("late", "2026-07-06T20:00", "2026-07-07T00:00"),
      event("night", "2026-07-06T22:00", "2026-07-07T02:00"),
    ],
    "UTC",
  ).map(({ event: { id }, startDay, endDay }) => [id, isoOf(startDay), isoOf(endDay)]);
  assert.deepEqual(spans, [
    ["trip", "2026-07-06", "2026-07-08"],
    ["late", "2026-07-06", "2026-07-06"],
    ["night", "2026-07-06", "2026-07-07"],
  ]);
});

test("a full day hides what does not fit and never overlaps bars", () => {
  const monday = day("2026-07-06");
  const placed = placeEvents(
    [
      event("before", "2026-07-01", "2026-07-07"),
      ...["1", "2", "3", "4"].map((id) => event(id, `2026-07-06T1${id}:00`)),
      event("after", "2026-07-08", "2026-07-20"),
    ],
    "UTC",
  );
  const { spans, hidden } = layoutWeek(placed, monday);
  assert.deepEqual(hidden, [3, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(
    spans.map(
      ({
        placed: {
          event: { id },
        },
        column,
        span,
        lane,
      }) => [id, column, span, lane],
    ),
    [
      ["before", 0, 2, 0],
      ["after", 2, 5, 0],
      ["1", 0, 1, 1],
    ],
  );
});

test("titles, names and labels are text, never markup", () => {
  const events = [
    event("x", "2026-07-06T10:00", "2026-07-06T11:00", { title: evil, location: evil }),
  ];
  const state = { day: day("2026-07-06"), today: day("2026-07-06") };
  const outputs = [
    eventCalendarHtml({ events, "aria-label": evil, timeZone: "UTC" }, { ...state, view: "month" }),
    eventCalendarHtml({ events, timeZone: "UTC" }, { ...state, view: "agenda" }),
    eventDayHtml({ events, timeZone: "UTC", interactive: true }, state.day),
    datePickerHtml({
      id: "d",
      label: evil,
      helperText: evil,
      value: evil,
      name: evil,
      placeholder: evil,
    }),
    calendarHtml({ "aria-label": evil }),
    slotPickerHtml(
      {
        id: "s",
        label: evil,
        people: [
          { id: "a", name: evil, busy: [{ start: "2026-07-06", end: "2026-07-06" }] },
          { id: "b", name: "B", busy: [] },
        ],
        duration: 30,
        minimumAttendees: 1,
        from: "2026-07-06",
        timeZone: "UTC",
      },
      { now: "2026-07-06T00:00Z" },
    ),
  ];
  for (const markup of outputs) {
    assert.doesNotMatch(markup, /<img/);
    assert.match(markup, /&lt;img src=x onerror=&quot;/);
  }
});

/* Slots */

const starts = (slots: { start: string }[]) => slots.map(({ start }) => start.slice(5, 16));

test("slots need everyone inside working hours, with room around meetings", () => {
  const people: SlotPerson[] = [
    {
      id: "a",
      name: "A",
      busy: [{ start: "2026-07-06T10:00", end: "2026-07-06T11:00" }],
      workingHours: { start: "09:00", end: "12:30", days: [1] },
    },
    { id: "b", name: "B", busy: [] },
  ];
  const find = (more: object) =>
    starts(
      findSlots({
        people,
        duration: 30,
        from: "2026-07-06",
        to: "2026-07-07",
        timeZone: "UTC",
        ...more,
      }),
    );
  assert.deepEqual(find({}), [
    "07-06T09:00",
    "07-06T09:30",
    "07-06T11:00",
    "07-06T11:30",
    "07-06T12:00",
  ]);
  assert.deepEqual(find({ buffer: 15 }), ["07-06T09:00", "07-06T11:30", "07-06T12:00"]);
  assert.deepEqual(find({ duration: 60 }), ["07-06T09:00", "07-06T11:00", "07-06T11:30"]);
  assert.deepEqual(find({ now: "2026-07-06T11:10Z" }), ["07-06T11:30", "07-06T12:00"]);
  assert.throws(() => find({ duration: 0 }), RangeError);
});

test("people in different zones meet where their days overlap, before and after a clock change", () => {
  const people: SlotPerson[] = [
    { id: "ny", name: "New York", timeZone: "America/New_York", busy: [] },
    { id: "berlin", name: "Berlin", timeZone: "Europe/Berlin", busy: [] },
  ];
  const on = (date: string) =>
    starts(findSlots({ people, duration: 60, step: 60, from: date, to: date, timeZone: "UTC" }));
  assert.deepEqual(on("2026-03-06"), ["03-06T14:00", "03-06T15:00"]);
  // New York has changed its clocks and Berlin has not: one more hour together.
  assert.deepEqual(on("2026-03-09"), ["03-09T13:00", "03-09T14:00", "03-09T15:00"]);
  assert.deepEqual(on("2026-04-01"), ["04-01T13:00", "04-01T14:00"]);
});

test("the viewer's zone decides the day a slot belongs to", () => {
  const slots = findSlots({
    people: [{ id: "t", name: "Tokyo", timeZone: "Asia/Tokyo", busy: [] }],
    duration: 60,
    step: 60,
    from: "2026-07-06",
    to: "2026-07-06",
    timeZone: "America/Los_Angeles",
  });
  // Monday in Los Angeles starts in Tokyo's Monday afternoon and ends in its Tuesday morning.
  assert.deepEqual(starts(slots).slice(0, 3), ["07-06T07:00", "07-07T00:00", "07-07T01:00"]);
  assert.ok(slots.every(({ day: date }) => date === "2026-07-06"));
});

test("a day with a clock change has every hour once", () => {
  const always = { start: "00:00", end: "24:00", days: [0, 1, 2, 3, 4, 5, 6] };
  const hours = (date: string) =>
    findSlots({
      people: [{ id: "a", name: "A", busy: [], workingHours: always }],
      duration: 60,
      step: 60,
      from: date,
      to: date,
      timeZone: "Europe/Berlin",
    }).length;
  assert.deepEqual(["2026-03-28", "2026-03-29", "2026-10-25"].map(hours), [24, 23, 25]);
});

test("partial attendance names who is missing; limit keeps the best times", () => {
  const people: SlotPerson[] = [
    { id: "a", name: "A", busy: [{ start: "2026-07-06T09:00", end: "2026-07-06T11:00" }] },
    { id: "b", name: "B", busy: [{ start: "2026-07-06T12:00", end: "2026-07-06T17:00" }] },
  ];
  const options = {
    people,
    duration: 60,
    step: 60,
    from: "2026-07-06",
    to: "2026-07-06",
    timeZone: "UTC",
  };
  assert.deepEqual(starts(findSlots(options)), ["07-06T11:00"]);
  const some = findSlots({ ...options, minimumAttendees: 1 });
  assert.equal(some.length, 8);
  assert.deepEqual(
    some.find(({ best }) => best),
    {
      start: "2026-07-06T11:00Z",
      end: "2026-07-06T12:00Z",
      day: "2026-07-06",
      available: ["a", "b"],
      missing: [],
      best: true,
    },
  );
  assert.deepEqual(some[0]!.missing, ["a"]);
  assert.deepEqual(starts(findSlots({ ...options, minimumAttendees: 1, limit: 2 })), [
    "07-06T09:00",
    "07-06T11:00",
  ]);
});

test("overnight shifts and whole busy days", () => {
  const people: SlotPerson[] = [
    { id: "n", name: "Night", workingHours: { start: "22:00", end: "02:00", days: [1] }, busy: [] },
  ];
  const options = {
    people,
    duration: 60,
    step: 60,
    from: "2026-07-06",
    to: "2026-07-07",
    timeZone: "UTC",
  };
  assert.deepEqual(starts(findSlots(options)), [
    "07-06T22:00",
    "07-06T23:00",
    "07-07T00:00",
    "07-07T01:00",
  ]);
  const away = [{ ...people[0]!, busy: [{ start: "2026-07-07", end: "2026-07-07" }] }];
  assert.deepEqual(starts(findSlots({ ...options, people: away })), ["07-06T22:00", "07-06T23:00"]);
});

test("seconds count: a time that has just started or is still taken is not offered", () => {
  assert.equal(readMoment("2026-07-06T09:00:59.250Z", "UTC").time % 60_000, 59_250);
  assert.equal(readMoment("2026-07-06T09:00:30", "Europe/Berlin").time % 60_000, 30_000);
  for (const text of ["2026-07-06T09:00:60Z", "2026-07-06T24:00:01", "2026-07-06T09:00+02:75"])
    assert.throws(() => readMoment(text, "UTC"), RangeError, text);
  const options = {
    people: [
      {
        id: "a",
        name: "A",
        busy: [{ start: "2026-07-06T10:00", end: "2026-07-06T10:30:45" }],
        workingHours: { start: "09:00", end: "11:30", days: [1] },
      },
    ],
    duration: 30,
    from: "2026-07-06",
    to: "2026-07-06",
    timeZone: "UTC",
  };
  assert.deepEqual(starts(findSlots({ ...options, now: "2026-07-06T09:00:59Z" })), [
    "07-06T09:30",
    "07-06T11:00",
  ]);
});

test("shifts that began days ago elsewhere and meetings of several days are found", () => {
  const night = { start: "22:00", end: "06:00", days: [0] };
  const honolulu: SlotPerson = {
    id: "h",
    name: "H",
    timeZone: "Pacific/Honolulu",
    workingHours: night,
    busy: [],
  };
  const tuesday = { from: "2026-07-07", to: "2026-07-07", timeZone: "Asia/Tokyo" };
  assert.deepEqual(starts(findSlots({ people: [honolulu], duration: 60, step: 60, ...tuesday })), [
    "07-06T15:00",
  ]);
  const always = { start: "00:00", end: "24:00", days: [0, 1, 2, 3, 4, 5, 6] };
  const slots = findSlots({
    people: [{ id: "a", name: "A", busy: [], workingHours: always }],
    duration: 4 * 1440,
    step: 720,
    from: "2026-07-06",
    to: "2026-07-06",
    timeZone: "UTC",
  });
  assert.equal(slots.length, 2);
});

test("a wall time that happens twice says which one it is", () => {
  const always = { start: "00:00", end: "24:00", days: [0] };
  const markup = slotPickerHtml(
    {
      id: "s",
      locale: "en-US",
      people: [{ id: "a", name: "A", busy: [], workingHours: always }],
      duration: 30,
      from: "2026-11-01",
      to: "2026-11-01",
      timeZone: "America/New_York",
    },
    { now: "2026-11-01T00:00Z" },
  );
  const times = [...markup.matchAll(/<\/svg>([^<]+)<\/span\s*>/g)].map((match) =>
    match[1]!.replace(/\s+/g, " ").trim(),
  );
  assert.equal(new Set(times).size, times.length);
  assert.deepEqual(times.slice(1, 7), [
    "12:30 AM",
    "1:00 AM EDT",
    "1:30 AM EDT",
    "1:00 AM EST",
    "1:30 AM EST",
    "2:00 AM",
  ]);
});

test("a date as the end of a timed event includes that day", () => {
  const night = event("night", "2026-07-06T20:00", "2026-07-07");
  const events = [
    night,
    event("breakfast", "2026-07-07T08:00", "2026-07-07T09:00"),
    event("after", "2026-07-08T00:00", "2026-07-08T01:00"),
  ];
  assert.equal(isoOf(placeEvents([night], "UTC")[0]!.endDay), "2026-07-07");
  assert.deepEqual(Object.fromEntries(findConflicts(events, "UTC")), {
    night: ["breakfast"],
    breakfast: ["night"],
  });
  const list = eventDayHtml(
    {
      events: [night, event("party", "2026-07-06T20:00", "2026-07-07T00:00")],
      timeZone: "UTC",
      locale: "en-US",
    },
    day("2026-07-06"),
  ).replace(/\s+/g, " ");
  assert.match(list, /Mon, Jul 6, 8:00 PM – Tue, Jul 7, 11:59 PM/);
  assert.match(list, />8:00 PM – 12:00 AM</);
  // A few seconds past midnight do reach into the next day.
  const late = event("late", "2026-07-06T20:00", "2026-07-07T00:00:30");
  assert.equal(isoOf(placeEvents([late], "UTC")[0]!.endDay), "2026-07-07");
});

test("boundaries that cannot be read throw instead of falling back", () => {
  const people: SlotPerson[] = [{ id: "a", name: "A", busy: [] }];
  const options = { people, duration: 30, from: "2026-07-06", to: "2026-07-07", timeZone: "UTC" };
  for (const change of [{ from: "next week" }, { to: "2026-02-30" }, { from: "" }])
    assert.throws(() => findSlots({ ...options, ...change }), RangeError, JSON.stringify(change));
  for (const start of ["09:75", "24:30", "9:00"])
    assert.throws(
      () =>
        findSlots({
          ...options,
          people: [{ ...people[0]!, workingHours: { start, end: "17:00", days: [1] } }],
        }),
      RangeError,
      start,
    );
});

test("minutes that would never advance or make no sense are rejected", () => {
  const people: SlotPerson[] = [{ id: "a", name: "A", busy: [] }];
  const options = { people, duration: 30, from: "2026-07-06", to: "2026-07-06", timeZone: "UTC" };
  for (const change of [
    { step: 1e-9 },
    { step: 0.5 },
    { step: Infinity },
    { step: NaN },
    { duration: Infinity },
    { duration: NaN },
    { buffer: Infinity },
    { buffer: -5 },
  ])
    assert.throws(() => findSlots({ ...options, ...change }), RangeError, Object.keys(change)[0]);
});

test("years of events and busy times stay fast", () => {
  const first = day("2020-01-01");
  const at = (index: number, minute: string) =>
    `${isoOf(first + Math.floor(index / 8))}T${String(9 + (index % 8)).padStart(2, "0")}:${minute}`;
  const events = Array.from({ length: 10_000 }, (_, index) =>
    event(String(index), at(index, "00"), at(index, "45")),
  );
  findConflicts(events.slice(0, 10), "America/New_York");
  let started = performance.now();
  assert.equal(findConflicts(events, "America/New_York").size, 0);
  const conflicts = performance.now() - started;

  const busy = Array.from({ length: 5000 }, (_, index) => ({
    start: at(index, "00"),
    end: at(index, "45"),
  }));
  started = performance.now();
  const slots = findSlots({
    people: [{ id: "a", name: "A", busy }],
    duration: 15,
    step: 15,
    from: "2020-01-01",
    to: "2021-12-31",
    timeZone: "America/New_York",
  });
  const search = performance.now() - started;
  assert.ok(slots.length > 1000);
  assert.ok(conflicts < 100, `findConflicts took ${conflicts.toFixed()} ms`);
  assert.ok(search < 100, `findSlots took ${search.toFixed()} ms`);
});
