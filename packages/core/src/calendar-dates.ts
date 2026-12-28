// Calendar math and date text. Days are whole numbers counted from 1970-01-01 and all math happens
// in UTC, so daylight saving time never moves a day. Server-safe: no DOM access.

const MS_PER_DAY = 86_400_000;

/** 0 is Sunday, as in `Date#getDay`. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Day number for a calendar date, or undefined when that date does not exist. */
export function dayFrom(year: number, month: number, date: number): number | undefined {
  const time = Date.UTC(year, month, date);
  const at = new Date(time);
  return at.getUTCFullYear() === year && at.getUTCMonth() === month && at.getUTCDate() === date
    ? time / MS_PER_DAY
    : undefined;
}

/** Day number for `YYYY-MM-DD`; undefined for anything else, including 2026-02-30. */
export function dayOf(iso: string | null | undefined): number | undefined {
  const match = iso ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso) : null;
  return match ? dayFrom(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : undefined;
}

export function isoOf(day: number): string {
  return new Date(day * MS_PER_DAY).toISOString().slice(0, 10);
}

export function weekdayOf(day: number): Weekday {
  return ((((day + 4) % 7) + 7) % 7) as Weekday;
}

export function monthOf(day: number): { year: number; month: number } {
  const at = new Date(day * MS_PER_DAY);
  return { year: at.getUTCFullYear(), month: at.getUTCMonth() };
}

export function startOfMonth(day: number): number {
  return day - new Date(day * MS_PER_DAY).getUTCDate() + 1;
}

/** The same date in another month, or that month's last day: January 31 plus one is February 28. */
export function shiftMonths(day: number, months: number): number {
  const at = new Date(day * MS_PER_DAY);
  const first = Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + months, 1);
  const next = new Date(first);
  const last = Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0) / MS_PER_DAY;
  return Math.min(first / MS_PER_DAY + at.getUTCDate() - 1, last);
}

/** Weeks of the month that contains `day`, as day numbers including the neighboring months' days. */
export function monthMatrix(day: number, weekStartsOn: number): number[][] {
  const first = startOfMonth(day);
  const next = shiftMonths(first, 1);
  const weeks: number[][] = [];
  for (let at = startOfWeek(first, weekStartsOn); at < next; at += 7)
    weeks.push(Array.from({ length: 7 }, (_, index) => at + index));
  return weeks;
}

export function startOfWeek(day: number, weekStartsOn: number): number {
  return day - ((weekdayOf(day) - weekStartsOn + 7) % 7);
}

/** Day number for `YYYY-MM-DD`; throws for anything else. */
export function requireDay(iso: string): number {
  const day = dayOf(iso);
  if (day === undefined) throw new RangeError(`"${iso}" is not a YYYY-MM-DD date.`);
  return day;
}

/** `addDays("2026-02-27", 2)` is `"2026-03-01"`. */
export function addDays(date: string, days: number): string {
  return isoOf(requireDay(date) + days);
}

/** `addMonths("2026-01-31", 1)` is `"2026-02-28"`. */
export function addMonths(date: string, months: number): string {
  return isoOf(shiftMonths(requireDay(date), months));
}

/* Locale ---------------------------------------------------------------- */

// CLDR's week data, for engines without Intl.Locale#getWeekInfo. Regions not listed start on Monday.
const sundayFirst =
  "AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW";
const saturdayFirst = "AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY";

interface WeekInfo {
  firstDay: number;
}
type WeekLocale = Intl.Locale & { getWeekInfo?(): WeekInfo; weekInfo?: WeekInfo };

/** First day of the week where the locale is used. A language alone uses its most likely region. */
export function firstWeekday(locale: string): Weekday {
  const tag = new Intl.Locale(locale) as WeekLocale;
  const info = tag.getWeekInfo?.() ?? tag.weekInfo;
  return info ? ((info.firstDay % 7) as Weekday) : regionFirstWeekday(tag.maximize().region ?? "");
}

export function regionFirstWeekday(region: string): Weekday {
  if (region && sundayFirst.includes(region)) return 0;
  if (region && saturdayFirst.includes(region)) return 6;
  return region === "MV" ? 5 : 1;
}

