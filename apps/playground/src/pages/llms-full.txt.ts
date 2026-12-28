import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import {
  componentMarkdown,
  designPrinciples,
  frameworks,
  getComponent,
  getSetup,
  listThemes,
} from "@claymo/core/reference";
import { catalog } from "../lib/catalog";
import { frameworkLabels, guideHref, guides } from "../lib/nav";
import { recipes } from "../lib/recipes";
import { site } from "../lib/site";

const fences = { astro: "astro", svelte: "svelte", solid: "tsx" } as const;
const languageOf = (path: string) => path.slice(path.lastIndexOf(".") + 1);

/** Moves the headings of a Markdown file down, leaving fenced code alone. */
const nest = (markdown: string) =>
  markdown.replace(/^```[\s\S]*?^```|^#+ /gm, (match) =>
    match.startsWith("```") ? match : `#${match}`,
  );

/** Links between docs/*.md files work on the site as well. */
const absoluteLinks = (markdown: string) =>
  markdown.replace(
    /\]\(\.\/([\w-]+)\.md(#[^)]*)?\)/g,
    (_, slug: string, hash = "") => `](${site.url}${guideHref(slug.toLowerCase())}${hash})`,
  );

/** The whole documentation as one text file, for models with room for it. */
export const GET: APIRoute = async () => {
  const docs = new Map((await getCollection("docs")).map((entry) => [entry.id, entry.body ?? ""]));
  const setup = frameworks.map((framework) => {
    const { install, files, usage, notes } = getSetup(framework);
    return [
      `## Set up ${frameworkLabels[framework]}`,
      `\`\`\`sh\n${install}\n\`\`\``,
      ...files.map(
        ({ path, content }) =>
          `\`${path}\`:\n\n\`\`\`${languageOf(path)}\n${content.trim()}\n\`\`\``,
      ),
      usage,
      notes.map((note) => `- ${note}`).join("\n"),
    ].join("\n\n");
  });
  const text = [
    `# ${site.name}`,
    `> ${site.description}`,
    "# Design principles",
    ...designPrinciples.map(({ title, rule }) => `## ${title}\n\n${rule}`),
    "# Setup",
    ...setup,
    "## Palettes",
    listThemes()
      .map(({ palette, label, description }) => `- \`${palette}\` (${label}): ${description}`)
      .join("\n"),
    "# Guides",
    ...guides
      .filter(({ slug }) => !["index", "runbook", "deploy"].includes(slug))
      .map(({ slug }) => absoluteLinks(nest((docs.get(slug) ?? "").trim()))),
    "# Components",
    ...catalog.flatMap(({ entries }) =>
      entries.map(({ name }) => {
        const [first, ...others] = frameworks;
        return componentMarkdown(
          [getComponent(first!, name), ...others.map((framework) => getComponent(framework, name))],
          2,
        );
      }),
    ),
    ...(recipes.length ? ["# Recipes"] : []),
    ...recipes.flatMap(({ title, purpose, components, files }) => [
      `## ${title}\n\n${purpose}\n\nComponents: ${components.join(", ")}`,
      ...files.map(
        ({ framework, source }) =>
          `### ${title} in ${frameworkLabels[framework]}\n\n\`\`\`${fences[framework]}\n${source.trim()}\n\`\`\``,
      ),
    ]),
  ].join("\n\n");
  return new Response(`${text}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
