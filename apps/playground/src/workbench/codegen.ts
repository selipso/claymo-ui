import type { Framework } from "@claymo/core/reference";
import { HANDLER, isComponent, type Content, type UiNode } from "./node";

/** Token kinds, colored by the `.tok-*` rules in CodeTokens.svelte. */
export type Token = [kind: "keyword" | "string" | "tag" | "name" | "value" | "", text: string];

const WIDTH = 88;

/** A complete file for `tree`, as colored tokens. */
export function generateCode(framework: Framework, tree: UiNode): Token[] {
  const consts = new Map<string, unknown>();
  const markup = printNode(framework, tree, consts);
  const names = [...components(tree)].join(", ");
  const imports: Token[] = [
    ["keyword", "import"],
    ["", ` { ${names} } `],
    ["keyword", "from"],
    ["", " "],
    ["string", `"@claymo/${framework}"`],
    ["", ";"],
  ];
  const declarations = [...consts].flatMap(([name, value]): Token[] => [
    ["", "\n"],
    ["keyword", "const"],
    ["", ` ${name} = `],
    ...literal(value, 0),
    ["", ";"],
  ]);
  if (framework === "astro")
    return [["", "---\n"], ...imports, ...declarations, ["", "\n---\n\n"], ...markup, ["", "\n"]];
  if (framework === "svelte")
    return [
      ["tag", "<script>"],
      ["", "\n"],
      ...indent([...imports, ...declarations], 1),
      ["", "\n"],
      ["tag", "</script>"],
      ["", "\n\n"],
      ...markup,
      ["", "\n"],
    ];
  return [
    ...imports,
    ["", "\n"],
    ...declarations,
    ["", declarations.length ? "\n\n" : "\n"],
    ["keyword", "export default function"],
    ["", " Example() {\n  "],
    ["keyword", "return"],
    ["", " (\n"],
    ...indent(markup, 2),
    ["", "\n  );\n}\n"],
  ];
}

export const plainText = (tokens: readonly Token[]) => tokens.map(([, text]) => text).join("");

function components(node: UiNode, found = new Set<string>()): Set<string> {
  if (isComponent(node.tag)) found.add(node.tag);
  for (const child of [node.children ?? [], ...Object.values(node.slots ?? {})].flat())
    if (typeof child !== "string") components(child, found);
  return found;
}

function printNode(
  framework: Framework,
  node: UiNode,
  consts: Map<string, unknown>,
  slot?: string,
): Token[] {
  const attributes: Token[][] = [];
  if (slot) attributes.push(attribute("slot", slot));
  for (const [name, value] of Object.entries(node.props ?? {})) {
    if (value === undefined) continue;
    if (value === HANDLER) {
      attributes.push([
        ["name", name],
        ["", "={() => console.log("],
        ["string", `"${name}"`],
        ["", ")}"],
      ]);
    } else if (typeof value === "object" && value !== null) {
      consts.set(name, value);
      attributes.push(
        framework === "solid"
          ? [
              ["name", name],
              ["", `={${name}}`],
            ]
          : [["", `{${name}}`]],
      );
    } else if (framework === "solid" && name === "style") {
      attributes.push(solidStyle(String(value)));
    } else attributes.push(attribute(name, value));
  }

  const body: Token[][] = [];
  for (const [name, content] of Object.entries(node.slots ?? {})) {
    if (framework === "astro") body.push(...astroSlot(name, content, consts));
    else if (framework === "svelte")
      body.push([
        ["", `{#snippet ${name}()}`],
        ...block(framework, content, consts),
        ["", "{/snippet}"],
      ]);
    else attributes.push(solidSlot(name, content, consts));
  }
  for (const child of node.children ?? [])
    body.push(typeof child === "string" ? textChild(child) : printNode(framework, child, consts));

  const open: Token[] = [["tag", `<${node.tag}`]];
  const inline = attributes.flatMap((tokens): Token[] => [["", " "], ...tokens]);
  const fits =
    plainText([...open, ...inline]).length < WIDTH - 16 && !plainText(inline).includes("\n");
  open.push(
    ...(fits
      ? inline
      : [
          ...attributes.flatMap((tokens): Token[] => [["", "\n  "], ...indentRest(tokens)]),
          ["", "\n"] as Token,
        ]),
  );
  if (!body.length) return [...open, ["tag", fits ? " />" : "/>"]];
  open.push(["tag", ">"]);
  const close: Token = ["tag", `</${node.tag}>`];
  const flat = body.flat();
  const inlineBody =
    fits &&
    body.every((part) => !plainText(part).includes("\n")) &&
    plainText([...open, ...flat]).length < WIDTH - 12 &&
    (typeof node.children?.[0] === "string" ||
      (!isComponent(node.tag) && !node.slots && node.children?.length === 1));
  if (inlineBody) return [...open, ...flat, close];
  return [
    ...open,
    ...body.flatMap((part): Token[] => [["", "\n"], ...indent(trimStart(part), 1)]),
    ["", "\n"],
    close,
  ];
}

