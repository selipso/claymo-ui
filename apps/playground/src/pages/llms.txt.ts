import type { APIRoute } from "astro";
import { getComponent } from "@claymo/core/reference";
import { catalog } from "../lib/catalog";
import { getGuides } from "../lib/guides";
import { componentSlug } from "../lib/nav";
import { recipes } from "../lib/recipes";
import { site } from "../lib/site";

/** An index of the site for language models, in the format of https://llmstxt.org. */
export const GET: APIRoute = async () => {
  const guides = await getGuides();
  // Running and releasing this repository is of no use to someone who builds with the library.
  const internal = new Set(["/docs/runbook/", "/docs/deploy/"]);
  const link = (label: string, path: string, note = "") =>
    `- [${label}](${site.url}${path})${note && `: ${note}`}`;
  const section = (title: string, lines: string[]) =>
    lines.length ? [`## ${title}\n\n${lines.join("\n")}`] : [];

  const text = [
    `# ${site.name}`,
    `> ${site.description}`,
    `All three packages (\`@claymo/astro\`, \`@claymo/svelte\`, \`@claymo/solid\`) export the same components with the same props. Raised clay means "press me"; labels and counts are flat. A \`color\` prop takes a role such as primary or error, never a palette name or a CSS color. The palette and mode are set once on \`<html>\`.`,
    `Coding agents: run the MCP server with \`npx -y @claymo/mcp\`. It finds components for a need, returns exact props and examples for your framework, and reviews the code you wrote. See ${site.url}/docs/mcp/.`,
    ...section(
      "Guides",
      guides.filter(({ href }) => !internal.has(href)).map(({ label, href }) => link(label, href)),
    ),
    ...section(
      "Recipes",
      recipes.map(({ title, href, purpose }) => link(title, href, purpose)),
    ),
    ...catalog.flatMap(({ title, entries }) =>
      section(
        `Components: ${title}`,
        entries.map(({ name }) => {
          const [use] = getComponent("astro", name).guidance.useWhen;
          return link(name, `/components/${componentSlug(name)}.md`, use);
        }),
      ),
    ),
    ...section("Optional", [
      link("Everything in one file", "/llms-full.txt", "rules, setup, guides, components, recipes"),
      `- [Source code](${site.repo})`,
      ...guides
        .filter(({ href }) => internal.has(href))
        .map(({ label, href }) => link(label, href, "for contributors")),
    ]),
  ].join("\n\n");
  return new Response(`${text}\n`, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
