import type { APIRoute } from "astro";
import { getComponent, listComponents } from "@claymo/core/reference";
import { getGuides } from "../lib/guides";
import { componentHref, showcase, tools } from "../lib/nav";
import { recipes } from "../lib/recipes";

export interface SearchRecord {
  title: string;
  kind: string;
  href: string;
  description: string;
  keywords: string;
}

/** What the command palette searches; fetched the first time it opens. */
export const GET: APIRoute = async () => {
  const guides = (await getGuides()).map(({ href, label, headings }) => ({
    title: label,
    kind: "Guide",
    href,
    description: "",
    keywords: headings.join(" "),
  }));
  const pages = [...tools, ...showcase, { href: "/components/", label: "All components" }].map(
    ({ href, label }) => ({ title: label, kind: "Page", href, description: "", keywords: "" }),
  );
  const components = listComponents("astro").map((name) => {
    const { purpose, props, guidance } = getComponent("astro", name);
    return {
      title: name,
      kind: "Component",
      href: componentHref(name),
      description: purpose,
      // Prop names find the component that has them.
      keywords: [...(guidance?.keywords ?? []), ...Object.keys(props.properties)].join(" "),
    };
  });
  const recipeRecords = recipes.map(({ href, title, purpose, components, keywords }) => ({
    title,
    kind: "Recipe",
    href,
    description: purpose,
    keywords: [...components, ...keywords].join(" "),
  }));
  // Equal matches keep this order.
  const records: SearchRecord[] = [...components, ...recipeRecords, ...guides, ...pages];
  return new Response(JSON.stringify(records), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
};
