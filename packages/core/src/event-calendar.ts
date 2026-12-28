// EventCalendar: places events on days and lanes, finds overlaps, and renders month and agenda.
// Pure and server-safe; behavior/event-calendar.ts drives it in the browser.
import { flag } from "./attrs.ts";
import {
  dateFormatter,
  dateOfMonth,
  dayOf,
  formatDay,
  formatDayRange,
  formatNumber,
  isoOf,
  monthMatrix,
  readMoment,
  shiftMonths,
  startOfMonth,
  systemTimeZone,
  today as currentDate,
  wallTime,
  zonedTime,
  type Weekday,
} from "./calendar-dates.ts";
import { calendarIcon, monthButton, weekdayRow, weekStart } from "./calendar-view.ts";
import { attributes, html, type Markup } from "./html.ts";
import { getLocale, message } from "./locale.ts";
import type { Color } from "./types.ts";

export interface CalendarEvent {
  id: string;
  title: string;
  /**
   * `YYYY-MM-DD` for all day, `YYYY-MM-DDTHH:mm` for a time in the calendar's zone, or a date-time
   * with `Z` or an offset for an exact instant.
   */
  start: string;
  /** Same forms. As a date it is the last day of the event, not the day after. */
  end?: string;
  allDay?: boolean;
  color?: Exclude<Color, "inherit">;
  location?: string;
}

export type EventCalendarView = "month" | "agenda";

export interface EventCalendarOptions {
  events: readonly CalendarEvent[];
  /** The selected day (`YYYY-MM-DD`); its month is shown. */
  date?: string;
  defaultDate?: string;
  view?: EventCalendarView;
  defaultView?: EventCalendarView;
  weekStartsOn?: Weekday;
  locale?: string;
  timeZone?: string;
  "aria-label"?: string;
}

export const eventCalendarOptionNames = [
  "events",
  "date",
  "defaultDate",
  "view",
  "defaultView",
  "weekStartsOn",
  "locale",
  "timeZone",
  "aria-label",
] as const satisfies readonly (keyof EventCalendarOptions)[];

export interface PlacedEvent {
  event: CalendarEvent;
  startDay: number;
  endDay: number;
  start: number;
  end: number;
  allDay: boolean;
}

/** Events on the calendar's days, in the order a day lists them: all day first, then by start. */
export function placeEvents(
  events: readonly CalendarEvent[],
  timeZone: string = systemTimeZone(),
): PlacedEvent[] {
  const placed = events.map((event): PlacedEvent => {
    const start = readMoment(event.start, timeZone);
    const last = event.end === undefined ? start : readMoment(event.end, timeZone);
    const allDay = event.allDay ?? start.dateOnly;
    // A date as the end of a timed event is that whole day; ending at midnight stops before it.
    const wholeDay = !allDay && event.end !== undefined && last.dateOnly;
    const end = wholeDay ? zonedTime(last.day + 1, 0, timeZone) : last.time;
    const endDay =
      !allDay && !wholeDay && last.minutes === 0 && end > start.time
        ? wallTime(end - 1, timeZone).day
        : last.day;
    return {
      event,
      startDay: start.day,
      endDay: Math.max(start.day, endDay),
      start: start.time,
      end: Math.max(start.time, end),
      allDay,
    };
  });
  return placed.sort(
    (a, b) =>
      Number(b.allDay) - Number(a.allDay) ||
      a.start - b.start ||
      b.endDay - a.endDay ||
      a.event.title.localeCompare(b.event.title),
  );
}

function conflictsOf(placed: readonly PlacedEvent[]): Map<string, CalendarEvent[]> {
  const conflicts = new Map<string, CalendarEvent[]>();
  const add = (id: string, other: CalendarEvent) => {
    const list = conflicts.get(id);
    if (list) list.push(other);
    else conflicts.set(id, [other]);
  };
  const timed = placed.filter(({ allDay }) => !allDay).sort((a, b) => a.start - b.start);
  timed.forEach((first, index) => {
    // An event without an end still collides with one that covers its start.
    const end = Math.max(first.end, first.start + 1);
    for (let next = index + 1; next < timed.length && timed[next]!.start < end; next++) {
      const second = timed[next]!;
      add(first.event.id, second.event);
      add(second.event.id, first.event);
    }
  });
  return conflicts;
}

/**
 * Which events overlap: each event's id with the ids of the events it collides with. Back-to-back
 * events do not overlap, and all-day events never conflict.
 */
