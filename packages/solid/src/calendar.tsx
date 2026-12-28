import {
  attachCalendar,
  attachDatePicker,
  attachEventCalendar,
  attachSlotPicker,
  type ViewController,
} from "@claymo/core/behavior/calendar";
import {
  calendarHtml,
  calendarOptionNames,
  datePickerHtml,
  datePickerOptionNames,
  eventCalendarHtml,
  eventCalendarOptionNames,
  slotPickerHtml,
  slotPickerOptionNames,
  type CalendarOptions,
  type DatePickerModel,
  type DatePickerOptions,
  type EventCalendarModel,
  type EventCalendarOptions,
  type EventCalendarView,
  type SlotPickerModel,
  type SlotPickerOptions,
} from "@claymo/core/calendar";
import type { JSX } from "@solidjs/web";
import { createEffect, createMemo, createUniqueId, deep, onSettled, untrack } from "solid-js";
import { omit } from "./shared.js";

export type {
  CalendarEvent,
  DatePreset,
  EventCalendarView,
  SlotPerson,
} from "@claymo/core/calendar";

type RootAttributes<Options> = Omit<
  JSX.HTMLAttributes<HTMLDivElement>,
  keyof Options | "role" | "children" | "onChange"
>;

/** The options among the props, following changes inside stores too. */
function readOptions<Props extends object, Name extends keyof Props>(
  props: Props,
  names: readonly Name[],
): Pick<Props, Name> {
  const options = {} as Pick<Props, Name>;
  for (const name of names) {
    const value = props[name];
    options[name] = (
      value !== null && typeof value === "object" ? deep(value) : value
    ) as typeof value;
  }
  return options;
}

/** Core renders the markup once; from then on its controller owns it and receives new options. */
function View<Options extends object>(props: {
  root: JSX.HTMLAttributes<HTMLDivElement>;
  name: string;
  options: () => Options;
  html: (options: Options) => string;
  attach: (root: HTMLElement, options: Options) => ViewController<Options>;
}) {
  const options = createMemo(() => props.options());
  const initial = untrack(() => props.html(options()));
  const rest = omit(props.root, ["class", "ref"]);
  let root!: HTMLDivElement;
  const capture = (element: HTMLDivElement) => {
    root = element;
  };
  let controller: ViewController<Options> | undefined;
  onSettled(() => {
    controller = props.attach(root, untrack(options));
    return controller.destroy;
  });
  createEffect(options, (next) => controller?.update(next));
  return (
    <div
      {...rest}
      ref={[capture, props.root.ref]}
      class={[props.name, props.root.class]}
      innerHTML={initial}
    />
  );
}

export interface CalendarProps extends RootAttributes<CalendarOptions>, CalendarOptions {
  /** Called with the chosen date, or `start/end` with `range`. */
  onChange?: (event: Event, value: string) => void;
}

/** A month grid for choosing a day or a range. */
export function Calendar(props: CalendarProps) {
  return (
    <View
      root={omit(props, [...calendarOptionNames, "onChange"])}
      name="clay-calendar"
      options={() => readOptions(props, calendarOptionNames)}
      html={calendarHtml}
      attach={(root, options: CalendarOptions) =>
        attachCalendar(root, options, (event, value) => props.onChange?.(event, value))
      }
    />
  );
}

export interface DatePickerProps extends RootAttributes<DatePickerOptions>, DatePickerOptions {
  /** Called with the date, `start/end` with `range`, or null when cleared. */
  onChange?: (event: Event, value: string | null) => void;
}

/** A text field that reads typed dates, with a calendar popup. */
export function DatePicker(props: DatePickerProps) {
  const uid = `clay-date-${createUniqueId()}`;
  return (
    <View
      root={omit(props, [...datePickerOptionNames, "onChange"])}
      name="clay-date-picker"
      options={() => ({ ...readOptions(props, datePickerOptionNames), id: props.id ?? uid })}
      html={datePickerHtml}
      attach={(root, options: DatePickerModel) =>
        attachDatePicker(root, options, (event, value) => props.onChange?.(event, value))
      }
    />
  );
}

export interface EventCalendarProps
  extends RootAttributes<EventCalendarOptions>, EventCalendarOptions {
  /** Called with the event's id. Without it, choosing an event in the month grid opens its day. */
  onEventClick?: (event: Event, id: string) => void;
  /** Called when the selected day changes, also when moving to another month. */
  onDateChange?: (event: Event, date: string) => void;
  onViewChange?: (event: Event, view: EventCalendarView) => void;
}

/** Events by month or as an agenda. */
export function EventCalendar(props: EventCalendarProps) {
  return (
    <View
      root={omit(props, [
        ...eventCalendarOptionNames,
        "onEventClick",
        "onDateChange",
        "onViewChange",
      ])}
      name="clay-event-calendar"
      options={() => ({
        ...readOptions(props, eventCalendarOptionNames),
        interactive: !!props.onEventClick,
      })}
      html={eventCalendarHtml}
      attach={(root, options: EventCalendarModel) =>
        attachEventCalendar(root, options, {
          eventClick: (event, id) => props.onEventClick?.(event, id),
          dateChange: (event, date) => props.onDateChange?.(event, date),
          viewChange: (event, view) => props.onViewChange?.(event, view),
        })
      }
    />
  );
}

export interface SlotPickerProps extends RootAttributes<SlotPickerOptions>, SlotPickerOptions {
  /** Called with the start of the chosen time, e.g. `2026-07-06T14:00Z`. */
  onChange?: (event: Event, value: string) => void;
}

/** Times when everyone is free, as a radio group. */
export function SlotPicker(props: SlotPickerProps) {
  const uid = `clay-slots-${createUniqueId()}`;
  return (
    <View
      root={omit(props, [...slotPickerOptionNames, "onChange"])}
      name="clay-slot-picker"
      options={() => ({ ...readOptions(props, slotPickerOptionNames), id: uid })}
      html={slotPickerHtml}
      attach={(root, options: SlotPickerModel) =>
        attachSlotPicker(root, options, (event, value) => props.onChange?.(event, value))
      }
    />
  );
}
