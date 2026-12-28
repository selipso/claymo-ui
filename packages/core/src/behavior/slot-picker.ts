import { currentValue } from "../calendar-view.ts";
import { slotPickerHtml, type SlotPickerModel } from "../scheduling.ts";
import type { ViewController } from "./calendar-grid.ts";
import { afterFormReset } from "./form.ts";
import { morph } from "./morph.ts";

/** Runs the SlotPicker inside `root`, which already holds its server markup. */
export function attachSlotPicker(
  root: HTMLElement,
  options: SlotPickerModel,
  onChange: (event: Event, value: string) => void,
): ViewController<SlotPickerModel> {
  let props = options;
  let internal = options.defaultValue;
  let day: string | undefined;
  const listeners = new AbortController();
  const { signal } = listeners;

  function render() {
    const value = props.value === undefined ? internal : props.value;
    morph(root, slotPickerHtml({ ...props, value }, { now: new Date().toISOString(), day }));
  }

  root.addEventListener(
    "change",
    (event) => {
      const { value } = event.target as HTMLInputElement;
      if (props.value === undefined) internal = value;
      render();
      onChange(event, value);
    },
    { signal },
  );
  root.addEventListener(
    "click",
    (event) => {
      const button = (event.target as Element).closest<HTMLElement>("button[data-day]");
      if (!button) return;
      day = button.dataset.day;
      render();
    },
    { signal },
  );
  const detachReset = afterFormReset(
    {
      get form() {
        // Radios without a name belong to no form, so that they are not submitted.
        return root.querySelector("input")?.form ?? root.closest("form");
      },
      getRootNode: () => root.getRootNode(),
    },
    () => {
      internal = options.defaultValue;
      day = undefined;
      render();
    },
  );

  /** The open day can be past the end of the strip. Scrolls the strip only, never the page. */
  function revealDay() {
    const strip = root.querySelector<HTMLElement>(".clay-slot-picker__strip");
    const button = strip?.querySelector("[aria-pressed=true]");
    if (!strip || !button) return;
    const box = button.getBoundingClientRect();
    const view = strip.getBoundingClientRect();
    strip.scrollLeft += box.left + box.width / 2 - view.left - view.width / 2;
  }

  render();
  revealDay();
  return {
    update(next) {
      if (next === props) return;
      const moved = currentValue(next) !== currentValue(props);
      // The user may have chosen on another day than the one the strip opened with.
      if (moved) day = undefined;
      // Without `value` the component is its own again, starting from what it shows.
      if (props.value !== undefined) internal = props.value;
      props = next;
      render();
      if (moved) revealDay();
    },
    destroy() {
      listeners.abort();
      detachReset();
    },
  };
}