const styles = {
  /** Monday, July 6, 2026 */
  full: { weekday: "long", year: "numeric", month: "long", day: "numeric" },
  /** Mon, Jul 6 */
  short: { weekday: "short", month: "short", day: "numeric" },
  /** Jul 6, 2026: what a date field shows. */
  field: { dateStyle: "medium" },
  numeric: { year: "numeric", month: "numeric", day: "numeric" },
  long: { dateStyle: "long" },
  month: { year: "numeric", month: "long" },
  monthLong: { month: "long" },
  monthShort: { month: "short" },
  weekdayLong: { weekday: "long" },
  weekdayShort: { weekday: "short" },
  weekdayNarrow: { weekday: "narrow" },
  time: { timeStyle: "short" },
  dateTime: {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
  },
  zoneName: { timeZoneName: "longGeneric" },
  /** 1:30 AM EDT: tells the two passes of a repeated hour apart. */
  timeInZone: { hour: "numeric", minute: "numeric", timeZoneName: "short" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DateStyle = keyof typeof styles;

const formatters = new Map<string, Intl.DateTimeFormat>();

/** Cached: creating a DateTimeFormat costs far more than using one. Always the Gregorian calendar. */
export function dateFormatter(
  locale: string,
  style: DateStyle,
  timeZone = "UTC",
): Intl.DateTimeFormat {
  const key = `${locale}|${style}|${timeZone}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      ...styles[style],
      calendar: "gregory",
      timeZone,
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

export function formatDay(day: number, style: DateStyle, locale: string): string {
  return dateFormatter(locale, style).format(day * MS_PER_DAY);
}

export function formatDayRange(start: number, end: number, locale: string): string {
  return dateFormatter(locale, "field").formatRange(start * MS_PER_DAY, end * MS_PER_DAY);
}

const numberFormatters = new Map<string, Intl.NumberFormat>();

/** The locale's own digits, without the suffix some locales add to a formatted day. */
export function formatNumber(value: number, locale: string): string {
  let formatter = numberFormatters.get(locale);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, { useGrouping: false });
    numberFormatters.set(locale, formatter);
  }
  return formatter.format(value);
}

export function dateOfMonth(day: number): number {
  return new Date(day * MS_PER_DAY).getUTCDate();
}

/** Column headings in week order. Falls back to one letter where "short" names are long words. */
export function weekdayHeadings(
  weekStartsOn: number,
  locale: string,
): { label: string; name: string }[] {
  // 1970-01-04 was a Sunday.
  const days = Array.from({ length: 7 }, (_, index) => 3 + ((weekStartsOn + index) % 7));
  const short = days.map((day) => formatDay(day, "weekdayShort", locale));
  const fits = short.every((text) => text.length <= 4);
  return days.map((day, index) => ({
    label: fits ? short[index]! : formatDay(day, "weekdayNarrow", locale),
    name: formatDay(day, "weekdayLong", locale),
  }));
}

/* Time zones ------------------------------------------------------------ */

/** The time zone of this device, or of the server while rendering there. */
export function systemTimeZone(): string {
  return new Intl.DateTimeFormat().resolvedOptions().timeZone;
}

const zoneClocks = new Map<string, Intl.DateTimeFormat>();

/** Milliseconds the zone's clocks are ahead of UTC at an instant. Throws for an unknown zone. */
export function zoneOffset(time: number, timeZone: string): number {
  if (timeZone === "UTC") return 0;
  let clock = zoneClocks.get(timeZone);
  if (!clock) {
    clock = new Intl.DateTimeFormat("en-US", {
      timeZone,
      calendar: "gregory",
      numberingSystem: "latn",
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    zoneClocks.set(timeZone, clock);
  }
  const parts: Record<string, number> = {};
  for (const { type, value } of clock.formatToParts(time)) parts[type] = Number(value);
  const wall = Date.UTC(
    parts.year!,
    parts.month! - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return wall - Math.floor(time / 1000) * 1000;
}

const midnightOffsets = new Map<string, Map<number, number>>();

/** The offset at 00:00 UTC of a day. Kept, because it settles nearly every wall time of the day. */
function midnightOffset(day: number, timeZone: string): number {
  let offsets = midnightOffsets.get(timeZone);
  if (!offsets) midnightOffsets.set(timeZone, (offsets = new Map()));
  let offset = offsets.get(day);
  if (offset === undefined) offsets.set(day, (offset = zoneOffset(day * MS_PER_DAY, timeZone)));
  return offset;
}

/**
 * The instant a zone's clocks show `minutes` past midnight on `day`. A time skipped in spring moves
 * forward by the skipped amount; a time that happens twice in autumn is the first one.
 */
export function zonedTime(day: number, minutes: number, timeZone: string): number {
  const wall = day * MS_PER_DAY + minutes * 60_000;
  // No zone is a full day from UTC, so these lie on either side of a clock change near `wall`.
  const utcDay = Math.floor(wall / MS_PER_DAY);
  const before = midnightOffset(utcDay - 1, timeZone);
  const after = midnightOffset(utcDay + 2, timeZone);
  const early = wall - before;
  if (before === after || zoneOffset(early, timeZone) === before) return early;
  const late = wall - after;
  return zoneOffset(late, timeZone) === after ? late : early;
}

/** What a zone's clocks show at an instant. */
export function wallTime(time: number, timeZone: string): { day: number; minutes: number } {
  const wall = time + zoneOffset(time, timeZone);
  const day = Math.floor(wall / MS_PER_DAY);
  return { day, minutes: Math.floor((wall - day * MS_PER_DAY) / 60_000) };
}

/** The clocks show this time twice, because they are set back around it. */
export function isRepeatedTime(time: number, timeZone: string): boolean {
  const offset = zoneOffset(time, timeZone);
  const wall = time + offset;
  const utcDay = Math.floor(wall / MS_PER_DAY);
  return [midnightOffset(utcDay - 1, timeZone), midnightOffset(utcDay + 2, timeZone)].some(
    (other) => other !== offset && zoneOffset(wall - other, timeZone) === other,
  );
}

export interface Moment {
  day: number;
  minutes: number;
  /** Milliseconds since 1970, for comparing. */
  time: number;
  /** Written as a date without a time. */
  dateOnly: boolean;
}

/**
 * Reads `YYYY-MM-DD`, `YYYY-MM-DDTHH:mm` (a wall time in `sourceZone`) or a date-time with `Z` or an
 * offset, each with optional seconds, and places it on `timeZone`'s calendar. Throws on anything else: skipping a booking that
 * cannot be read would show time as free.
 */
export function readMoment(text: string, timeZone: string, sourceZone = timeZone): Moment {
  const match =
    /^(\d{4}-\d{2}-\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(
      text,
    );
  const day = dayOf(match?.[1]);
  const hours = Number(match?.[2] ?? 0);
  const minutes = hours * 60 + Number(match?.[3] ?? 0);
  const seconds = Number(match?.[4] ?? 0);
  const offset = match?.[5];
  const [offsetHours = 0, offsetMinutes = 0] = (offset?.match(/\d{2}/g) ?? []).map(Number);
  if (
    !match ||
    day === undefined ||
    minutes + seconds / 60 > 1440 ||
    Number(match[3] ?? 0) > 59 ||
    seconds >= 60 ||
    offsetHours > 23 ||
    offsetMinutes > 59
  )
    throw new RangeError(`"${text}" is not a date (YYYY-MM-DD) or date-time (YYYY-MM-DDTHH:mm).`);
  if (match[2] === undefined)
    return { day, minutes: 0, time: zonedTime(day, 0, timeZone), dateOnly: true };
  const rest = Math.round(seconds * 1000);
  if (!offset) {
    const time = zonedTime(day, minutes, sourceZone) + rest;
    return sourceZone === timeZone
      ? { day, minutes, time, dateOnly: false }
      : { ...wallTime(time, timeZone), time, dateOnly: false };
  }
  const shift = (offsetHours * 60 + offsetMinutes) * (offset.startsWith("-") ? -1 : 1);
  const time = day * MS_PER_DAY + (minutes - shift) * 60_000 + rest;
  return { ...wallTime(time, timeZone), time, dateOnly: false };
}

/** Today's date (`YYYY-MM-DD`) in a time zone; the device's own by default. */
export function today(timeZone: string = systemTimeZone()): string {
  return isoOf(wallTime(Date.now(), timeZone).day);
}
