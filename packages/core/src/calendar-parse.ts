// Reads dates the way people type them: the locale's own format, ISO, month and weekday names, and
// phrases such as "tomorrow", "next friday", "in 3 days" or "+2w". All words come from Intl for the
// locale; English always works too. Server-safe: no DOM access.
import {
  dateFormatter,
  dayFrom,
  formatDay,
  formatNumber,
  monthOf,
  shiftMonths,
  weekdayOf,
  type Weekday,
} from "./calendar-dates.ts";
import { searchText } from "./search.ts";

type Unit = "day" | "week" | "month" | "year";
type Field = "day" | "month" | "year";

interface Offset {
  unit: Unit;
  amount: number;
}

interface Lexicon {
  digits: Map<string, string>;
  /** "tomorrow", "next week": a whole phrase with a fixed offset. */
  phrases: Map<string, Offset>;
  /** "in # days": a phrase around a number; `amount` is its sign. */
  templates: Map<string, Offset>;
  weekdays: Map<string, Weekday>;
  months: Map<string, number>;
  /** Words allowed around a date: "de", "of", "年". */
  fillers: Set<string>;
  next: string[];
  last: string[];
  order: Field[];
}

interface DateParts {
  day?: number;
  month?: number;
  year?: number;
}

const units: Unit[] = ["day", "week", "month", "year"];
const unitLetters: Record<string, Unit> = { d: "day", w: "week", m: "month", y: "year" };
const lexicons = new Map<string, Lexicon>();

const tokensOf = (text: string): string[] => text.match(/\d+|[^\d\P{L}]+/gu) ?? [];
const wordsOf = (text: string) => tokensOf(text).filter((token) => !/\d/.test(token));

function normalize(text: string, digits: Map<string, string>): string {
  let plain = searchText(text);
  if (digits.size) plain = plain.replace(/\p{Nd}/gu, (digit) => digits.get(digit) ?? digit);
  // Direction marks come with numeric dates in Arabic and Hebrew.
  return plain.replace(/[\u200e\u200f\u061c]/g, "");
}

function lexiconFor(locale: string): Lexicon {
  const cached = lexicons.get(locale);
  if (cached) return cached;
  const digits = new Map<string, string>();
  for (let value = 0; value < 10; value++) {
    const digit = formatNumber(value, locale);
    if (digit !== String(value)) digits.set(digit, String(value));
  }
  const lexicon: Lexicon = {
    digits,
    phrases: new Map(),
    templates: new Map(),
    weekdays: new Map(),
    months: new Map(),
    fillers: new Set(["on", "of", "the", "this", "st", "nd", "rd", "th"]),
    next: [],
    last: [],
    order: dateFormatter(locale, "numeric")
      .formatToParts(0)
      .flatMap(({ type }) => (type === "day" || type === "month" || type === "year" ? [type] : [])),
  };
  const read = (text: string) => normalize(text, digits);
  const add = <T>(map: Map<string, T>, key: string, value: T) => {
    if (key && !map.has(key)) map.set(key, value);
  };

  // The locale first, so its meaning of a shared word ("mar") wins over the English one.
  for (const tag of locale.startsWith("en") ? [locale] : [locale, "en"]) {
    const auto = new Intl.RelativeTimeFormat(tag, { numeric: "auto" });
    const always = new Intl.RelativeTimeFormat(tag, { numeric: "always" });
    for (const amount of [0, 1, -1, 2, -2])
      add(lexicon.phrases, read(auto.format(amount, "day")), { unit: "day", amount });
    for (const unit of units.slice(1))
      for (const amount of [1, -1])
        add(lexicon.phrases, read(auto.format(amount, unit)), { unit, amount });
    for (const unit of units)
      for (const sign of [1, -1])
        // Enough numbers to meet every plural form.
        for (const count of [1, 2, 3, 5, 11, 21, 100])
          add(lexicon.templates, templateOf(read(always.format(sign * count, unit))), {
            unit,
            amount: sign,
          });

    const thisWeek = new Set(wordsOf(read(auto.format(0, "week"))));
    const only = (amount: number) =>
      wordsOf(read(auto.format(amount, "week"))).filter((word) => !thisWeek.has(word));
    lexicon.next.push(...only(1));
    lexicon.last.push(...only(-1));

    // "segunda-feira" is two words, and only the first one names the day.
    const weekdayWords = Array.from({ length: 7 }, (_, weekday) =>
      (["weekdayLong", "weekdayShort"] as const).map((style) =>
        // 1970-01-04 was a Sunday.
        wordsOf(read(formatDay(3 + weekday, style, tag))),
      ),
    );
    const longWords = weekdayWords.flatMap(([long]) => long!);
    weekdayWords.forEach((names, weekday) => {
      for (const word of names.flat()) {
        if (longWords.filter((other) => other === word).length > 1) lexicon.fillers.add(word);
        else add(lexicon.weekdays, word, weekday);
      }
    });
    for (let month = 0; month < 12; month++) {
      const day = dayFrom(2026, month, 15)!;
      const names = [
        formatDay(day, "monthLong", tag),
        formatDay(day, "monthShort", tag),
        // Inside a date some languages inflect the name: "июль", but "6 июля".
        ...(["long", "field"] as const).flatMap((style) =>
          dateFormatter(tag, style)
            .formatToParts(day * 86_400_000)
            .filter(({ type }) => type === "month")
            .map(({ value }) => value),
        ),
      ];
      for (const name of names) {
        const key = trimDots(read(name));
        if (!/\d/.test(key)) add(lexicon.months, key, month);
      }
    }
    for (const style of ["full", "long", "field", "short"] as const)
      for (const word of wordsOf(read(formatDay(20_000, style, tag)))) lexicon.fillers.add(word);
  }
  for (const word of lexicon.months.keys()) lexicon.fillers.delete(word);
  lexicons.set(locale, lexicon);
  return lexicon;
}

