// Calendar: which days can be chosen, how keys and clicks move through them, and the markup.
// Pure and server-safe; behavior/calendar-grid.ts drives it in the browser.
import { flag } from "./attrs.ts";
import {
  dateOfMonth,
  dayOf,
  firstWeekday,
  formatDay,
  formatDayRange,
  formatNumber,
  isoOf,
  monthMatrix,
  shiftMonths,
  startOfMonth,
  startOfWeek,
  today as currentDate,
  weekdayHeadings,
  weekdayOf,
  type Weekday,
} from "./calendar-dates.ts";
import { attributes, html, Markup } from "./html.ts";
import { getLocale, message } from "./locale.ts";

export interface CalendarOptions {
  /** `YYYY-MM-DD`, or `YYYY-MM-DD/YYYY-MM-DD` with `range`; `null` is no date. */
  value?: string | null;
  defaultValue?: string | null;
  range?: boolean;
  min?: string;
  max?: string;
  disabledDates?: readonly string[];
  /** 0 is Sunday. */
  disabledWeekdays?: readonly number[];
  weekStartsOn?: Weekday;
  locale?: string;
  /** Dates with a dot. */
  marks?: readonly string[];
  "aria-label"?: string;
}

/** Props that configure a Calendar. Bridges pass these to core and the rest to the root element. */
export const calendarOptionNames = [
  "value",
  "defaultValue",
  "range",
  "min",
  "max",
  "disabledDates",
  "disabledWeekdays",
  "weekStartsOn",
  "locale",
  "marks",
  "aria-label",
] as const satisfies readonly (keyof CalendarOptions)[];

/** The named properties of `props`, so a bridge can split options from attributes. */
export function pickOptions<Props extends object, Name extends keyof Props>(
  props: Props,
  names: readonly Name[],
): Pick<Props, Name> {
  const picked = {} as Pick<Props, Name>;
  for (const name of names) picked[name] = props[name];
  return picked;
}

/** Everything but the named properties. */
export function omitOptions<Props extends object, Name extends PropertyKey>(
  props: Props,
  names: readonly Name[],
): Omit<Props, Name> {
  const rest = { ...props } as Record<PropertyKey, unknown>;
  for (const name of names) delete rest[name];
  return rest as Omit<Props, Name>;
}

export type DayRange = readonly [start: number, end: number];

/** First and last day of a value; a single date is a range of one day. Undefined when not a date. */
export function readValue(value: string | null | undefined, range?: boolean): DayRange | undefined {
  if (!value) return undefined;
  const [first, second, extra] = value.split("/");
  const start = dayOf(first);
  const end = range ? dayOf(second) : start;
  if (start === undefined || end === undefined || (range ? extra : second) !== undefined)
    return undefined;
  return start <= end ? [start, end] : [end, start];
}

/** The value to show: `defaultValue` until a bridge or the user sets one. */
export function currentValue(options: {
  value?: string | null;
  defaultValue?: string | null;
}): string | null | undefined {
  return options.value === undefined ? options.defaultValue : options.value;
}

export function writeValue([start, end]: DayRange, range?: boolean): string {
  return range ? `${isoOf(start)}/${isoOf(end)}` : isoOf(start);
}

/** The text a date field shows for a value; empty when there is none. */
export function formatValue(
  value: string | null | undefined,
  range?: boolean,
  locale: string = getLocale(),
): string {
  const days = readValue(value, range);
  if (!days) return "";
  return range ? formatDayRange(days[0], days[1], locale) : formatDay(days[0], "field", locale);
}

// Dates outside these years do not fit YYYY-MM-DD.
const FIRST_DAY = dayOf("0100-01-01")!;
const LAST_DAY = dayOf("9999-12-31")!;

export interface DayRules {
  min: number;
  max: number;
  /** The day cannot be chosen, or be either end of a range. */
  disabled(day: number): boolean;
  /** Both ends can be chosen and none of `disabledDates` lies between them. */
  allows(range: DayRange): boolean;
}

