import { dayOf, formatDay, isoOf, shiftMonths, startOfMonth, today } from "../calendar-dates.ts";
import { dayForKey, weekStart } from "../calendar-view.ts";
import {
  eventCalendarHtml,
  eventCalendarState,
  eventDayHtml,
  type EventCalendarModel,
  type EventCalendarView,
} from "../event-calendar.ts";
import { getLocale } from "../locale.ts";
import { eventDay, isRtl, type ViewController } from "./calendar-grid.ts";
import { morph } from "./morph.ts";
import { openPopupDialog } from "./popup-dialog.ts";

export interface EventCalendarHandlers {
  eventClick(event: Event, id: string): void;
  dateChange(event: Event, date: string): void;
  viewChange(event: Event, view: EventCalendarView): void;
}

/** Runs the EventCalendar inside `root`, which already holds its server markup. */
export function attachEventCalendar(
  root: HTMLElement,
  options: EventCalendarModel,
  handlers: EventCalendarHandlers,
): ViewController<EventCalendarModel> {
  const now = () => dayOf(today(props.timeZone))!;
  let props = options;
  let state = eventCalendarState(options, now());
  let closeDialog: (() => void) | undefined;
  let openedDay: number | undefined;
  const listeners = new AbortController();
  const { signal } = listeners;

  const cell = (day: number) => root.querySelector<HTMLElement>(`[data-date="${isoOf(day)}"]`);

  function render() {
    const active = root.ownerDocument.activeElement;
    const onDay = active?.matches("[role=gridcell]") && root.contains(active);
    morph(root, eventCalendarHtml(props, state));
    // The focused element now shows another date: follow the day, not the position.
    if (onDay) cell(state.day)?.focus();
  }

  /** Selects a day. When the parent controls `date`, the view follows once it accepts. */
  function select(event: Event, day: number) {
    if (day === state.day) return;
    if (props.date === undefined) state = { ...state, day };
    render();
    handlers.dateChange(event, isoOf(day));
  }

  /** Shows a day in full: the list under the grid on narrow layouts, a popup on wide ones. */
  function openDay(event: Event, day: number) {
    const sameMonth = startOfMonth(day) === startOfMonth(state.day);
    select(event, day);
    const list = root.querySelector<HTMLElement>(".clay-event-calendar__day");
    const anchor = cell(day);
    if (!sameMonth || !anchor || !list || list.offsetParent !== null) return;
    closeDialog?.();
    const popup = root.querySelector<HTMLElement>("[role=dialog]")!;
    popup.setAttribute("aria-label", formatDay(day, "full", props.locale ?? getLocale()));
    popup.innerHTML = eventDayHtml(props, day);
    openedDay = day;
    closeDialog = openPopupDialog(anchor, popup, {
      onEscape: () => anchor.focus(),
      onClose: () => (closeDialog = openedDay = undefined),
    });
    popup.querySelector<HTMLElement>("[data-close]")!.focus();
  }

  function closeToDay() {
    const day = openedDay;
    closeDialog?.();
    if (day !== undefined) cell(day)?.focus();
  }

  root.addEventListener(
    "click",
    (event) => {
      const target = event.target as Element;
      const button = target.closest<HTMLElement>("button");
      const day = eventDay(event);
      if (button?.dataset.event !== undefined) {
        if (props.interactive) {
          // Back to the grid first, so a dialog opened by the handler returns focus there.
          if (closeDialog && button.closest("[role=dialog]")) closeToDay();
          handlers.eventClick(event, button.dataset.event);
        } else if (day !== undefined) openDay(event, day);
      } else if (button?.hasAttribute("data-close")) {
        closeToDay();
      } else if (button?.dataset.view) {
        const view = button.dataset.view as EventCalendarView;
        if (view === state.view) return;
        if (props.view === undefined) state = { ...state, view };
        render();
        handlers.viewChange(event, view);
      } else if (button?.dataset.step)
        select(event, shiftMonths(state.day, Number(button.dataset.step)));
      else if (button?.hasAttribute("data-today")) select(event, now());
      else if (button?.hasAttribute("data-more")) openDay(event, day!);
      else if (day !== undefined) select(event, day);
    },
    { signal },
  );
  root.addEventListener(
    "keydown",
    (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (!(event.target as Element).matches("[role=gridcell]")) return;
      const day = eventDay(event)!;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (!event.repeat) openDay(event, day);
        return;
      }
      const next = dayForKey(event, day, weekStart(props), isRtl(root));
      if (next === undefined) return;
      event.preventDefault();
      select(event, next);
    },
    { signal },
  );

  render();
  return {
    update(next) {
      if (next === props) return;
      props = next;
      state = {
        day: dayOf(props.date) ?? state.day,
        view: props.view ?? state.view,
        today: now(),
      };
      render();
      if (openedDay !== undefined)
        morph(root.querySelector("[role=dialog]")!, eventDayHtml(props, openedDay));
    },
    destroy() {
      closeDialog?.();
      listeners.abort();
    },
  };
}
