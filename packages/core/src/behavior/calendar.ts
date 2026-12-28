import { currentValue, type CalendarOptions } from "../calendar-view.ts";
import type { DatePickerModel, DatePickerOptions } from "../date-picker.ts";
import type {
  EventCalendarModel,
  EventCalendarOptions,
  EventCalendarView,
} from "../event-calendar.ts";
import type { SlotPickerModel, SlotPickerOptions } from "../scheduling.ts";
import { attachCalendar, type ViewController } from "./calendar-grid.ts";
import { attachDatePicker } from "./date-picker.ts";
import { attachEventCalendar } from "./event-calendar.ts";
import { CHANGE_EVENT, type ClayChangeEvent } from "./events.ts";
import { attachSlotPicker } from "./slot-picker.ts";
import { disposableUpgrader } from "./upgrade.ts";

export { attachCalendar, attachDatePicker, attachEventCalendar, attachSlotPicker };
export type { ViewController };
export type { EventCalendarHandlers } from "./event-calendar.ts";

export { CHANGE_EVENT as DATE_CHANGE_EVENT };
/** From Calendar and DatePicker (a date, range or null) and SlotPicker (a start instant). */
export type DateChangeEvent = ClayChangeEvent<string | null>;
export type EventClickEvent = CustomEvent<{ id: string }>;
export type VisibleDateChangeEvent = CustomEvent<{ date: string }>;
export type ViewChangeEvent = CustomEvent<{ view: EventCalendarView }>;

declare global {
  interface HTMLElementEventMap {
    "clay-event-click": EventClickEvent;
    "clay-date-change": VisibleDateChangeEvent;
    "clay-view-change": ViewChangeEvent;
  }
}

/** Server-rendered roots carry their options as JSON in one attribute. */
function optionsUpgrader<Options>(
  component: string,
  name: string,
  /** In server markup a value is where the component starts, not one the page controls. */
  uncontrolled: (options: Options) => Options,
  attach: (root: HTMLElement, options: Options) => ViewController<Options>,
) {
  const attached = new WeakMap<
    Element,
    { options: Options; controller: ViewController<Options> }
  >();
  const upgrade = disposableUpgrader<HTMLElement>(`[${name}]`, (root) => {
    const options = uncontrolled(JSON.parse(root.getAttribute(name)!) as Options);
    const controller = attach(root, options);
    attached.set(root, { options, controller });
    return controller.destroy;
  });

  /** Merges options into a rendered component; `state` is shown now and can still be changed there. */
  function change(element: Element, options: Partial<Options>, state: Partial<Options>) {
    const root = element.closest(`[${name}]`);
    // A page script can run before the component's own.
    if (root?.parentNode && !attached.has(root)) upgrade(root.parentNode);
    const entry = root && attached.get(root);
    if (!entry) throw new Error(`This element is not inside a rendered ${component}.`);
    entry.options = { ...entry.options, ...options };
    entry.controller.update({ ...entry.options, ...state });
    entry.controller.update(entry.options);
  }
  return { upgrade, change };
}

const withDefaultValue = <Options extends { value?: string | null; defaultValue?: string | null }>(
  options: Options,
): Options => ({ ...options, defaultValue: currentValue(options), value: undefined });

function emit(root: HTMLElement, type: string, detail: Record<string, unknown>): void {
  root.dispatchEvent(new CustomEvent(type, { bubbles: true, detail }));
}

const calendars = optionsUpgrader<CalendarOptions>(
  "Calendar",
  "data-clay-calendar",
  withDefaultValue,
  (root, options) =>
    attachCalendar(root, options, (_event, value) => emit(root, CHANGE_EVENT, { value })),
);

const datePickers = optionsUpgrader<DatePickerModel>(
  "DatePicker",
  "data-clay-date-picker",
  withDefaultValue,
  (root, options) =>
    attachDatePicker(root, options, (_event, value) => emit(root, CHANGE_EVENT, { value })),
);

const slotPickers = optionsUpgrader<SlotPickerModel>(
  "SlotPicker",
  "data-clay-slot-picker",
  withDefaultValue,
  (root, options) =>
    attachSlotPicker(root, options, (_event, value) => emit(root, CHANGE_EVENT, { value })),
);

const eventCalendars = optionsUpgrader<EventCalendarModel>(
  "EventCalendar",
  "data-clay-event-calendar",
  ({ date, defaultDate, view, defaultView, ...options }) => ({
    ...options,
    defaultDate: date ?? defaultDate,
    defaultView: view ?? defaultView,
  }),
  (root, options) =>
    attachEventCalendar(root, options, {
      eventClick: (_event, id) => emit(root, "clay-event-click", { id }),
      dateChange: (_event, date) => emit(root, "clay-date-change", { date }),
      viewChange: (_event, view) => emit(root, "clay-view-change", { view }),
    }),
);

export const upgradeCalendars = calendars.upgrade;
export const upgradeDatePickers = datePickers.upgrade;
export const upgradeSlotPickers = slotPickers.upgrade;
export const upgradeEventCalendars = eventCalendars.upgrade;

/*
 * Changing server-rendered components from a page script. Pass the component's element, or any
 * element inside it, and the props to change; the others keep their values. The user can still
 * change a value set here, and no change event fires for it.
 */

type Changes<Options> = Omit<Partial<Options>, "defaultValue" | "defaultDate" | "defaultView">;

/** `updateCalendar(element, { value: "2026-07-06", max: "2026-08-31" })` */
export function updateCalendar(
  element: Element,
  { value, ...options }: Changes<CalendarOptions>,
): void {
  calendars.change(element, options, value === undefined ? {} : { value });
}

/** `updateDatePicker(input, { value: null, disabledDates: taken })` */
export function updateDatePicker(
  element: Element,
  { value, ...options }: Changes<Omit<DatePickerOptions, "id">>,
): void {
  datePickers.change(element, options, value === undefined ? {} : { value });
}

/** `updateSlotPicker(element, { duration: 60 })` */
export function updateSlotPicker(
  element: Element,
  { value, ...options }: Changes<SlotPickerOptions>,
): void {
  slotPickers.change(element, options, value === undefined ? {} : { value });
}

/** `updateEventCalendar(element, { events, date: "2026-07-06" })` */
export function updateEventCalendar(
  element: Element,
  { date, view, ...options }: Changes<EventCalendarOptions>,
): void {
  eventCalendars.change(element, options, { ...(date && { date }), ...(view && { view }) });
}