export function findConflicts(
  events: readonly CalendarEvent[],
  timeZone?: string,
): Map<string, string[]> {
  const conflicts = new Map<string, string[]>();
  for (const [id, others] of conflictsOf(placeEvents(events, timeZone)))
    conflicts.set(
      id,
      others.map((other) => other.id),
    );
  return conflicts;
}

/** Rows of events a day shows in the month grid before "+N more". */
export const EVENT_LANES = 3;

export interface EventSpan {
  placed: PlacedEvent;
  /** Column of the first day in this week, 0-6. */
  column: number;
  span: number;
  lane: number;
}

/** One week of the month grid: bars that fit, and how many events each day leaves out. */
export function layoutWeek(
  placed: readonly PlacedEvent[],
  firstDay: number,
): { spans: EventSpan[]; hidden: number[] } {
  const lastDay = firstDay + 6;
  // Long events take the top lanes, so their bars stay in one row for as many days as possible.
  const inWeek = placed
    .filter(({ startDay, endDay }) => startDay <= lastDay && endDay >= firstDay)
    .sort((a, b) => Number(b.endDay > b.startDay) - Number(a.endDay > a.startDay));
  const lanes: boolean[][] = [];
  const all = inWeek.map((event): EventSpan => {
    const column = Math.max(event.startDay, firstDay) - firstDay;
    const last = Math.min(event.endDay, lastDay) - firstDay;
    let lane = 0;
    while (lanes[lane]?.slice(column, last + 1).some(Boolean)) lane++;
    (lanes[lane] ??= new Array<boolean>(7).fill(false)).fill(true, column, last + 1);
    return { placed: event, column, span: last - column + 1, lane };
  });
  const overflows = Array.from({ length: 7 }, (_, column) =>
    lanes.slice(EVENT_LANES).some((lane) => lane[column]),
  );
  const hidden = new Array<number>(7).fill(0);
  const spans = all.filter(({ lane, column, span }) => {
    // The last lane gives way to "+N more" on days that need it.
    const fits =
      lane < EVENT_LANES - 1 ||
      (lane === EVENT_LANES - 1 && !overflows.slice(column, column + span).some(Boolean));
    if (!fits) for (let day = column; day < column + span; day++) hidden[day]!++;
    return fits;
  });
  return { spans, hidden };
}

/* Markup ---------------------------------------------------------------- */

export interface EventCalendarModel extends EventCalendarOptions {
  /** Events are buttons that report a click. Without it the month grid opens the day instead. */
  interactive?: boolean;
}

export interface EventCalendarState {
  day: number;
  view: EventCalendarView;
  today: number;
}

export function eventCalendarState(
  options: EventCalendarOptions,
  today: number,
): EventCalendarState {
  return {
    day: dayOf(options.date ?? options.defaultDate) ?? today,
    view: options.view ?? options.defaultView ?? "month",
    today,
  };
}

interface Context {
  options: EventCalendarModel;
  locale: string;
  timeZone: string;
  placed: PlacedEvent[];
  conflicts: Map<string, CalendarEvent[]>;
}

function contextOf(options: EventCalendarModel): Context {
  const timeZone = options.timeZone ?? systemTimeZone();
  const placed = placeEvents(options.events, timeZone);
  return {
    options,
    locale: options.locale ?? getLocale(),
    timeZone,
    placed,
    conflicts: conflictsOf(placed),
  };
}

function whenText(placed: PlacedEvent, { locale, timeZone }: Context): string {
  const { event, allDay, startDay, endDay, start, end } = placed;
  if (allDay)
    return startDay === endDay
      ? message("allDay", {}, locale)
      : formatDayRange(startDay, endDay, locale);
  const formatter = dateFormatter(locale, startDay === endDay ? "time" : "dateTime", timeZone);
  if (end <= start) return formatter.format(start);
  // An end written as a date is that day's last minute, not midnight of the next one.
  if (!event.end?.includes("T")) return formatter.formatRange(start, end - 60_000);
  // Until midnight: formatRange would add both dates to an evening.
  if (startDay === endDay && wallTime(end, timeZone).day > endDay)
    return `${formatter.format(start)} – ${formatter.format(end)}`;
  return formatter.formatRange(start, end);
}