/** Spaces are dropped: Japanese formats "3 日後" but people type "3日後". */
const templateOf = (text: string) => text.replace(/\d+/, "#").replace(/ /g, "");

const trimDots = (text: string) => text.replace(/^[\s.,]+|[\s.,]+$/g, "");

function move(today: number, { unit, amount }: Offset): number {
  if (unit === "day") return today + amount;
  if (unit === "week") return today + amount * 7;
  return shiftMonths(today, unit === "month" ? amount : amount * 12);
}

/** Inflected forms count: "nächsten" matches "nächste". */
function sameStem(word: string, known: readonly string[]): boolean {
  return known.some((other) => {
    if (word === other) return true;
    let shared = 0;
    while (shared < word.length && word[shared] === other[shared]) shared++;
    return shared >= 4 && shared >= Math.max(word.length, other.length) - 2;
  });
}

/** A month name, or the start of exactly one: "sept". */
function monthNamed(word: string, months: Map<string, number>): number | undefined {
  const exact = months.get(word);
  if (exact !== undefined || word.length < 3) return exact;
  const found = new Set<number>();
  for (const [name, month] of months) if (name.startsWith(word)) found.add(month);
  return found.size === 1 ? [...found][0] : undefined;
}

/** What a phrase says about a date. A lone number is a day, for ranges such as "6 – 10 July". */
function readParts(
  text: string,
  { months, weekdays, fillers, order }: Lexicon,
): DateParts | undefined {
  const numbers: string[] = [];
  let month: number | undefined;
  for (const token of tokensOf(text)) {
    if (/\d/.test(token)) numbers.push(token);
    else if (isFiller(token)) continue;
    else {
      const named = monthNamed(token, months);
      if (named === undefined || month !== undefined) return undefined;
      month = named;
    }
  }
  function isFiller(word: string): boolean {
    if (weekdays.has(word) || fillers.has(word)) return true;
    // Japanese and Chinese write the weekday without a space: "6日月曜日".
    for (const name of weekdays.keys())
      if (name.length > 1 && word.endsWith(name) && fillers.has(word.slice(0, -name.length)))
        return true;
    return false;
  }
  const isYear = (value: string) => value.length === 4;
  const yearOf = (value: string) => (isYear(value) ? Number(value) : 2000 + Number(value));
  const short = numbers.filter((value) => value.length <= 2);
  const years = numbers.filter(isYear);
  if (short.length + years.length !== numbers.length || years.length > 1) {
    const [digits] = numbers;
    if (numbers.length !== 1 || digits!.length !== 8) return undefined;
    if (/^(19|20)/.test(digits!) || order[0] === "year")
      return fields(
        ["year", "month", "day"],
        digits!.slice(0, 4),
        digits!.slice(4, 6),
        digits!.slice(6),
      );
    return fields(
      [...order.filter((field) => field !== "year"), "year"],
      digits!.slice(0, 2),
      digits!.slice(2, 4),
      digits!.slice(4),
    );
  }
  if (month !== undefined) {
    if (short.length === 1)
      return { day: Number(short[0]), month, year: years[0] ? Number(years[0]) : undefined };
    return short.length === 2 && !years.length
      ? { day: Number(short[0]), month, year: yearOf(short[1]!) }
      : undefined;
  }
  switch (numbers.length) {
    case 1:
      return short.length ? { day: Number(short[0]) } : undefined;
    case 2:
      return years.length
        ? { day: Number(short[0]), year: Number(years[0]) }
        : fields(
            order.filter((field) => field !== "year"),
            ...numbers,
          );
    case 3:
      return isYear(numbers[0]!)
        ? fields(["year", "month", "day"], ...numbers)
        : fields(
            isYear(numbers[2]!) && order[0] === "year" ? ["day", "month", "year"] : order,
            ...numbers,
          );
    default:
      return undefined;
  }

  function fields(names: readonly Field[], ...values: string[]): DateParts {
    const isYearFirst = names[0] === "year" && isYear(values[0]!);
    const parts: DateParts = {};
    names.forEach((name, index) => {
      const value = values[index]!;
      parts[name] =
        name === "year" ? yearOf(value) : name === "month" ? Number(value) - 1 : Number(value);
    });
    // 25/12 can only be 25 December, whatever the locale's order. A date that starts with the year
    // has one order: 2026-13-01 is a mistake, not January 13.
    if (!isYearFirst && parts.month! > 11 && parts.day! <= 12)
      [parts.month, parts.day] = [parts.day! - 1, parts.month! + 1];
    return parts;
  }
}

