// Finds times when people are free, across time zones and clock changes, and renders SlotPicker.
// Pure and server-safe; behavior/slot-picker.ts drives it in the browser.
import {
  dateFormatter,
  dateOfMonth,
  dayOf,
  formatDay,
  formatNumber,
  isRepeatedTime,
  isoOf,
  readMoment,
  requireDay,
  systemTimeZone,
  wallTime,
  weekdayOf,
  zonedTime,
} from "./calendar-dates.ts";
import { calendarIcon, currentValue } from "./calendar-view.ts";
import { attributes, html, type Markup } from "./html.ts";
import { getLocale, message } from "./locale.ts";

export interface BusyTime {
  /** `YYYY-MM-DDTHH:mm` in the person's zone, or with `Z` or an offset. A date is the whole day. */
  start: string;
  end: string;
}

export interface WorkingHours {
  /** `HH:mm`. An end before the start is on the next day. */
  start: string;
  end: string;
  /** 0 is Sunday. */
  days: readonly number[];
}

export interface SlotPerson {
  id: string;
  name: string;
  busy: readonly BusyTime[];
  /** IANA name, e.g. "Europe/Berlin"; the viewer's zone by default. */
  timeZone?: string;
  /** In the person's own zone; 09:00–17:00, Monday to Friday by default. */
  workingHours?: WorkingHours;
}

export interface FindSlotsOptions {
  people: readonly SlotPerson[];
  /** Minutes. */
  duration: number;
  /** First and last day to offer, in the viewer's zone: today and the six days after by default. */
  from?: string;
  to?: string;
  /** Minutes between possible starts. */
  step?: number;
  /** Free minutes to keep before and after the meeting. */
  buffer?: number;
  /** The viewer's zone; the device's by default. */
  timeZone?: string;
  /** Offer a time when at least this many people are free; everyone by default. */
  minimumAttendees?: number;
  /** Keep only the best this many times. */
  limit?: number;
  /** Leave out times that start before this instant. */
  now?: string;
}

export interface Slot {
  /** Instants in UTC: `2026-07-06T14:00Z`. */
  start: string;
  end: string;
  /** The day it starts on in the viewer's zone. */
  day: string;
  /** Ids of the people who are free, and of those who are not. */
  available: string[];
  missing: string[];
  /** The earliest time with the most people. True for exactly one slot. */
  best: boolean;
}

const MINUTE = 60_000;
const weekdayHours: WorkingHours = { start: "09:00", end: "17:00", days: [1, 2, 3, 4, 5] };

type Interval = [start: number, end: number];

function minutesOf(text: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(text);
  const minutes = match && Number(match[2]) < 60 ? Number(match[1]) * 60 + Number(match[2]) : NaN;
  if (!(minutes <= 1440)) throw new RangeError(`"${text}" is not a time (HH:mm).`);
  return minutes;
}

