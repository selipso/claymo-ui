import { iconMarkups } from "../icons.ts";
import { fillTemplate, message } from "../locale.ts";
import { matchSuggestions, type Suggestion, type Suggestions } from "../suggestions.ts";
import { afterFormReset } from "./form.ts";
import { optionElement, popupId, setActiveOption } from "./listbox.ts";
import { onPressOutside, openPopup } from "./popup.ts";
import { disposableUpgrader } from "./upgrade.ts";

const OWNED = ["role", "aria-autocomplete", "aria-expanded", "aria-controls", "autocomplete"];

/**
 * Offers matching values under a text input. Nothing is picked unless the user moves to a
 * suggestion, so Enter still submits the form and any text is allowed. `read` runs on every
 * keystroke, so a framework can change the list at any time. `countText` ("{count} suggestions")
 * overrides the announced count, for pages rendered in another language than the script's.
 */
export function attachSuggestions(
  input: HTMLInputElement,
  read: () => Suggestions | undefined,
  countText?: string,
): () => void {
  const doc = input.ownerDocument;
  const anchor = input.closest<HTMLElement>(".clay-text-field__control") ?? input;
  const id = popupId("clay-suggest");
  const popup = doc.createElement("div");
  popup.className = "clay clay-popup";
  popup.popover = "manual";
  const list = doc.createElement("div");
  list.id = id;
  list.setAttribute("role", "listbox");
  popup.append(list);
  const status = doc.createElement("span");
  status.className = "clay-sr-only";
  status.setAttribute("role", "status");
  anchor.append(popup, status);

  const listeners = new AbortController();
  const { signal } = listeners;
  let closePopup: (() => void) | undefined;
  let stopOutside: (() => void) | undefined;
  let items: Suggestion[] = [];
  let rows: HTMLElement[] = [];
  let active = -1;
  let filling = false;
  /** What the open list was built from; anything else means it is out of date. */
  let shownFor: { source: Suggestions; text: string } | undefined;

  const previous = OWNED.map((name) => [name, input.getAttribute(name)] as const);

  input.setAttribute("role", "combobox");
  input.setAttribute("aria-autocomplete", "list");
  input.setAttribute("aria-expanded", "false");
  input.setAttribute("aria-controls", id);
  if (!input.hasAttribute("autocomplete")) input.autocomplete = "off";

  function close() {
    stopOutside?.();
    closePopup?.();
    stopOutside = closePopup = undefined;
    active = -1;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    status.textContent = "";
    shownFor = undefined;
  }

  /** The list or the text can change from outside (a prop, a script) while the popup is open. */
  function outdated() {
    return !!shownFor && (shownFor.source !== read() || shownFor.text !== input.value);
  }

  function show() {
    const suggestions = read();
    if (!suggestions || input.disabled || input.readOnly) return close();
    items = matchSuggestions(suggestions, input.value);
    if (items.length === 0) return close();
    shownFor = { source: suggestions, text: input.value };
    const label = input.labels?.[0];
    if (label) list.setAttribute("aria-labelledby", (label.id ||= `${id}-label`));
    else list.setAttribute("aria-label", input.getAttribute("aria-label") ?? "");
    const icons = iconMarkups(items.map((item) => item.label ?? item.value));
    rows = items.map((item, index) =>
      optionElement(doc, `${id}-${index}`, {
        label: item.label ?? item.value,
        description: item.description,
        icon: icons[index],
        query: input.value,
      }),
    );
    list.replaceChildren(...rows);
    setActiveOption(input, rows, (active = -1));
    input.setAttribute("aria-expanded", "true");
    const count = { count: items.length };
    status.textContent = countText ? fillTemplate(countText, count) : message("resultCount", count);
    closePopup ??= openPopup(anchor, popup);
    stopOutside ??= onPressOutside([anchor, popup], close);
  }

  function choose(index: number) {
    const item = items[index];
    if (!item) return;
    close();
    // The prototype setter: frameworks that track `value` on the instance still see a user change.
    const { set } = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
    set!.call(input, item.value);
    filling = true;
    input.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
    filling = false;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  input.addEventListener(
    "input",
    () => {
      if (!filling) show();
    },
    { signal },
  );
  input.addEventListener("click", () => (closePopup ? undefined : show()), { signal });
  input.addEventListener("blur", close, { signal });
  input.addEventListener(
    "keydown",
    (event) => {
      if (event.isComposing || event.defaultPrevented) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (!closePopup || outdated()) show();
        if (!closePopup) return;
        event.preventDefault();
        // One step past either end returns to the text itself.
        const count = items.length + 1;
        active = ((active + 1 + (event.key === "ArrowDown" ? 1 : -1) + count) % count) - 1;
        setActiveOption(input, rows, active);
      } else if (event.key === "Enter" && closePopup && active >= 0) {
        event.preventDefault();
        if (outdated()) show();
        else choose(active);
      } else if (event.key === "Escape" && closePopup) {
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    },
    { signal },
  );
  popup.addEventListener("mousedown", (event) => event.preventDefault(), { signal });
  popup.addEventListener(
    "click",
    (event) => {
      const row = (event.target as Element).closest<HTMLElement>("[role=option]");
      if (!row) return;
      if (outdated()) show();
      else choose(rows.indexOf(row));
    },
    { signal },
  );
  const detachReset = afterFormReset(input, close);
  if (doc.activeElement === input && input.value) show();

  return () => {
    close();
    detachReset();
    listeners.abort();
    popup.remove();
    status.remove();
    for (const [name, value] of previous) {
      if (value === null) input.removeAttribute(name);
      else input.setAttribute(name, value);
    }
  };
}

/** Server-rendered fields carry their list in `data-clay-suggestions`. */
export const upgradeSuggestions = disposableUpgrader<HTMLInputElement>(
  "input[data-clay-suggestions]",
  (input) => {
    let source: string | undefined;
    let parsed: Suggestions | undefined;
    const read = () => {
      const next = input.dataset.claySuggestions;
      if (next !== source) {
        source = next;
        parsed = next ? (JSON.parse(next) as Suggestions) : undefined;
      }
      return parsed;
    };
    return attachSuggestions(input, read, input.dataset.clayCountText);
  },
);
