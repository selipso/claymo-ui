/**
 * Sätteri mdast plugin: rewrites links between docs/*.md files (`./theming.md#modes`) to site
 * routes (`/docs/theming/#modes`; index.md is `/docs/overview/`). On GitHub the same links keep
 * working as files.
 */
export const docLinks = {
  name: "claymo-doc-links",
  link: rewrite,
  definition: rewrite,
};

/** @param {{ url: string }} node @param {{ setField(node: unknown, key: "url", value: string): void }} ctx */
function rewrite(node, ctx) {
  const url = docRoute(node.url);
  if (url !== node.url) ctx.setField(node, "url", url);
}

/** @param {string} url */
export function docRoute(url) {
  const match = /^(?:\.\/)?([\w-]+)\.md(#.*)?$/.exec(url);
  if (!match) return url;
  const slug = match[1].toLowerCase();
  return `/docs/${slug === "index" ? "overview" : slug}/${match[2] ?? ""}`;
}

/**
 * Sätteri hast plugin: a wide Markdown table scrolls inside its own keyboard-focusable region
 * instead of widening the page. The region is named after the table's column headings.
 */
export const docTables = {
  name: "claymo-doc-tables",
  element: {
    filter: ["table"],
    /** @param {any} node @param {any} ctx */
    visit(node, ctx) {
      const headings = cells(node).slice(0, 3).join(", ");
      ctx.wrapNode(node, {
        type: "element",
        tagName: "div",
        properties: {
          className: ["doc-table"],
          role: "region",
          tabIndex: 0,
          ariaLabel: headings ? `Table: ${headings}` : "Table",
        },
        children: [],
      });
    },
  },
};

/** Text of the heading cells. @param {any} node @returns {string[]} */
function cells(node) {
  if (node.tagName === "th") return [text(node).trim()].filter(Boolean);
  return (node.children ?? []).flatMap(cells);
}

/** @param {any} node @returns {string} */
function text(node) {
  return node.type === "text" ? node.value : (node.children ?? []).map(text).join("");
}
