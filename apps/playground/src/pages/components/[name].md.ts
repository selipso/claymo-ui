import type { APIRoute, GetStaticPaths } from "astro";
import {
  componentMarkdown,
  frameworks,
  getComponent,
  listComponents,
} from "@claymo/core/reference";
import { componentHref, componentSlug } from "../../lib/nav";
import { site } from "../../lib/site";

export const getStaticPaths = (() =>
  listComponents("astro").map((name) => ({
    params: { name: componentSlug(name) },
    props: { name },
  }))) satisfies GetStaticPaths;

/** The component page for readers that prefer text: same data, all three frameworks. */
export const GET: APIRoute<{ name: string }> = ({ props: { name } }) => {
  const [first, ...others] = frameworks;
  const body = componentMarkdown([
    getComponent(first!, name),
    ...others.map((framework) => getComponent(framework, name)),
  ]);
  const footer = `Live examples: ${site.url}${componentHref(name)}. All components: ${site.url}/llms.txt`;
  return new Response(`${body}\n\n---\n\n${footer}\n`, {
    headers: { "Content-Type": "text/markdown; charset=utf-8" },
  });
};
