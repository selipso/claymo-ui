import { onPressOutside, openPopup, type PopupOptions } from "./popup.ts";

const FOCUSABLE =
  'button:not(:disabled, [tabindex="-1"]), [href], input:not(:disabled), [tabindex="0"]';

export interface PopupDialogOptions extends PopupOptions {
  /** Presses here do not count as outside, e.g. the button that toggles the popup. */
  ignore?: readonly HTMLElement[];
  /** Escape was pressed: return focus. Other ways of closing leave focus where the user put it. */
  onEscape(): void;
  onClose(): void;
}

/**
 * A popup that takes focus: Tab stays inside, Escape and a press outside close it. Escape stops
 * here, so a dialog around the field stays open. Returns the close function.
 */
export function openPopupDialog(
  anchor: HTMLElement,
  popup: HTMLElement,
  { ignore = [], onEscape, onClose, ...placement }: PopupDialogOptions,
): () => void {
  const closePopup = openPopup(anchor, popup, placement);
  const listeners = new AbortController();
  const close = () => {
    if (listeners.signal.aborted) return;
    listeners.abort();
    stopOutside();
    closePopup();
    onClose();
  };
  const stopOutside = onPressOutside([popup, ...ignore], close);
  popup.addEventListener(
    "keydown",
    (event) => {
      if (event.defaultPrevented) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close();
        onEscape();
      } else if (event.key === "Tab") {
        const stops = [...popup.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
          (element) => element.offsetParent !== null,
        );
        // Every step is taken here: Safari skips buttons by default and would leave the popup.
        const at = stops.indexOf(popup.ownerDocument.activeElement as HTMLElement);
        const step = event.shiftKey ? -1 : 1;
        event.preventDefault();
        stops[at < 0 ? 0 : (at + step + stops.length) % stops.length]?.focus();
      }
    },
    { signal: listeners.signal },
  );
  return close;
}