function merge(intervals: Interval[]): Interval[] {
  const merged: Interval[] = [];
  for (const [start, end] of intervals.sort((a, b) => a[0] - b[0])) {
    const last = merged.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

/** Working time minus busy time between two instants, as sorted instants. */
function freeTime(
  person: SlotPerson,
  viewerZone: string,
  [first, last]: Interval,
  buffer: number,
): Interval[] {
  const zone = person.timeZone ?? viewerZone;
  const hours = person.workingHours ?? weekdayHours;
  const opens = minutesOf(hours.start);
  const closes = minutesOf(hours.end);
  const work: Interval[] = [];
  // From the day before in the person's own zone: a night shift may still be running.
  const lastDay = wallTime(last, zone).day;
  for (let day = wallTime(first, zone).day - 1; day <= lastDay; day++)
    if (hours.days.includes(weekdayOf(day)))
      work.push([
        zonedTime(day, opens, zone),
        zonedTime(closes <= opens ? day + 1 : day, closes, zone),
      ]);
  const busy = merge(
    person.busy.map(({ start, end }): Interval => {
      const last = readMoment(end, zone);
      return [
        readMoment(start, zone).time - buffer,
        (last.dateOnly ? zonedTime(last.day + 1, 0, zone) : last.time) + buffer,
      ];
    }),
  );
  const free: Interval[] = [];
  // Both lists are sorted, so busy time that is over is never looked at again.
  let next = 0;
  for (const [start, end] of merge(work)) {
    let from = start;
    while (next < busy.length && busy[next]![1] <= from) next++;
    for (let at = next; at < busy.length && busy[at]![0] < end; at++) {
      const [busyStart, busyEnd] = busy[at]!;
      if (busyStart > from) free.push([from, busyStart]);
      from = busyEnd;
    }
    if (from < end) free.push([from, end]);
  }
  return free;
}

const instant = (time: number) => `${new Date(time).toISOString().slice(0, 16)}Z`;

/** Times when enough people are free, in order. Throws when a date, time or zone cannot be read. */
export function findSlots(options: FindSlotsOptions): Slot[] {
  const { people, duration, step = 30, buffer = 0, limit } = options;
  if (!(duration > 0 && duration < Infinity))
    throw new RangeError("duration must be a number of minutes above 0.");
  if (!(step >= 1 && step < Infinity)) throw new RangeError("step must be at least 1 minute.");
  if (!(buffer >= 0 && buffer < Infinity))
    throw new RangeError("buffer must be 0 or more minutes.");
  const zone = options.timeZone ?? systemTimeZone();
  const now = options.now === undefined ? undefined : readMoment(options.now, zone).time;
  const from =
    options.from === undefined ? wallTime(now ?? Date.now(), zone).day : requireDay(options.from);
  const to = options.to === undefined ? from + 6 : requireDay(options.to);
  const needed = Math.max(1, Math.min(options.minimumAttendees ?? people.length, people.length));
  const length = duration * MINUTE;
  const horizon: Interval = [zonedTime(from, 0, zone), zonedTime(to + 1, 0, zone) + length];
  const free = people.map((person) => freeTime(person, zone, horizon, buffer * MINUTE));
  // Starts only move forward, so each person's free time is walked once.
  const at = new Array<number>(people.length).fill(0);
  const found: { time: number; day: number; missing: number[] }[] = [];
  for (let day = from; day <= to; day++) {
    const midnight = zonedTime(day + 1, 0, zone);
    for (let time = zonedTime(day, 0, zone); time < midnight; time += step * MINUTE) {
      if (now !== undefined && time < now) continue;
      const missing: number[] = [];
      free.forEach((intervals, index) => {
        while (at[index]! < intervals.length && intervals[at[index]!]![1] <= time) at[index]!++;
        const interval = intervals[at[index]!];
        if (!interval || interval[0] > time || interval[1] < time + length) missing.push(index);
      });
      if (people.length - missing.length >= needed) found.push({ time, day, missing });
    }
  }
  const ranked = [...found].sort((a, b) => a.missing.length - b.missing.length || a.time - b.time);
  const kept = limit === undefined ? ranked : ranked.slice(0, Math.max(0, limit));
  const best = kept[0];
  return kept
    .sort((a, b) => a.time - b.time)
    .map((slot) => ({
      start: instant(slot.time),
      end: instant(slot.time + length),
      day: isoOf(slot.day),
      available: people.filter((_, index) => !slot.missing.includes(index)).map(({ id }) => id),
      missing: slot.missing.map((index) => people[index]!.id),
      best: slot === best,
    }));
}

/* SlotPicker ------------------------------------------------------------- */

export interface SlotPickerOptions extends Omit<FindSlotsOptions, "now"> {
  locale?: string;
  /** Visible name of the group; "Available times" by default. */
  label?: string;
  name?: string;
  /** Start of the chosen time, as an instant: `2026-07-06T14:00Z`. */
  value?: string | null;
  defaultValue?: string | null;
}

export const slotPickerOptionNames = [
  "people",
  "duration",
  "from",
  "to",
  "step",
  "buffer",
  "timeZone",
  "minimumAttendees",
  "limit",
  "locale",
  "label",
  "name",
  "value",
  "defaultValue",
] as const satisfies readonly (keyof SlotPickerOptions)[];

/** A bridge supplies the id, so labels match on server and client. */
export type SlotPickerModel = SlotPickerOptions & { id: string };

export interface SlotPickerState {
  now: string;
  /** Day open in the strip that narrow layouts show. */
  day?: string;
}

function valueTime(value: string | null | undefined, zone: string): number | undefined {
  return value ? readMoment(value, zone).time : undefined;
}

export function slotPickerHtml(
  options: SlotPickerModel,
  state: SlotPickerState = { now: new Date().toISOString() },
): string {
  const { id, people } = options;
  const locale = options.locale ?? getLocale();
  const zone = options.timeZone ?? systemTimeZone();
  const slots = findSlots({ ...options, now: state.now });
  const chosen = valueTime(
    options.value === undefined ? options.defaultValue : options.value,
    zone,
  );
  const byDay = new Map<string, Slot[]>();
  for (const slot of slots) {
    const list = byDay.get(slot.day);
    if (list) list.push(slot);
    else byDay.set(slot.day, [slot]);
  }
  const names = new Map(people.map((person) => [person.id, person.name]));
  const timeText = (time: number) =>
    dateFormatter(locale, isRepeatedTime(time, zone) ? "timeInZone" : "time", zone).format(time);
  const ranked = slots.some(({ missing }) => missing.length !== slots[0]!.missing.length);
  const current =
    slots.find(({ start }) => Date.parse(start) === chosen) ?? slots.find(({ best }) => best);
  const openDay = state.day !== undefined && byDay.has(state.day) ? state.day : current?.day;
  const zoneName = dateFormatter(locale, "zoneName", zone)
    .formatToParts(slots[0] ? Date.parse(slots[0].start) : Date.parse(state.now))
    .find(({ type }) => type === "timeZoneName")!.value;

  const option = (slot: Slot): Markup => {
    const start = Date.parse(slot.start);
    const notes = [
      slot.best && message(ranked ? "bestTime" : "nextAvailable", {}, locale),
      slot.missing.length > 0 &&
        message(
          "slotWithout",
          {
            names: new Intl.ListFormat(locale).format(slot.missing.map((who) => names.get(who)!)),
          },
          locale,
        ),
    ].filter((note) => note !== false);
    return html`<label class="clay clay-slot" data-clay-interactive>
      <input
        ${attributes({
          type: "radio",
          class: "clay-slot__input",
          name: options.name ?? id,
          value: slot.start,
          checked: start === chosen,
          // Without a name the choice is not form data, but radios need one to form a group.
          form: options.name ? undefined : "",
        })}
      />
      <span class="clay-slot__time">${calendarIcon("check")}${timeText(start)}</span>
      <span class="clay-sr-only">– ${timeText(Date.parse(slot.end))}</span>
      ${notes.map((note) => html`<span class="clay-slot__note">${note}</span>`)}
    </label>`;
  };

  const days = [...byDay].map(([iso, daySlots]) => ({ iso, day: dayOf(iso)!, daySlots }));
  return html`<div class="clay-slot-picker__body">
    <p class="clay-slot-picker__label" id="${id}-label">
      ${options.label ?? message("availableTimes", {}, locale)}
    </p>
    <p class="clay-slot-picker__zone" id="${id}-zone">
      ${message("timesInZone", { zone: zoneName }, locale)}
    </p>
    ${
      slots.length === 0
        ? html`<p class="clay-slot-picker__empty" role="status">
            ${message("noSlots", {}, locale)}
          </p>`
        : html`<div
              class="clay-slot-picker__strip"
              role="group"
              aria-label="${message("chooseDate", {}, locale)}"
            >
              ${days.map(
                ({ iso, day }) =>
                  html`<button
                    ${attributes({
                      type: "button",
                      class: "clay clay-slot-picker__day-button",
                      "data-clay-interactive": "",
                      "data-day": iso,
                      "aria-pressed": iso === openDay ? "true" : "false",
                    })}
                  >
                    <span>${formatDay(day, "weekdayShort", locale)}</span>
                    <strong>${formatNumber(dateOfMonth(day), locale)}</strong>
                    <span class="clay-sr-only">${formatDay(day, "monthLong", locale)}</span>
                  </button>`,
              )}
            </div>
            <div
              class="clay-slot-picker__days"
              role="radiogroup"
              aria-labelledby="${id}-label"
              aria-describedby="${id}-zone"
            >
              ${days.map(
                ({ iso, day, daySlots }) =>
                  html`<div
                    class="clay-slot-picker__day"
                    role="group"
                    aria-labelledby="${id}-${iso}"
                    ${attributes({ "data-open": iso === openDay })}
                  >
                    <p class="clay-slot-picker__date" id="${id}-${iso}">
                      ${formatDay(day, "short", locale)}
                    </p>
                    <div class="clay-slot-picker__slots">${daySlots.map(option)}</div>
                  </div>`,
              )}
            </div>`
    }
  </div>`.text;
}