export function dayRules(
  options: Pick<CalendarOptions, "min" | "max" | "disabledDates" | "disabledWeekdays">,
): DayRules {
  const min = dayOf(options.min) ?? FIRST_DAY;
  const max = dayOf(options.max) ?? LAST_DAY;
  const taken = new Set((options.disabledDates ?? []).map(dayOf));
  const disabled = (day: number) =>
    day < min ||
    day > max ||
    taken.has(day) ||
    !!options.disabledWeekdays?.includes(weekdayOf(day));
  return {
    min,
    max,
    disabled,
    allows([start, end]) {
      if (disabled(start) || disabled(end)) return false;
      for (const day of taken) if (day !== undefined && day > start && day < end) return false;
      return true;
    },
  };
}

export interface CalendarState {
  /** The day in the tab order; its month is the one shown. */
  focused: number;
  /** First end of a range while the second is being chosen. */
  anchor?: number;
  /** Day under the pointer while choosing the second end. */
  hovered?: number;
  today: number;
}

const clamp = (day: number, { min, max }: DayRules) => Math.max(min, Math.min(day, max));

export function calendarState(options: CalendarOptions, today: number): CalendarState {
  const value = readValue(currentValue(options), options.range);
  return { focused: clamp(value?.[0] ?? today, dayRules(options)), today };
}

/**
 * Chooses a day. With `range`, the first choice sets one end and the second completes the value; a
 * second choice beyond a taken day starts over from there. `value` is set when the value changes.
 */
export function chooseDay(
  options: CalendarOptions,
  state: CalendarState,
  day: number,
): { state: CalendarState; value?: string } {
  const rules = dayRules(options);
  const next: CalendarState = { focused: clamp(day, rules), today: state.today };
  if (rules.disabled(day)) return { state: { ...next, anchor: state.anchor } };
  if (!options.range) return { state: next, value: isoOf(day) };
  const { anchor } = state;
  if (anchor === undefined) return { state: { ...next, anchor: day } };
  const range: DayRange = anchor <= day ? [anchor, day] : [day, anchor];
  return rules.allows(range)
    ? { state: next, value: writeValue(range, true) }
    : { state: { ...next, anchor: day } };
}

export interface DayKey {
  key: string;
  shiftKey: boolean;
}

/** Where a key moves the focused day: the WAI-ARIA date grid keys. Undefined for other keys. */
export function dayForKey(
  { key, shiftKey }: DayKey,
  day: number,
  weekStartsOn: number,
  rtl: boolean,
): number | undefined {
  switch (key) {
    case "ArrowLeft":
      return day + (rtl ? 1 : -1);
    case "ArrowRight":
      return day + (rtl ? -1 : 1);
    case "ArrowUp":
      return day - 7;
    case "ArrowDown":
      return day + 7;
    case "Home":
      return startOfWeek(day, weekStartsOn);
    case "End":
      return startOfWeek(day, weekStartsOn) + 6;
    case "PageUp":
      return shiftMonths(day, shiftKey ? -12 : -1);
    case "PageDown":
      return shiftMonths(day, shiftKey ? 12 : 1);
    default:
      return undefined;
  }
}

/** Moves the focused day, staying between `min` and `max`. */
export function focusDay(
  options: CalendarOptions,
  state: CalendarState,
  day: number,
): CalendarState {
  return { ...state, focused: clamp(day, dayRules(options)), hovered: undefined };
}

export const weekStart = (options: { weekStartsOn?: number; locale?: string }): number =>
  options.weekStartsOn ?? firstWeekday(options.locale ?? getLocale());

/* Markup ---------------------------------------------------------------- */

const paths = {
  previous: "m15 18-6-6 6-6",
  next: "m9 18 6-6-6-6",
  calendar:
    "M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
  check: "m5 13 4.5 4.5L19 7",
  close: "M18 6 6 18M6 6l12 12",
  warning:
    "M12 9v4m0 4.01V17M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
} as const;

/** Drawn in the text color at the text size, like every icon from the resolver. */
export function calendarIcon(name: keyof typeof paths): Markup {
  return new Markup(
    `<svg class="clay-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${paths[name]}"/></svg>`,
  );
}