/**
 * Text as markup, or as a string expression when it holds a character that markup reads as syntax.
 * `<` is escaped even there: a `</script>` in a string still ends a Svelte or Astro script block.
 */
function textChild(text: string): Token[] {
  if (!/[{}<>&]/.test(text)) return [["", text]];
  return [
    ["", "{"],
    ["string", quoted(text)],
    ["", "}"],
  ];
}

const quoted = (text: string) => JSON.stringify(text).replaceAll("<", "\\u003c");

/** Text on its own line loses the space that separated it from the control before it. */
function trimStart(tokens: Token[]): Token[] {
  const [[kind, text], ...rest] = tokens;
  return [[kind, text.trimStart()], ...rest];
}

function attribute(name: string, value: unknown): Token[] {
  if (value === true) return [["name", name]];
  if (typeof value === "string" && !/["{}<>&\n\\]/.test(value))
    return [
      ["name", name],
      ["", "="],
      ["string", `"${value}"`],
    ];
  return [
    ["name", name],
    ["", "={"],
    typeof value === "string" ? ["string", quoted(value)] : ["value", JSON.stringify(value)],
    ["", "}"],
  ];
}

function solidStyle(css: string): Token[] {
  const entries = css.split(";").map((rule) => rule.split(":").map((part) => part.trim()));
  const source = entries
    .map(([name, value]) => `${/^\w+$/.test(name) ? name : `"${name}"`}: "${value}"`)
    .join(", ");
  return [
    ["name", "style"],
    ["", `={{ ${source} }}`],
  ];
}

function astroSlot(name: string, content: Content, consts: Map<string, unknown>): Token[][] {
  const slot = name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
  if (content.length === 1 && typeof content[0] !== "string")
    return [printNode("astro", content[0], consts, slot)];
  return [printNode("astro", { tag: "Fragment", children: [...content] }, consts, slot)];
}

function solidSlot(name: string, content: Content, consts: Map<string, unknown>): Token[] {
  if (content.length === 1 && typeof content[0] === "string") return attribute(name, content[0]);
  const nodes = content.map((child): Token[] =>
    typeof child === "string" ? textChild(child) : printNode("solid", child, consts),
  );
  const body: Token[] =
    nodes.length === 1
      ? nodes[0]
      : [
          ["tag", "<>"],
          ...nodes.flatMap((part): Token[] => [["", "\n"], ...indent(part, 1)]),
          ["", "\n"],
          ["tag", "</>"],
        ];
  return [["name", name], ["", "={"], ...body, ["", "}"]];
}

/** Content between two markers: on one line when it is a single short part. */
function block(framework: Framework, content: Content, consts: Map<string, unknown>): Token[] {
  const parts = content.map((child): Token[] =>
    typeof child === "string" ? textChild(child) : printNode(framework, child, consts),
  );
  if (parts.length === 1 && !plainText(parts[0]).includes("\n")) return parts[0];
  return [...parts.flatMap((part): Token[] => [["", "\n"], ...indent(part, 1)]), ["", "\n"]];
}

/** A JavaScript literal: bare keys, one object per line once it gets long. */
function literal(value: unknown, depth: number): Token[] {
  if (typeof value === "string") return [["string", JSON.stringify(value)]];
  if (typeof value !== "object" || value === null) return [["value", String(value)]];
  const list = Array.isArray(value);
  const parts = list
    ? value.map((item) => literal(item, depth + 1))
    : Object.entries(value).map(([key, item]): Token[] => [
        ["", `${key}: `],
        ...literal(item, depth + 1),
      ]);
  const flat = parts.flatMap((part, at): Token[] => (at ? [["", ", "], ...part] : part));
  const [open, close] = list ? ["[", "]"] : ["{ ", " }"];
  if (plainText(flat).length < WIDTH - 20) return [["", open], ...flat, ["", close]];
  const pad = "  ".repeat(depth + 1);
  return [
    ["", open.trim()],
    ...parts.flatMap((part): Token[] => [["", `\n${pad}`], ...part, ["", ","]]),
    ["", `\n${"  ".repeat(depth)}${close.trim()}`],
  ];
}

function indentRest(tokens: Token[]): Token[] {
  return tokens.map(([kind, text]) => [kind, text.replaceAll("\n", "\n  ")]);
}

function indent(tokens: Token[], levels: number): Token[] {
  const pad = "  ".repeat(levels);
  return [
    ["", pad],
    ...tokens.map(([kind, text]): Token => [kind, text.replaceAll("\n", `\n${pad}`)]),
  ];
}