function conflictText({ event }: PlacedEvent, { conflicts, locale }: Context): string | undefined {
  const others = conflicts.get(event.id);
  return (
    others &&
    message(
      "conflictsWith",
      { title: new Intl.ListFormat(locale).format(others.map(({ title }) => title)) },
      locale,
    )
  );
}

/** One event in a day's list: everything known about it, in words. */
function eventRow(placed: PlacedEvent, context: Context): Markup {
  const { event } = placed;
  const conflict = conflictText(placed, context);
  const content = html`<span class="clay-event-row__time">${whenText(placed, context)}</span>
    <span class="clay-event-row__title">${event.title}</span>
    ${event.location && html`<span class="clay-event-row__detail">${event.location}</span>`}
    ${
      conflict &&
      html`<span class="clay-event-row__conflict">${calendarIcon("warning")} ${conflict}</span>`
    }`;
  const shared = { "data-color": event.color ?? "primary", "data-event": event.id };
  return html`<li>
    ${
      context.options.interactive
        ? html`<button
            type="button"
            class="clay clay-event-row"
            data-clay-interactive
            ${attributes(shared)}
          >
            ${content}
          </button>`
        : html`<div class="clay-event-row" ${attributes(shared)}>${content}</div>`
    }
  </li>`;
}

function dayEvents(day: number, { placed }: Context): PlacedEvent[] {
  return placed.filter(({ startDay, endDay }) => startDay <= day && endDay >= day);
}

function eventList(day: number, context: Context): Markup {
  const events = dayEvents(day, context);
  return events.length
    ? html`<ul
        class="clay-event-calendar__list"
        aria-label="${formatDay(day, "full", context.locale)}"
      >
        ${events.map((placed) => eventRow(placed, context))}
      </ul>`
    : html`<p class="clay-event-calendar__empty">${message("noEvents", {}, context.locale)}</p>`;
}

/** The popup that shows one day in full. */
export function eventDayHtml(options: EventCalendarModel, day: number): string {
  const context = contextOf(options);
  return html`<div class="clay-event-calendar__popup-header">
      <span>${formatDay(day, "full", context.locale)}</span>
      <button
        type="button"
        class="clay clay-icon-button"
        data-size="small"
        data-color="inherit"
        data-clay-interactive
        data-close
        aria-label="${message("close", {}, context.locale)}"
      >
        ${calendarIcon("close")}
      </button>
    </div>
    ${eventList(day, context)}`.text;
}

function monthGrid(state: EventCalendarState, context: Context): Markup {
  const { locale, placed, conflicts, options, timeZone } = context;
  const weekStartsOn = weekStart(options);
  const month = startOfMonth(state.day);

  const chip = ({ placed: item, span, lane }: EventSpan, firstDay: number) => {
    const { event, allDay, start, startDay, endDay } = item;
    const conflict = conflictText(item, context);
    const timed = !allDay && startDay === endDay;
    return html`<button
      ${attributes({
        type: "button",
        class: "clay clay-event",
        tabindex: -1,
        "data-clay-interactive": "",
        "data-event": event.id,
        "data-color": event.color ?? "primary",
        "data-continued": flag(startDay < firstDay),
        "data-continues": flag(endDay > firstDay + 6),
        style: `--clay-lane:${lane};--clay-span:${span}`,
      })}
    >
      ${conflict && calendarIcon("warning")}
      ${
        timed &&
        html`<span class="clay-event__time"
          >${dateFormatter(locale, "time", timeZone).format(start)}</span
        >`
      }
      <span class="clay-event__title">${event.title}</span>
      <span class="clay-sr-only"
        >${[whenText(item, context), event.location, conflict].filter(Boolean).join(", ")}</span
      >
    </button>`;
  };

  const weeks = monthMatrix(state.day, weekStartsOn).map((week) => {
    const firstDay = week[0]!;
    const { spans, hidden } = layoutWeek(placed, firstDay);
    return html`<div class="clay-calendar__row" role="row">
      ${week.map((day, column) => {
        const events = dayEvents(day, context);
        const summary =
          events.length > 1
            ? message("eventCount", { count: formatNumber(events.length, locale) }, locale)
            : events[0]?.event.title;
        const conflicting = events.some(({ event }) => conflicts.has(event.id));
        return html`<div
          ${attributes({
            class: "clay-event-calendar__cell",
            role: "gridcell",
            tabindex: day === state.day ? 0 : -1,
            "data-date": isoOf(day),
            "data-outside": flag(startOfMonth(day) !== month),
            "aria-selected": day === state.day ? "true" : "false",
            "aria-current": day === state.today ? "date" : undefined,
          })}
        >
          <span class="clay-sr-only"
            >${[formatDay(day, "full", locale), summary].filter(Boolean).join(", ")}</span
          >
          <span class="clay clay-event-calendar__number" aria-hidden="true"
            >${formatNumber(dateOfMonth(day), locale)}</span
          >
          ${
            events.length > 0 &&
            html`<span class="clay-event-calendar__dots" aria-hidden="true"
              >${
                conflicting
                  ? calendarIcon("warning")
                  : events
                      .slice(0, 3)
                      .map(({ event }) => html`<i data-color="${event.color ?? "primary"}"></i>`)
              }</span
            >`
          }
          ${spans.filter((span) => span.column === column).map((span) => chip(span, firstDay))}
          ${
            hidden[column]! > 0 &&
            html`<button
              type="button"
              class="clay clay-event-calendar__more"
              data-clay-interactive
              tabindex="-1"
              data-more
            >
              ${message("moreEvents", { count: formatNumber(hidden[column]!, locale) }, locale)}
            </button>`
          }
        </div>`;
      })}
    </div>`;
  });

  return html`<div
      class="clay-event-calendar__grid"
      role="grid"
      aria-label="${formatDay(state.day, "month", locale)}"
    >
      ${weekdayRow(weekStartsOn, locale)}${weeks}
    </div>
    <div class="clay-event-calendar__day">
      <p class="clay-event-calendar__day-title">${formatDay(state.day, "full", locale)}</p>
      ${eventList(state.day, context)}
    </div>`;
}

