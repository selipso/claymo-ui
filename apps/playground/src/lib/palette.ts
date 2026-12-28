import { navigate } from "astro:transitions/client";
import { highlightMatch, rankMatches, searchEntry, type SearchEntry } from "@claymo/core/input";
import { iconSvg } from "@claymo/core";
import type { SearchRecord } from "../pages/search.json";
import { findIcons } from "./icons";

interface Result extends SearchRecord {
  entry: SearchEntry;
  /** Adds the description, which matches loosely because it is long. */
  wide: SearchEntry;
  /** SVG markup, for icon results only. */
  icon?: string;
}

const LIMIT = 24;
let index: Promise<Result[]> | undefined;

function loadIndex(): Promise<Result[]> {
  index ??= fetch("/search.json").then(async (response) => {
    if (!response.ok) throw new Error(`Search index: HTTP ${response.status}`);
    const records: SearchRecord[] = await response.json();
    return records.map((record) => {
      // "Date picker" finds DatePicker as a title, not only through its keywords.
      const spaced = record.title.replace(/([a-z])([A-Z])/g, "$1 $2");
      const name = spaced === record.title ? spaced : `${record.title} ${spaced}`;
      return {
        ...record,
        entry: searchEntry(name, [record.keywords]),
        wide: searchEntry(name, [record.keywords, record.description]),
      };
    });
  });
  // A failed load is retried the next time the palette opens.
  index.catch(() => (index = undefined));
  return index;
}

/** Icon concepts that match, shown after the pages. */
async function iconResults(query: string): Promise<Result[]> {
  if (query.trim().length < 2) return [];
  return (await findIcons(query, 6)).map(({ word, data }) => ({
    title: word,
    kind: "Icon",
    href: `/icons/?q=${encodeURIComponent(word)}`,
    description: "",
    keywords: "",
    entry: searchEntry(word),
    wide: searchEntry(word),
    icon: iconSvg(data),
  }));
}

const bound = new WeakSet<HTMLDialogElement>();

export function openPalette(dialog: HTMLDialogElement): void {
  if (!bound.has(dialog)) {
    bound.add(dialog);
    bind(dialog);
  }
  const input = dialog.querySelector("input")!;
  if (!dialog.open) dialog.showModal();
  input.focus();
  input.select();
  input.dispatchEvent(new Event("input"));
}

function bind(dialog: HTMLDialogElement) {
  const input = dialog.querySelector("input")!;
  const list = dialog.querySelector<HTMLElement>("[role=listbox]")!;
  const status = dialog.querySelector<HTMLElement>("[role=status]")!;
  let active = 0;
  let turn = 0;

  const options = () => [...list.querySelectorAll<HTMLAnchorElement>("[role=option]")];

  function activate(next: number) {
    const all = options();
    active = all.length ? (next + all.length) % all.length : 0;
    all.forEach((option, at) => {
      const current = at === active;
      option.toggleAttribute("data-active", current);
      option.setAttribute("aria-selected", String(current));
      if (current) option.scrollIntoView({ block: "nearest" });
    });
    if (all[active]) input.setAttribute("aria-activedescendant", all[active].id);
    else input.removeAttribute("aria-activedescendant");
  }

  function render(results: Result[], query: string) {
    list.replaceChildren(...results.map((result, at) => option(result, at, query)));
    status.textContent = !results.length
      ? `Nothing matches “${query.trim()}”.`
      : query.trim()
        ? `${results.length} ${results.length === 1 ? "result" : "results"}`
        : "Type to search, or pick a page.";
    activate(0);
  }

  async function update() {
    const query = input.value;
    const mine = ++turn;
    try {
      const all = await loadIndex();
      if (mine !== turn) return;
      // Names and keywords first, then pages that only mention the words. Before typing, the places
      // to start from.
      const pages = query.trim()
        ? [
            ...new Set([
              ...rankMatches(all, query, ({ entry }) => entry),
              ...rankMatches(all, query, ({ wide }) => wide),
            ]),
          ].slice(0, LIMIT)
        : all.filter(({ kind }) => kind === "Guide" || kind === "Page");
      render(pages, query);
      const icons = await iconResults(query);
      if (mine === turn && icons.length) render([...pages, ...icons], query);
    } catch {
      if (mine !== turn) return;
      list.replaceChildren();
      status.textContent = "Search could not load. Check the connection and type again.";
    }
  }

  function go(link: HTMLAnchorElement) {
    dialog.close();
    void navigate(link.getAttribute("href")!);
  }

  input.addEventListener("input", () => void update());
  input.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "ArrowDown") activate(active + 1);
    else if (event.key === "ArrowUp") activate(active - 1);
    else if (event.key === "Enter") {
      const link = options()[active];
      if (link) go(link);
    } else return;
    event.preventDefault();
  });
  // Keep focus in the field; modified clicks still open a new tab.
  list.addEventListener("mousedown", (event) => event.preventDefault());
  list.addEventListener("click", (event) => {
    const link = (event.target as Element).closest<HTMLAnchorElement>("[role=option]");
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    event.preventDefault();
    go(link);
  });
}

function option(result: Result, at: number, query: string): HTMLAnchorElement {
  const link = document.createElement("a");
  link.id = `site-search-option-${at}`;
  link.className = "clay-option";
  link.href = result.href;
  link.tabIndex = -1;
  link.setAttribute("role", "option");
  if (result.icon) link.append(span("clay-option__icon", ""));
  if (result.icon) link.firstElementChild!.innerHTML = result.icon;
  const text = span("clay-option__text", "");
  const title = span("", "");
  for (const run of highlightMatch(result.title, query)) {
    const part = document.createElement(run.match ? "mark" : "span");
    if (run.match) part.className = "clay-option__match";
    part.textContent = run.text;
    title.append(part);
  }
  text.append(title);
  if (result.description) text.append(span("clay-option__description", result.description));
  link.append(text, span("palette__kind", result.kind));
  return link;
}

function span(className: string, text: string): HTMLSpanElement {
  const element = document.createElement("span");
  if (className) element.className = className;
  element.textContent = text;
  return element;
}
