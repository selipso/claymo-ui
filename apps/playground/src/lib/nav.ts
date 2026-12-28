export interface NavLink {
  href: string;
  label: string;
}

/** Guides in sidebar order; each slug is a file in the repo's docs/ folder. */
export const guides = [
  { slug: "index", label: "Overview" },
  { slug: "getting-started", label: "Getting started" },
  { slug: "frameworks", label: "Astro, Svelte and Solid" },
  { slug: "theming", label: "Theming" },
  { slug: "motion", label: "Motion" },
  { slug: "icons", label: "Icons" },
  { slug: "localization", label: "Translation" },
  { slug: "data-patterns", label: "Data patterns" },
  { slug: "mcp", label: "MCP server" },
  { slug: "accessibility", label: "Accessibility and limits" },
  { slug: "runbook", label: "Release runbook" },
  { slug: "deploy", label: "Deploy this site" },
] as const;

export const tools: NavLink[] = [
  { href: "/recipes/", label: "Recipes" },
  { href: "/icons/", label: "Icon browser" },
  { href: "/theme/", label: "Theme studio" },
];

export const showcase: NavLink[] = [
  { href: "/demo/", label: "App demo" },
  { href: "/gallery/", label: "Gallery" },
  { href: "/lab/", label: "CSS lab" },
];

export const frameworkLabels = { astro: "Astro", svelte: "Svelte", solid: "Solid" } as const;

export function guideHref(slug: string): string {
  return `/docs/${slug === "index" ? "overview" : slug}/`;
}

/** `ListItemButton` → `list-item-button`, the URL segment of a component's reference page. */
export function componentSlug(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

export function componentHref(name: string): string {
  return `/components/${componentSlug(name)}/`;
}

export function recipeHref(name: string): string {
  return `/recipes/${name}/`;
}

/** Route segment of a recipe's live page under /examples/<framework>/. */
export function recipeSlug(name: string): string {
  return `recipe-${name}`;
}

/** Route segment of a component's example page: `list-item-button-2` for the second example. */
export function exampleSlug(name: string, index: number): string {
  return `${componentSlug(name)}-${index + 1}`;
}
