import { getCollection } from "astro:content";
import { guideHref, guides } from "./nav";

export interface Guide {
  href: string;
  label: string;
  headings: string[];
}

/** Guides in sidebar order, then any other file in docs/ under its own title. */
export async function getGuides(): Promise<Guide[]> {
  const docs = new Map((await getCollection("docs")).map((entry) => [entry.id, entry]));
  const listed = guides.map(({ slug, label }) => {
    if (!docs.has(slug)) throw new Error(`Sidebar guide "${slug}" has no docs/${slug}.md`);
    return { slug: slug as string, label: label as string };
  });
  const known = new Set(listed.map(({ slug }) => slug));
  const others = [...docs.keys()]
    .filter((slug) => !known.has(slug))
    .map((slug) => ({ slug, label: headingsOf(docs.get(slug)!.body)[0] ?? slug }));
  return [...listed, ...others].map(({ slug, label }) => ({
    href: guideHref(slug),
    label,
    headings: headingsOf(docs.get(slug)!.body),
  }));
}

/** Heading text of Markdown, without fenced code. */
function headingsOf(markdown = ""): string[] {
  const prose = markdown.replace(/^```[\s\S]*?^```/gm, "");
  return [...prose.matchAll(/^#{1,4} (.+)$/gm)].map(([, text]) => text.replace(/[`*]/g, ""));
}