function agenda(state: EventCalendarState, context: Context): Markup {
  const first = startOfMonth(state.day);
  const days: number[] = [];
  for (let day = first; day < shiftMonths(first, 1); day++)
    if (dayEvents(day, context).length) days.push(day);
  if (!days.length)
    return html`<p class="clay-event-calendar__empty">
      ${message("noEvents", {}, context.locale)}
    </p>`;
  return html`<div class="clay-event-calendar__agenda">
    ${days.map(
      (day) =>
        html`<div
          class="clay-event-calendar__agenda-day"
          ${attributes({ "aria-current": day === state.today ? "date" : undefined })}
        >
          <p class="clay-event-calendar__agenda-date">
            ${formatDay(day, "short", context.locale)}
            ${
              day === state.today &&
              html`<span class="clay-event-calendar__today"
                >${message("today", {}, context.locale)}</span
              >`
            }
          </p>
          ${eventList(day, context)}
        </div>`,
    )}
  </div>`;
}

export function eventCalendarHtml(
  options: EventCalendarModel,
  state: EventCalendarState = eventCalendarState(options, dayOf(currentDate(options.timeZone))!),
): string {
  const context = contextOf(options);
  const { locale } = context;
  const title = formatDay(state.day, "month", locale);
  const viewButton = (view: EventCalendarView) =>
    html`<button
      ${attributes({
        type: "button",
        class: "clay clay-event-calendar__view",
        "data-clay-interactive": "",
        "data-view": view,
        "aria-pressed": view === state.view ? "true" : "false",
      })}
    >
      ${message(view, {}, locale)}
    </button>`;
  return html`<div
    class="clay-event-calendar__body"
    role="group"
    aria-label="${options["aria-label"] ?? title}"
  >
    <div class="clay-event-calendar__toolbar">
      <div class="clay-calendar__title" aria-live="polite">${title}</div>
      <div class="clay-event-calendar__steps">
        ${monthButton(-1, false, locale)}
        <button
          type="button"
          class="clay clay-button"
          data-variant="contained"
          data-color="inherit"
          data-size="small"
          data-clay-interactive
          data-today
        >
          ${message("today", {}, locale)}
        </button>
        ${monthButton(1, false, locale)}
      </div>
      <div
        class="clay-event-calendar__views"
        role="group"
        aria-label="${message("calendarView", {}, locale)}"
      >
        ${viewButton("month")}${viewButton("agenda")}
      </div>
    </div>
    ${state.view === "month" ? monthGrid(state, context) : agenda(state, context)}
    <div
      class="clay clay-popup clay-event-calendar__popup"
      role="dialog"
      data-clay-keep="popup"
    ></div>
  </div>`.text;
}
