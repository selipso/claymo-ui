// Gives a native <select> a Claymo listbox. The <select> stays in the form as the value, the
// validation and the visible text; a transparent combobox button on top takes over interaction, so
// the browser's own menu never opens and nothing moves when the page becomes interactive.
import { iconMarkups } from "../icons.ts";
import { message } from "../locale.ts";
import { matchScore, searchEntry } from "../search.ts";
import { afterFormReset } from "./form.ts";
import { optionElement, popupId, setActiveOption } from "./listbox.ts";
import { onPressOutside, openPopup } from "./popup.ts";
import { disposableUpgrader } from "./upgrade.ts";

export interface SelectController {
  /** Re-reads the select. Only needed after changing an option's `selected` from script. */
  sync(): void;
  destroy(): void;
}

const controllers = new WeakMap<HTMLSelectElement, SelectController>();
const COPIED = ["aria-label", "aria-describedby", "aria-invalid", "aria-errormessage"] as const;

/** Upgrades one single-choice select. Lists (`multiple` or `size` above 1) stay native. */
export function attachSelect(select: HTMLSelectElement): SelectController {
  const existing = controllers.get(select);
  if (existing) return existing;
  const host = select.parentElement;
  if (!host || select.multiple || select.size > 1) return { sync() {}, destroy() {} };

  const doc = select.ownerDocument;
  const view = doc.defaultView ?? window;
  const id = popupId("clay-select");
  const trigger = doc.createElement("button");
  trigger.type = "button";
  trigger.id = `${id}-trigger`;
  trigger.className = "clay-select__trigger";
  trigger.setAttribute("role", "combobox");
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", id);
  const valueText = doc.createElement("span");
  valueText.className = "clay-sr-only";
  trigger.append(valueText);

  const popup = doc.createElement("div");
  popup.id = id;
  popup.className = "clay clay-popup clay-select__popup";
  popup.setAttribute("role", "listbox");
  popup.tabIndex = -1;
  popup.popover = "manual";

  const error = doc.createElement("p");
  error.id = `${id}-error`;
  error.className = "clay-select__error";
  error.hidden = true;

  const previous = {
    tabindex: select.getAttribute("tabindex"),
    "aria-hidden": select.getAttribute("aria-hidden"),
  };
  const listeners = new AbortController();
  const { signal } = listeners;
  let closePopup: (() => void) | undefined;
  let stopOutside: (() => void) | undefined;
  let options: HTMLOptionElement[] = [];
  let rows: HTMLElement[] = [];
  let active = -1;
  let typed = "";
  let typedAt = 0;

  const isDisabled = (option: HTMLOptionElement) =>
    option.disabled || !!option.closest<HTMLOptGroupElement>("optgroup")?.disabled;
  const visibleOptions = () =>
    [...select.options].filter((option) => !option.hidden && !option.closest("optgroup[hidden]"));
  const labelOf = (option: HTMLOptionElement) => option.label || option.text;

  function sync() {
    clearError();
    const selected = select.selectedOptions[0];
    const text = selected ? labelOf(selected) : "";
    if (valueText.textContent !== text) valueText.textContent = text;
    select.toggleAttribute("data-clay-empty", !select.value);
    trigger.disabled = select.disabled;
    const label = select.labels[0];
    const labelledBy =
      select.getAttribute("aria-labelledby") ??
      (label && !select.hasAttribute("aria-label") ? (label.id ||= `${id}-label`) : null);
    const attrs: Record<string, string | null> = {
      "aria-labelledby": labelledBy,
      "aria-required": select.required ? "true" : null,
    };
    for (const name of COPIED) attrs[name] = select.getAttribute(name);
    if (!error.hidden) {
      attrs["aria-invalid"] = "true";
      attrs["aria-describedby"] = [attrs["aria-describedby"], error.id].filter(Boolean).join(" ");
    }
    for (const [name, value] of Object.entries(attrs)) {
      if (value === null) trigger.removeAttribute(name);
      else trigger.setAttribute(name, value!);
      if (name === "aria-label" || name === "aria-labelledby") {
        if (value === null) popup.removeAttribute(name);
        else popup.setAttribute(name, value!);
      }
    }
    if (closePopup) render();
  }

  function render() {
    options = visibleOptions();
    const icons = iconMarkups(options.map(labelOf));
    let group: { source: HTMLOptGroupElement; element: HTMLElement } | undefined;
    const content: HTMLElement[] = [];
    rows = options.map((option, index) => {
      const row = optionElement(doc, `${id}-${index}`, {
        label: labelOf(option),
        selected: option.selected,
        disabled: isDisabled(option),
        icon: icons[index],
      });
      const source = option.closest("optgroup");
      if (!source) {
        group = undefined;
        content.push(row);
        return row;
      }
      if (group?.source !== source) {
        const element = doc.createElement("div");
        const heading = doc.createElement("div");
        heading.id = `${id}-group-${index}`;
        heading.className = "clay-option-group";
        heading.setAttribute("role", "presentation");
        heading.textContent = source.label;
        element.setAttribute("role", "group");
        element.setAttribute("aria-labelledby", heading.id);
        element.append(heading);
        content.push(element);
        group = { source, element };
      }
      group.element.append(row);
      return row;
    });
    popup.replaceChildren(...content);
    setActiveOption(trigger, rows, active);
  }

  function open(start?: number) {
    if (closePopup || trigger.disabled) return;
    active = -1;
    // Rendered before it is shown, so the first placement uses the real height.
    render();
    active = start ?? options.findIndex((option) => option.selected);
    if (active < 0 || isDisabled(options[active]!)) active = move(-1, 1);
    trigger.setAttribute("aria-expanded", "true");
    closePopup = openPopup(host!, popup);
    stopOutside = onPressOutside([trigger, popup], close);
    setActiveOption(trigger, rows, active);
  }

  function close() {
    stopOutside?.();
    closePopup?.();
    stopOutside = closePopup = undefined;
    active = -1;
    trigger.setAttribute("aria-expanded", "false");
    trigger.removeAttribute("aria-activedescendant");
  }

  /** The next enabled option from `from`, or `from` itself at either end. */
  function move(from: number, step: number): number {
    const direction = Math.sign(step);
    let index = from;
    for (let left = Math.abs(step), at = from + direction; options[at]; at += direction) {
      if (isDisabled(options[at]!)) continue;
      index = at;
      if (--left <= 0) break;
    }
    return index;
  }

  function choose(index: number) {
    const option = options[index];
    if (!option || isDisabled(option)) return;
    close();
    if (option.selected && select.selectedIndex === option.index) return;
    selectIndex.set.call(select, option.index);
    // The events a browser fires after a choice in its own menu.
    select.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
    sync();
  }

  function clearError() {
    if (error.hidden || !select.validity.valid) return;
    error.hidden = true;
    error.textContent = "";
  }

  function typeahead(key: string, now: number) {
    typed = now - typedAt > 700 ? key : typed + key;
    typedAt = now;
    if (!closePopup) options = visibleOptions();
    // One repeated letter steps through the options that start with it, like a native select.
    const repeated = [...typed].every((char) => char === typed[0]);
    const query = repeated ? typed[0]! : typed;
    const from = active >= 0 ? active : options.findIndex((option) => option.selected);
    const order = options.map((_, i) => (i + from + (repeated ? 1 : 0)) % options.length);
    let best = -1;
    let bestScore = 0;
    for (const index of order) {
      if (index < 0 || isDisabled(options[index]!)) continue;
      const score = matchScore(query, searchEntry(labelOf(options[index]!)));
      if (score > bestScore) [best, bestScore] = [index, score];
    }
    return best;
  }

  trigger.addEventListener(
    "click",
    () => {
      // Safari does not focus a button when it is clicked.
      trigger.focus();
      if (closePopup) close();
      else open();
    },
    { signal },
  );
  trigger.addEventListener(
    "keydown",
    (event) => {
      if (event.defaultPrevented || event.isComposing || trigger.disabled) return;
      const { key } = event;
      const typing = key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey;
      const midWord = key === " " && typed !== "" && event.timeStamp - typedAt <= 700;
      if (typing && (key !== " " || midWord)) {
        event.preventDefault();
        const match = typeahead(key, event.timeStamp);
        if (!closePopup) open(match < 0 ? undefined : match);
        else if (match >= 0) setActiveOption(trigger, rows, (active = match));
        return;
      }
      if (!closePopup) {
        if (["ArrowDown", "ArrowUp", "Enter", " ", "Home", "End"].includes(key)) {
          event.preventDefault();
          open();
          if (key === "Home") setActiveOption(trigger, rows, (active = move(-1, 1)));
          if (key === "End") setActiveOption(trigger, rows, (active = move(options.length, -1)));
        }
        return;
      }
      let next: number;
      if (key === "ArrowDown") next = move(active, 1);
      else if (key === "ArrowUp" && event.altKey) return (event.preventDefault(), choose(active));
      else if (key === "ArrowUp") next = move(active, -1);
      else if (key === "PageDown") next = move(active, 10);
      else if (key === "PageUp") next = move(active, -10);
      else if (key === "Home") next = move(-1, 1);
      else if (key === "End") next = move(options.length, -1);
      else if (key === "Enter" || key === " ") return (event.preventDefault(), choose(active));
      else if (key === "Tab") return choose(active);
      else if (key === "Escape") {
        // Consumed here, so a surrounding dialog stays open.
        event.preventDefault();
        event.stopPropagation();
        return close();
      } else return;
      event.preventDefault();
      setActiveOption(trigger, rows, (active = next));
    },
    { signal },
  );
  trigger.addEventListener("blur", close, { signal });
  // Keep focus on the trigger while the pointer uses the list.
  popup.addEventListener("mousedown", (event) => event.preventDefault(), { signal });
  popup.addEventListener(
    "pointermove",
    (event) => {
      const index = rowIndex(event.target);
      if (index < 0 || index === active || isDisabled(options[index]!)) return;
      setActiveOption(trigger, rows, (active = index), false);
    },
    { signal },
  );
  popup.addEventListener(
    "click",
    (event) => {
      const index = rowIndex(event.target);
      if (index >= 0) choose(index);
    },
    { signal },
  );
  function rowIndex(target: EventTarget | null) {
    const row = target instanceof Element ? target.closest<HTMLElement>("[role=option]") : null;
    return row ? Number(row.id.slice(id.length + 1)) : -1;
  }

  // Labels, form validation and `select.focus()` all aim at the select; pass focus on.
  select.addEventListener("focus", () => trigger.focus(), { signal });
  select.addEventListener("change", sync, { signal });
  // Moving focus off the select would drop the browser's message bubble, so show the text here.
  select.addEventListener(
    "invalid",
    () => {
      error.textContent = select.validationMessage || message("selectValue");
      error.hidden = false;
      sync();
    },
    { signal },
  );
  const detachReset = afterFormReset(select, () => {
    error.hidden = true;
    sync();
  });

  // Frameworks and scripts assign `select.value` directly, which fires no event.
  const proto = view.HTMLSelectElement.prototype;
  const native = (name: "selectedIndex" | "value") =>
    Object.getOwnPropertyDescriptor(proto, name) as Accessor<unknown>;
  const selectIndex = native("selectedIndex") as Accessor<number>;
  const restore: (() => void)[] = [];
  for (const name of ["selectedIndex", "value"] as const) {
    // Another library may already watch this element: call through to it, and put it back later.
    const own = Object.getOwnPropertyDescriptor(select, name);
    if (own && (!own.configurable || !own.get || !own.set)) continue;
    const accessor = (own as Accessor<unknown> | undefined) ?? native(name);
    restore.push(() => {
      if (own) Object.defineProperty(select, name, own);
      else delete (select as Partial<HTMLSelectElement>)[name];
    });
    Object.defineProperty(select, name, {
      configurable: true,
      enumerable: true,
      get: () => accessor.get.call(select),
      set(next: unknown) {
        accessor.set.call(select, next);
        sync();
      },
    });
  }
  const observer = new MutationObserver(sync);
  observer.observe(select, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [
      "disabled",
      "required",
      "label",
      "hidden",
      "selected",
      "aria-labelledby",
      ...COPIED,
    ],
  });

  if (previous.tabindex !== null) trigger.setAttribute("tabindex", previous.tabindex);
  select.setAttribute("tabindex", "-1");
  select.setAttribute("aria-hidden", "true");
  select.setAttribute("data-clay-enhanced", "");
  select.after(trigger, popup);
  host.after(error);
  sync();
  // The page can be interactive before its scripts are: keep focus where the user put it.
  if (doc.activeElement === select) trigger.focus();

  const controller: SelectController = {
    sync,
    destroy() {
      close();
      listeners.abort();
      observer.disconnect();
      detachReset();
      for (const undo of restore) undo();
      for (const [name, value] of Object.entries(previous)) {
        if (value === null) select.removeAttribute(name);
        else select.setAttribute(name, value);
      }
      select.removeAttribute("data-clay-enhanced");
      select.removeAttribute("data-clay-empty");
      trigger.remove();
      popup.remove();
      error.remove();
      controllers.delete(select);
    },
  };
  controllers.set(select, controller);
  return controller;
}

interface Accessor<T> {
  get(this: HTMLSelectElement): T;
  set(this: HTMLSelectElement, value: T): void;
}

/** Server-rendered fields: every Claymo select that did not ask for the browser's own menu. */
export const upgradeSelects = disposableUpgrader<HTMLSelectElement>(
  "select.clay-text-field__input:not([data-clay-native])",
  (select) => attachSelect(select).destroy,
);
