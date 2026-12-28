import { basename } from "node:path";
import MagicString from "magic-string";
import { parse } from "svelte/compiler";

/** @typedef {import("svelte/compiler").AST.Component} Component */

/** @type {typeof import("./svelte.js").claymoIcons} */
export function claymoIcons() {
  return {
    name: "@claymo/iconify",
    markup({ content, filename }) {
      if (!content.includes("@claymo/svelte") || !content.includes("Button")) return;
      const root = parseMarkup(content);
      if (!root) return;
      const names = buttonNames(root);
      if (!names.size) return;

      const code = new MagicString(content);
      visit(root.fragment, (component) => {
        if (!names.has(component.name) || hasIcon(component)) return;
        const label = staticText(component);
        if (!label) return;
        const afterName = component.start + 1 + component.name.length;
        code.appendLeft(afterName, ` icon="${escapeAttribute(label)}"`);
      });
      if (!code.hasChanged()) return;
      // Svelte matches the source of chained maps by file name, without its folder.
      const source = filename && basename(filename);
      return { code: code.toString(), map: code.generateMap({ source, hires: true }) };
    },
  };
}

/** @param {string} content */
function parseMarkup(content) {
  // Styles may still be Sass or Less here. Blanked, not removed, to keep every offset.
  const markup = content.replace(
    /(<style\b[^>]*>)([\s\S]*?)(?=<\/style>)/g,
    (_, tag, css) => tag + css.replace(/[^\n]/g, " "),
  );
  try {
    return parse(markup, { modern: true });
  } catch {
    // Not Svelte yet (another preprocessor still has to run) or a syntax error, which the compiler
    // reports with its position in the original file.
    return undefined;
  }
}

/**
 * What the file calls Claymo's Button: its import name, an alias, or `Clay.Button`.
 * @param {import("svelte/compiler").AST.Root} root
 */
function buttonNames({ instance, module }) {
  /** @type {Set<string>} */
  const names = new Set();
  for (const script of [module, instance]) {
    for (const node of script?.content.body ?? []) {
      if (node.type !== "ImportDeclaration" || node.source.value !== "@claymo/svelte") continue;
      for (const specifier of node.specifiers) {
        if (specifier.type === "ImportNamespaceSpecifier")
          names.add(`${specifier.local.name}.Button`);
        else if (
          specifier.type === "ImportSpecifier" &&
          specifier.imported.type === "Identifier" &&
          specifier.imported.name === "Button"
        )
          names.add(specifier.local.name);
      }
    }
  }
  return names;
}

/**
 * Calls `found` for each component in the template, at any depth.
 * @param {unknown} node
 * @param {(component: Component) => void} found
 */
function visit(node, found) {
  if (Array.isArray(node)) {
    for (const child of node) visit(child, found);
  } else if (node && typeof node === "object") {
    if ("type" in node && node.type === "Component") found(/** @type {Component} */ (node));
    for (const child of Object.values(node))
      if (child && typeof child === "object") visit(child, found);
  }
}

/** @param {Component} component */
const hasIcon = ({ attributes }) =>
  attributes.some(
    (attribute) =>
      attribute.type === "SpreadAttribute" ||
      ("name" in attribute && (attribute.name === "icon" || attribute.name === "startIcon")),
  );

/**
 * The label, when it is nothing but text.
 * @param {Component} component
 */
function staticText({ fragment }) {
  let text = "";
  for (const node of fragment.nodes) {
    if (node.type === "Text") text += node.data;
    else if (node.type !== "Comment") return "";
  }
  return text.replace(/\s+/g, " ").trim();
}

/** @param {string} text */
const escapeAttribute = (text) => text.replace(/[&"{}<>]/g, (char) => `&#${char.charCodeAt(0)};`);