/** Without a year: this year, or next year once the date is more than three months past. */
function resolveParts({ day, month, year }: DateParts, today: number): number | undefined {
  if (day === undefined || month === undefined) return undefined;
  if (year !== undefined) return dayFrom(year, month, day);
  const current = monthOf(today).year;
  // February 29 can be eight years away; every other date is in one of the first two.
  for (let next = current; next <= current + 8; next++) {
    const found = dayFrom(next, month, day);
    if (found !== undefined && found >= today - 92) return found;
  }
  return undefined;
}

function readPhrase(text: string, lexicon: Lexicon, today: number): number | undefined {
  const phrase = lexicon.phrases.get(text);
  if (phrase) return move(today, phrase);

  const compact = /^([+-]?) ?(\d{1,4}) ?([dwmy]?)$/.exec(text);
  if (compact && (compact[1] || compact[3])) {
    const amount = Number(compact[2]) * (compact[1] === "-" ? -1 : 1);
    return move(today, { unit: unitLetters[compact[3]!] ?? "day", amount });
  }

  const counted = text.replace(/^in an? /, "in 1 ");
  const count = /\d+/.exec(counted)?.[0];
  if (count && count.length <= 4) {
    const template = lexicon.templates.get(templateOf(counted));
    if (template)
      return move(today, { unit: template.unit, amount: template.amount * Number(count) });
  }

  const words = tokensOf(text);
  const named = new Set(words.flatMap((word) => lexicon.weekdays.get(word) ?? []));
  if (named.size !== 1) return undefined;
  const [weekday] = named as Set<Weekday>;
  const rest = words.filter((word) => !lexicon.weekdays.has(word) && !lexicon.fillers.has(word));
  if (rest.length > 1) return undefined;
  const ahead = (weekday - weekdayOf(today) + 7) % 7;
  if (rest.length === 0) return today + ahead;
  if (sameStem(rest[0]!, lexicon.next)) return today + (ahead || 7);
  if (sameStem(rest[0]!, lexicon.last)) return today - ((7 - ahead) % 7 || 7);
  return undefined;
}

function readDay(text: string, lexicon: Lexicon, today: number): number | undefined {
  const direct = readPhrase(text, lexicon, today);
  if (direct !== undefined) return direct;
  const parts = readParts(text, lexicon);
  return parts && resolveParts(parts, today);
}

/** Day number for typed text, or undefined when it is not a date. */
export function parseDay(text: string, locale: string, today: number): number | undefined {
  const lexicon = lexiconFor(locale);
  return readDay(trimDots(normalize(text, lexicon.digits)), lexicon, today);
}

const rangeSeparators = [
  / ?[–—〜~] ?/,
  / (?:-|to|until|till|through|bis|a|al|au|ate|ta|tot|до|по|تا) /,
  /から/,
  /\//,
  / ?- ?/,
];

function readRange(
  left: string,
  right: string,
  lexicon: Lexicon,
  today: number,
): [number, number] | undefined {
  const from = readPhrase(left, lexicon, today);
  const to = readPhrase(right, lexicon, today);
  if (from !== undefined && to !== undefined) return [from, to];
  if (from !== undefined || to !== undefined) {
    const start = from ?? readDay(left, lexicon, today);
    const end = to ?? readDay(right, lexicon, today);
    return start !== undefined && end !== undefined ? [start, end] : undefined;
  }
  // "Jul 6 – 10, 2026" and "6.–10. Juli 2026": either side may lean on the other.
  const start = readParts(left, lexicon);
  const end = readParts(right, lexicon);
  if (!start || !end) return undefined;
  start.month ??= end.month;
  end.month ??= start.month;
  // "Dec 28 – Jan 3" crosses into the next year; "Jul 10 – Jul 6" is only written backwards.
  const wraps = () => start.month! - end.month! >= 6;
  if (start.year === undefined && end.year !== undefined) start.year = end.year - (wraps() ? 1 : 0);
  const first = resolveParts(start, today);
  if (first === undefined) return undefined;
  end.year ??= monthOf(first).year + (wraps() ? 1 : 0);
  const last = resolveParts(end, today);
  return last === undefined ? undefined : [first, last];
}

/** First and last day for typed text such as "Jul 6 – 10", "6.7. bis 10.7." or "today – friday". */
export function parseDayRange(
  text: string,
  locale: string,
  today: number,
): [number, number] | undefined {
  const lexicon = lexiconFor(locale);
  const plain = normalize(text, lexicon.digits);
  for (const separator of rangeSeparators) {
    const sides = plain.split(separator).map(trimDots);
    if (sides.length !== 2 || !sides[0] || !sides[1]) continue;
    const range = readRange(sides[0], sides[1], lexicon, today);
    if (range) return range[0] <= range[1] ? range : [range[1], range[0]];
  }
  return undefined;
}
