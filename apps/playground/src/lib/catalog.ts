import { getComponent, listComponents } from "@claymo/core/reference";

export interface CatalogEntry {
  name: string;
  purpose: string;
}

const order = [
  "Actions",
  "Inputs",
  "Dates",
  "Data display",
  "Surfaces",
  "Overlays",
  "Navigation",
  "Feedback",
];

/** Every component by the category the reference gives it, in the order the site shows them. */
export const catalog: { title: string; entries: CatalogEntry[] }[] = (() => {
  const groups = new Map<string, CatalogEntry[]>(order.map((title) => [title, []]));
  for (const name of listComponents("astro")) {
    const { purpose, guidance } = getComponent("astro", name);
    const title = guidance?.category ?? "More";
    if (!groups.has(title)) groups.set(title, []);
    groups.get(title)!.push({ name, purpose });
  }
  return [...groups]
    .filter(([, entries]) => entries.length > 0)
    .map(([title, entries]) => ({ title, entries }));
})();