/** Previous and next month. They stay focusable at `min` and `max`, so focus is never lost. */
export function monthButton(step: 1 | -1, disabled: boolean, locale: string): Markup {
  return html`<button
    ${attributes({
      type: "button",
      class: "clay clay-icon-button clay-calendar__step",
      "data-color": "inherit",
      "data-size": "medium",
      "data-clay-interactive": "",
      "data-step": step,
      "aria-label": message(step < 0 ? "previousMonth" : "nextMonth", {}, locale),
      "aria-disabled": disabled ? "true" : undefined,
    })}
  >
    ${calendarIcon(step < 0 ? "previous" : "next")}
  </button>`;
}

export function weekdayRow(weekStartsOn: number, locale: string): Markup {
  return html`<div class="clay-calendar__row" role="row">
    ${weekdayHeadings(weekStartsOn, locale).map(
      ({ label, name }) =>
        html`<div class="clay-calendar__weekday" role="columnheader" aria-label="${name}">
          ${label}
        </div>`,
    )}
  </div>`;
}

export function calendarHtml(
  options: CalendarOptions,
  state: CalendarState = calendarState(options, dayOf(currentDate())!),
): string {
  const locale = options.locale ?? getLocale();
  const rules = dayRules(options);
  const weekStartsOn = weekStart(options);
  const { focused, anchor, today } = state;
  const month = startOfMonth(focused);
  const title = formatDay(focused, "month", locale);
  const marks = new Set((options.marks ?? []).map(dayOf));
  const selected =
    anchor === undefined ? readValue(currentValue(options), options.range) : undefined;
  // While the second end is open, show what a click on the hovered or focused day would choose.
  let band = selected;
  if (anchor !== undefined) {
    const other = state.hovered ?? focused;
    band = anchor <= other ? [anchor, other] : [other, anchor];
    if (!rules.allows(band)) band = [anchor, anchor];
  }

  const cell = (day: number) => {
    if (startOfMonth(day) !== month) return html`<div role="gridcell"></div>`;
    const inBand = band !== undefined && day >= band[0] && day <= band[1];
    const isEnd = band !== undefined && (day === band[0] || day === band[1]);
    const chosen = anchor === undefined ? inBand : day === anchor;
    const marked = marks.has(day);
    const name = formatDay(day, "full", locale);
    return html`<div
      ${attributes({
        class: "clay-calendar__cell",
        role: "gridcell",
        tabindex: day === focused ? 0 : -1,
        "data-date": isoOf(day),
        "aria-label": marked ? `${name}, ${message("marked", {}, locale)}` : name,
        "aria-selected": chosen ? "true" : "false",
        "aria-disabled": rules.disabled(day) ? "true" : undefined,
        // Struck through: taken, as opposed to simply before `min` or after `max`.
        "data-taken": flag(rules.disabled(day) && day >= rules.min && day <= rules.max),
        "aria-current": day === today ? "date" : undefined,
        "data-end": flag(isEnd && (anchor === undefined || day === anchor)),
        "data-band":
          inBand && band![0] !== band![1]
            ? day === band![0]
              ? "start"
              : day === band![1]
                ? "end"
                : "middle"
            : undefined,
        "data-marked": flag(marked),
      })}
    >
      <span class="clay clay-calendar__day">${formatNumber(dateOfMonth(day), locale)}</span>
    </div>`;
  };

  return html`<div
    class="clay-calendar__body"
    role="group"
    aria-label="${
      options["aria-label"] ?? message(options.range ? "chooseDateRange" : "chooseDate", {}, locale)
    }"
  >
    <div class="clay-calendar__header">
      ${monthButton(-1, month <= rules.min, locale)}
      <div class="clay-calendar__title" aria-live="polite">${title}</div>
      ${monthButton(1, shiftMonths(month, 1) > rules.max, locale)}
    </div>
    <div
      class="clay-calendar__grid"
      role="grid"
      aria-label="${title}"
      ${attributes({ "aria-multiselectable": options.range ? "true" : undefined })}
    >
      ${weekdayRow(weekStartsOn, locale)}
      ${monthMatrix(focused, weekStartsOn).map(
        (week) => html`<div class="clay-calendar__row" role="row">${week.map(cell)}</div>`,
      )}
    </div>
  </div>`.text;
}
