import { dayOf, isoOf, startOfMonth, shiftMonths, today } from "../calendar-dates.ts";
import {
  calendarHtml,
  calendarState,
  chooseDay,
  currentValue,
  dayForKey,
  focusDay,
  readValue,
  weekStart,
  type CalendarOptions,
} from "../calendar-view.ts";
import { afterFormReset } from "./form.ts";
import { morph } from "./morph.ts";

/** Drives one component's markup. Bridges call `update` with every new set of props. */
export interface ViewController<Options> {
  update(options: Options): void;
  destroy(): void;
}

export const isRtl = (element: Element): boolean =>
  element.ownerDocument.defaultView?.getComputedStyle(element).direction === "rtl";

/** The day a pointer or focus event happened on. */
export function eventDay(event: Event): number | undefined {
  const cell = event.target instanceof Element ? event.target.closest("[data-date]") : null;
  return dayOf(cell?.getAttribute("data-date"));
}

/** Runs the Calendar inside `root`, which already holds its server markup or is empty. */
export function attachCalendar(
  root: HTMLElement,
  options: CalendarOptions,
  onChange: (event: Event, value: string) => void,
  /** Also hears a click on the value that is already selected. */
  onChoose?: (event: Event, value: string) => void,
): ViewController<CalendarOptions> & { focus(): void } {
  const now = () => dayOf(today())!;
  let props = options;
  let internal = options.defaultValue;
  let state = calendarState(options, now());
  const listeners = new AbortController();
  const { signal } = listeners;

  const resolved = (): CalendarOptions => ({
    ...props,
    value: props.value === undefined ? internal : props.value,
  });

  function render() {
    const active = root.ownerDocument.activeElement;
    const onDay = active?.matches("[data-date]") && root.contains(active);
    morph(root, calendarHtml(resolved(), state));
    // The focused element can show another date now: follow the day, not the position.
    if (onDay) focusCurrent();
  }

  function focusCurrent() {
    root.querySelector<HTMLElement>(`[data-date="${isoOf(state.focused)}"]`)?.focus();
  }

  function choose(event: Event, day: number) {
    const chosen = chooseDay(resolved(), state, day);
    const { value } = chosen;
    const changed = value !== undefined && value !== resolved().value;
    state = chosen.state;
    if (changed && props.value === undefined) internal = value;
    render();
    focusCurrent();
    if (changed) onChange(event, value);
    if (value !== undefined) onChoose?.(event, value);
  }

  root.addEventListener(
    "click",
    (event) => {
      const day = eventDay(event);
      if (day !== undefined) return choose(event, day);
      const step = (event.target as Element).closest<HTMLElement>("[data-step]");
      if (!step || step.ariaDisabled === "true") return;
      state = focusDay(props, state, shiftMonths(state.focused, Number(step.dataset.step)));
      render();
    },
    { signal },
  );
  root.addEventListener(
    "keydown",
    (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const day = eventDay(event);
      if (day === undefined) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (!event.repeat) choose(event, day);
        return;
      }
      if (event.key === "Escape" && state.anchor !== undefined) {
        // Gives up the open range first; the next Escape closes a surrounding popup.
        event.preventDefault();
        state = { ...state, anchor: undefined, hovered: undefined };
        return render();
      }
      const target = dayForKey(event, day, weekStart(props), isRtl(root));
      if (target === undefined) return;
      event.preventDefault();
      state = focusDay(props, state, target);
      render();
    },
    { signal },
  );
  root.addEventListener(
    "pointerover",
    (event) => {
      if (state.anchor === undefined || event.pointerType === "touch") return;
      const hovered = eventDay(event);
      if (hovered === undefined || hovered === state.hovered) return;
      state = { ...state, hovered };
      render();
    },
    { signal },
  );

  // The grid has no form control of its own, so it follows the form around it.
  const detachReset = afterFormReset(
    {
      get form() {
        return root.closest("form");
      },
      getRootNode: () => root.getRootNode(),
    },
    () => {
      internal = options.defaultValue;
      state = calendarState(resolved(), now());
      render();
    },
  );

  render();
  return {
    focus: focusCurrent,
    update(next) {
      if (next === props) return;
      const before = currentValue(resolved());
      // Without `value` the component is its own again, starting from what it shows.
      if (props.value !== undefined) internal = props.value;
      props = next;
      const { value, range } = resolved();
      if (value !== before) {
        // A value from outside is brought into view. For a range the user just chose, the focused
        // day is one of its ends or its month is showing, and focus stays there.
        const days = readValue(value, range);
        const inView =
          !days ||
          days.includes(state.focused) ||
          (range && startOfMonth(days[0]) === startOfMonth(state.focused));
        state = { focused: inView ? state.focused : days[0], today: state.today };
      }
      state = { ...focusDay(props, state, state.focused), hovered: state.hovered };
      render();
    },
    destroy() {
      listeners.abort();
      detachReset();
    },
  };
}
