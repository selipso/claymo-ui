import { sliderPercent } from "../input.ts";
import { afterFormReset } from "./form.ts";
import { disposableUpgrader } from "./upgrade.ts";

export * from "./autocomplete.ts";
export * from "./popup.ts";
export * from "./select.ts";
export * from "./suggestions.ts";
export { afterFormReset };

export type TextControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

function readSelection(control: TextControl): {
  start: number;
  end: number;
  direction: "forward" | "backward" | "none" | undefined;
} | null {
  if (!("setSelectionRange" in control) || typeof control.setSelectionRange !== "function") {
    return null;
  }
  try {
    const start = control.selectionStart;
    const end = control.selectionEnd;
    if (start === null || end === null) return null;
    return {
      start,
      end,
      direction: control.selectionDirection ?? undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Sync a controlled native form element's value without unnecessary assignments, preserving and
 * clamping cursor selection and scroll position while the control is focused.
 */
export function syncControlValue(control: TextControl, nextValue: string): void {
  if (control.value === nextValue) return;
  const focused = control.ownerDocument?.activeElement === control;
  const selection = focused ? readSelection(control) : null;
  const scrollTop = focused && typeof control.scrollTop === "number" ? control.scrollTop : null;
  const scrollLeft = focused && typeof control.scrollLeft === "number" ? control.scrollLeft : null;

  control.value = nextValue;

  if (focused && selection && "setSelectionRange" in control) {
    const max = nextValue.length;
    const start = Math.min(selection.start, max);
    const end = Math.min(selection.end, max);
    try {
      control.setSelectionRange(start, end, selection.direction);
    } catch {
      // Some input types disallow programmatic selection ranges.
    }
    if (scrollTop !== null) control.scrollTop = scrollTop;
    if (scrollLeft !== null) control.scrollLeft = scrollLeft;
  }
}

export const upgradeSliders = disposableUpgrader<HTMLElement>("[data-clay-slider]", (root) => {
  const input = root.querySelector<HTMLInputElement>(".clay-slider__input");
  if (!input) return;
  const label = root.querySelector(".clay-slider__bubble");
  const ticks = root.querySelectorAll<HTMLElement>(".clay-slider__tick");

  const sync = () => {
    const value = input.valueAsNumber;
    const percent = sliderPercent(value, Number(input.min), Number(input.max));
    root.style.setProperty("--clay-slider-percent", String(percent));
    if (label && label.textContent !== input.value) label.textContent = input.value;
    for (const tick of ticks)
      tick.toggleAttribute("data-active", Number(tick.dataset.value) <= value);
  };

  input.addEventListener("input", sync);
  input.addEventListener("change", sync);
  const detachReset = afterFormReset(input, sync);
  sync();
  return () => {
    input.removeEventListener("input", sync);
    input.removeEventListener("change", sync);
    detachReset();
  };
});
