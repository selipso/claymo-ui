// Every string Claymo writes itself, in one table. Server-safe: no DOM access.

export interface ClayMessages {
  close: string;
  loading: string;
  /** `{label}`: the removed chip or file. */
  remove: string;
  selectValue: string;
  noOptions: string;
  /** `{input}`: the typed text. */
  addOption: string;
  /** `{count}` options or suggestions. */
  resultCount: string;
  error: string;
  info: string;
  success: string;
  warning: string;
  noRows: string;
  noResults: string;
  loadingRows: string;
  search: string;
  searchPlaceholder: string;
  selectAllRows: string;
  /** `{row}`: the row header. */
  selectRow: string;
  /** `{count}` selected rows. */
  rowsSelected: string;
  rowsPerPage: string;
  /** `{from}`, `{to}` and `{count}`. */
  displayedRows: string;
  previousPage: string;
  nextPage: string;
  previousMonth: string;
  nextMonth: string;
  chooseDate: string;
  chooseDateRange: string;
  today: string;
  clear: string;
  startDate: string;
  endDate: string;
  invalidDate: string;
  dateUnavailable: string;
  noEvents: string;
  allDay: string;
  /** `{count}` events hidden in a calendar day. */
  moreEvents: string;
  /** `{count}` events on a day, announced with its date. */
  eventCount: string;
  month: string;
  agenda: string;
  noSlots: string;
  availableTimes: string;
  /** `{zone}`: a time zone name. */
  timesInZone: string;
  nextAvailable: string;
  /** `{title}`: the other events at the same time. */
  conflictsWith: string;
  /** `{names}`: people who cannot attend a time. */
  slotWithout: string;
  bestTime: string;
  /** Names the control that switches between month and agenda. */
  calendarView: string;
  /** Spoken after the date of a calendar day with a dot. */
  marked: string;
  openMenu: string;
}

export const messagesEn: ClayMessages = {
  close: "Close",
  loading: "Loading",
  remove: "Remove {label}",
  selectValue: "Select a value.",
  noOptions: "No options",
  addOption: 'Add "{input}"',
  resultCount: "{count} suggestions",
  error: "Error",
  info: "Info",
  success: "Success",
  warning: "Warning",
  noRows: "No rows",
  noResults: "No results found.",
  loadingRows: "Loading…",
  search: "Search",
  searchPlaceholder: "Search…",
  selectAllRows: "Select all rows",
  selectRow: "Select {row}",
  rowsSelected: "{count} selected",
  rowsPerPage: "Rows per page:",
  displayedRows: "{from}–{to} of {count}",
  previousPage: "Go to previous page",
  nextPage: "Go to next page",
  previousMonth: "Previous month",
  nextMonth: "Next month",
  chooseDate: "Choose date",
  chooseDateRange: "Choose dates",
  today: "Today",
  clear: "Clear",
  startDate: "Start date",
  endDate: "End date",
  invalidDate: "Enter a valid date.",
  dateUnavailable: "That date is not available.",
  noEvents: "No events",
  allDay: "All day",
  moreEvents: "+{count} more",
  eventCount: "{count} events",
  month: "Month",
  agenda: "Agenda",
  noSlots: "No times available",
  availableTimes: "Available times",
  timesInZone: "Times shown in {zone}",
  nextAvailable: "Next available",
  conflictsWith: "Conflicts with {title}",
  slotWithout: "Without {names}",
  bestTime: "Best time",
  calendarView: "View",
  marked: "Marked",
  openMenu: "Open menu",
};

const packs = new Map<string, Partial<ClayMessages>>([["en", messagesEn]]);
let current = "en";

/** Registers strings for a language. Missing keys fall back to English. */
export function defineMessages(locale: string, messages: Partial<ClayMessages>): void {
  packs.set(locale, { ...packs.get(locale), ...messages });
}

/**
 * Sets the language of Claymo's own strings and of its date formatting. Call it once, in code that
 * runs on both the server and the client. `claymo({ locale })` does this for Astro.
 */
export function setLocale(locale: string, messages?: Partial<ClayMessages>): void {
  if (messages) defineMessages(locale, messages);
  current = locale;
}

export function getLocale(): string {
  return current;
}

/** Fills `{name}` placeholders; unknown ones are left as written. */
export function fillTemplate(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    Object.hasOwn(values, key) ? String(values[key]) : match,
  );
}

/** One of Claymo's strings: exact locale, then its language ("pt-BR" → "pt"), then English. */
export function message(
  key: keyof ClayMessages,
  values: Record<string, string | number> = {},
  locale: string = current,
): string {
  const template =
    packs.get(locale)?.[key] ?? packs.get(locale.split("-")[0]!)?.[key] ?? messagesEn[key];
  return fillTemplate(template, values);
}
