import { iconMarkup } from "../icons.ts";
import { menuItemValue, type MenuItem } from "../menu.ts";
import { matchScore, searchEntry } from "../search.ts";
import { popupId } from "./listbox.ts";
import { onPressOutside, openPopup } from "./popup.ts";
import { disposableUpgrader } from "./upgrade.ts";

export const MENU_SELECT_EVENT = "clay-select";
export type MenuSelectEvent = CustomEvent<{ value: string }>;

declare global {
  interface HTMLElementEventMap {
    "clay-select": MenuSelectEvent;
  }
}

export interface MenuHandlers {
  items(): readonly MenuItem[];
  align(): "start" | "end";
  select(event: Event, item: MenuItem): void;
}

/** WAI-ARIA menu button: arrow keys, Home/End, type to find, Escape and focus return. */
export function attachMenu(trigger: HTMLElement, handlers: MenuHandlers): () => void {
  const doc = trigger.ownerDocument;
  const id = popupId("clay-menu");
  const popup = doc.createElement("div");
  popup.id = id;
  popup.className = "clay clay-popup clay-menu";
  popup.setAttribute("role", "menu");
  popup.popover = "manual";
  popup.tabIndex = -1;
  trigger.after(popup);
  trigger.id ||= `${id}-trigger`;
  trigger.setAttribute("aria-haspopup", "menu");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", id);
  popup.setAttribute("aria-labelledby", trigger.id);

  const listeners = new AbortController();
  const { signal } = listeners;
  let closePopup: (() => void) | undefined;
  let stopOutside: (() => void) | undefined;
  let items: readonly MenuItem[] = [];
  let rows: HTMLElement[] = [];
  let typed = "";
  let typedAt = 0;

  function row(item: MenuItem, icon: string | undefined, reserveIcon: boolean): HTMLElement {
    const link = item.href && !item.disabled;
    const element = doc.createElement(link ? "a" : "button");
    if (link) (element as HTMLAnchorElement).href = item.href!;
    else (element as HTMLButtonElement).type = "button";
    element.className = "clay-option clay-menu__item";
    element.setAttribute("role", "menuitem");
    element.tabIndex = -1;
    if (item.disabled) element.setAttribute("aria-disabled", "true");
    element.toggleAttribute("data-destructive", !!item.destructive);
    if (icon || reserveIcon) {
      const slot = doc.createElement("span");
      slot.className = "clay-option__icon";
      slot.innerHTML = icon ?? "";
      element.append(slot);
    }
    const text = doc.createElement("span");
    text.className = "clay-option__text";
    text.textContent = item.label;
    if (item.description) {
      const description = doc.createElement("span");
      description.className = "clay-option__description";
      description.textContent = item.description;
      text.append(description);
    }
    element.append(text);
    if (item.shortcut) {
      const shortcut = doc.createElement("kbd");
      shortcut.className = "clay-menu__shortcut";
      shortcut.textContent = item.shortcut;
      element.append(shortcut);
    }
    return element;
  }

  function open(focus: "first" | "last") {
    if (closePopup || trigger.matches(":disabled, [aria-disabled=true]")) return;
    items = handlers.items();
    // Icons that match by word are shown for all rows or none; ones set on purpose always show,
    // and the other rows keep the space so labels stay aligned.
    const matched = items.map((item) => iconMarkup(item.icon, item.label));
    const complete = matched.every((icon, index) => icon || items[index]!.icon === false);
    const icons = matched.map((icon, index) => (complete || items[index]!.icon ? icon : undefined));
    const reserve = icons.some(Boolean);
    rows = items.map((item, index) => row(item, icons[index], reserve));
    popup.replaceChildren(
      ...rows.flatMap((element, index) => {
        if (!items[index]!.divider || index === 0) return [element];
        const divider = doc.createElement("div");
        divider.className = "clay-menu__divider";
        divider.setAttribute("role", "separator");
        return [divider, element];
      }),
    );
    trigger.setAttribute("aria-expanded", "true");
    closePopup = openPopup(trigger, popup, { align: handlers.align() });
    stopOutside = onPressOutside([trigger, popup], () => close(false));
    const enabled = rows.filter((element) => !element.hasAttribute("aria-disabled"));
    // With nothing to choose, the menu itself takes focus so Escape and Tab still close it.
    ((focus === "first" ? enabled[0] : enabled.at(-1)) ?? popup).focus();
  }

  function close(restoreFocus: boolean) {
    if (!closePopup) return;
    stopOutside?.();
    closePopup();
    stopOutside = closePopup = undefined;
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger.focus();
  }

  trigger.addEventListener("click", () => (closePopup ? close(true) : open("first")), { signal });
  trigger.addEventListener(
    "keydown",
    (event) => {
      if (event.defaultPrevented || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
      event.preventDefault();
      open(event.key === "ArrowDown" ? "first" : "last");
    },
    { signal },
  );
  popup.addEventListener(
    "keydown",
    (event) => {
      const enabled = rows.filter((element) => !element.hasAttribute("aria-disabled"));
      const at = enabled.indexOf(doc.activeElement as HTMLElement);
      const count = enabled.length;
      let next: HTMLElement | undefined;
      if (event.key === "ArrowDown") next = enabled[(at + 1) % count];
      else if (event.key === "ArrowUp") next = enabled[(at - 1 + count) % count];
      else if (event.key === "Home") next = enabled[0];
      else if (event.key === "End") next = enabled.at(-1);
      else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        return close(true);
      } else if (event.key === "Tab") return close(true);
      else if (event.key === " " && doc.activeElement instanceof HTMLAnchorElement) {
        event.preventDefault();
        return doc.activeElement.click();
      } else if (event.key.length === 1 && event.key !== " " && !event.ctrlKey && !event.metaKey) {
        typed = event.timeStamp - typedAt > 700 ? event.key : typed + event.key;
        typedAt = event.timeStamp;
        const from = typed.length > 1 ? at : at + 1;
        next = enabled
          .map((_, index) => enabled[(index + from + count) % count]!)
          .find((element) => matchScore(typed, searchEntry(element.textContent ?? "")) >= 90);
      } else return;
      event.preventDefault();
      next?.focus();
    },
    { signal },
  );
  popup.addEventListener(
    "click",
    (event) => {
      const element = (event.target as Element).closest<HTMLElement>("[role=menuitem]");
      const index = element ? rows.indexOf(element) : -1;
      if (index < 0) return;
      // Props can change while the menu is open: act on the row as it is now, or not at all.
      const item = handlers.items()[index];
      const same = item && menuItemValue(item) === menuItemValue(items[index]!);
      if (!same || trigger.matches(":disabled")) return (event.preventDefault(), close(true));
      if (item.disabled) return event.preventDefault();
      // Focus returns first, so a dialog opened by the handler restores it to the menu button.
      close(true);
      handlers.select(event, item);
    },
    { signal },
  );
  popup.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse") return;
      const element = (event.target as Element).closest<HTMLElement>("[role=menuitem]");
      if (element && element !== doc.activeElement && !element.hasAttribute("aria-disabled"))
        element.focus({ preventScroll: true });
    },
    { signal },
  );
  popup.addEventListener(
    "focusout",
    (event) => {
      const to = event.relatedTarget as Node | null;
      if (to && !popup.contains(to) && to !== trigger) close(false);
    },
    { signal },
  );

  return () => {
    close(false);
    listeners.abort();
    popup.remove();
    for (const name of ["aria-haspopup", "aria-expanded", "aria-controls"])
      trigger.removeAttribute(name);
  };
}

/** Server-rendered menus: `[data-clay-menu]` holds the items; selections fire `clay-select` on it. */
export const upgradeMenus = disposableUpgrader<HTMLElement>("[data-clay-menu]", (root) => {
  const trigger = root.querySelector<HTMLElement>(".clay-menu__trigger");
  if (!trigger) return undefined;
  return attachMenu(trigger, {
    items: () => JSON.parse(root.dataset.clayMenu ?? "[]") as MenuItem[],
    align: () => (root.dataset.align === "end" ? "end" : "start"),
    select(_event, item) {
      root.dispatchEvent(
        new CustomEvent<MenuSelectEvent["detail"]>(MENU_SELECT_EVENT, {
          bubbles: true,
          detail: { value: menuItemValue(item) },
        }),
      );
    },
  });
});
