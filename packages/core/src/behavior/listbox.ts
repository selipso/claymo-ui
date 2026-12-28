// Option rows shared by the select, Autocomplete and suggestion popups.
import { highlightMatch } from "../search.ts";

let nextId = 0;
export const popupId = (prefix: string) => `${prefix}-${++nextId}`;

export interface OptionRow {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  /** Second line, e.g. an address under a name. */
  description?: string;
  /** SVG markup from the icon resolver, never consumer text. */
  icon?: string;
  /** Marks the typed characters in the label. */
  query?: string;
}

export function optionElement(doc: Document, id: string, row: OptionRow): HTMLElement {
  const option = doc.createElement("div");
  option.id = id;
  option.className = "clay-option";
  option.setAttribute("role", "option");
  option.setAttribute("aria-selected", String(!!row.selected));
  if (row.disabled) option.setAttribute("aria-disabled", "true");
  if (row.icon) {
    const icon = doc.createElement("span");
    icon.className = "clay-option__icon";
    icon.innerHTML = row.icon;
    option.append(icon);
  }
  const text = doc.createElement("span");
  text.className = "clay-option__text";
  text.append(...highlighted(doc, row.label, row.query));
  if (row.description) {
    const description = doc.createElement("span");
    description.className = "clay-option__description";
    description.append(...highlighted(doc, row.description, row.query));
    text.append(description);
  }
  option.append(text);
  return option;
}

function highlighted(doc: Document, label: string, query?: string): Node[] {
  if (!query) return [doc.createTextNode(label)];
  return highlightMatch(label, query).map((run) => {
    if (!run.match) return doc.createTextNode(run.text);
    const mark = doc.createElement("mark");
    mark.className = "clay-option__match";
    mark.textContent = run.text;
    return mark;
  });
}

const marked = new WeakMap<HTMLElement, HTMLElement>();

/** Moves the visual and announced focus; DOM focus stays on `owner` (aria-activedescendant). */
export function setActiveOption(
  owner: HTMLElement,
  options: readonly HTMLElement[],
  active: number,
  reveal = true,
): void {
  const option = options[active];
  marked.get(owner)?.removeAttribute("data-active");
  if (option) {
    marked.set(owner, option);
    option.setAttribute("data-active", "");
    owner.setAttribute("aria-activedescendant", option.id);
    if (reveal) option.scrollIntoView({ block: "nearest" });
  } else {
    marked.delete(owner);
    owner.removeAttribute("aria-activedescendant");
  }
}
