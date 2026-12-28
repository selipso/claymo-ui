// Text renderings of the reference for readers that are not the MCP tools: llms.txt files, the
// site's .md pages and MCP resources. Pure functions over what getComponent returns.

const quoted = (value) => (typeof value === "string" ? `'${value}'` : JSON.stringify(value));

/** A JSON Schema prop as a TypeScript-like type. */
function typeText(schema) {
  if (Object.hasOwn(schema, "const")) return quoted(schema.const);
  if (schema.enum) return schema.enum.map(quoted).join(" | ");
  const variants = schema.oneOf ?? schema.anyOf;
  if (variants) return variants.map(typeText).join(" | ");
  if (Array.isArray(schema.type))
    return schema.type.map((type) => typeText({ ...schema, type })).join(" | ");
  if (schema.type === "array") {
    const items = schema.items ? typeText(schema.items) : "unknown";
    return /[|=]/.test(items.replace(/\{[^{}]*\}/g, "")) ? `(${items})[]` : `${items}[]`;
  }
  if (schema.type === "integer") return "number";
  if (schema.type === "object") {
    if (!schema.properties) return "object";
    if (schema.properties.body) return "IconData";
    const fields = Object.entries(schema.properties).map(
      ([name, field]) => `${name}${schema.required?.includes(name) ? "" : "?"}: ${typeText(field)}`,
    );
    return `{ ${fields.join("; ")} }`;
  }
  // Code-valued props have no JSON type; their description starts with the signature.
  return (
    schema.type ??
    /\([^)]*\)\s*=>\s*\w+(?:\[\])?(?:\s*\|\s*\w+)*/.exec(schema.description ?? "")?.[0] ??
    "function"
  );
}

const signature = (name, schema, required) =>
  `${name}${required ? "" : "?"}: ${typeText(schema)}` +
  // An omitted boolean is false; only defaults that would surprise are worth the words.
  ("default" in schema && schema.default !== false ? ` = ${quoted(schema.default)}` : "");

/**
 * Every prop of a component on one line each: `size?: 'small' | 'medium' = 'medium'`. Types that
 * repeat across components go by their name in @claymo/core: IconData, MotionPreset.
 */
export function propSignatures({ props }) {
  return Object.entries(props.properties).map(([name, schema]) =>
    name === "motion"
      ? "motion?: MotionPreset"
      : signature(name, schema, props.required.includes(name)),
  );
}

const labels = { astro: "Astro", svelte: "Svelte", solid: "Solid" };
const fences = { astro: "astro", svelte: "svelte", solid: "tsx" };
const list = (items) => items.map((item) => `- ${item}`).join("\n");
const section = (heading, body) => (body ? [`${heading}\n\n${body}`] : []);

function propList(entries) {
  return list(
    entries.map(([name, { schema, required }]) => {
      const { description } = schema;
      return `\`${signature(name, schema, required)}\`${description ? `: ${description}` : ""}`;
    }),
  );
}

/**
 * One component as Markdown, for one framework or several. Props that are the same in every given
 * framework are listed once. `level` is the depth of the title.
 */
export function componentMarkdown(references, level = 1) {
  const [{ name, purpose, guidance }] = references;
  const h = (depth) => "#".repeat(level + depth);
  const perFramework = references.map(({ props }) =>
    Object.entries(props.properties).map(([key, schema]) => {
      const required = props.required.includes(key);
      return [key, { schema, required, id: JSON.stringify([key, required, schema]) }];
    }),
  );
  const shared = new Set(
    perFramework[0]
      .map(([, { id }]) => id)
      .filter((id) => perFramework.every((props) => props.some(([, prop]) => prop.id === id))),
  );
  const { useWhen, avoidWhen, pitfalls, related, category } = guidance;
  return [
    `${h(0)} ${name}`,
    `> ${purpose}`,
    `Category: ${category}. Import: ${references
      .map((reference) => `\`import { ${name} } from "${reference.package}";\``)
      .join(" or ")}`,
    ...section(`${h(1)} Use it for`, list(useWhen)),
    ...section(
      `${h(1)} Use something else when`,
      list(avoidWhen.map(({ when, use }) => `${when}: use ${use}.`)),
    ),
    ...section(`${h(1)} Get these right`, list(pitfalls)),
    `Related: ${related.join(", ")}`,
    ...section(`${h(1)} Props`, propList(perFramework[0].filter(([, { id }]) => shared.has(id)))),
    ...references.flatMap(({ framework, content, events, examples }, index) => [
      `${h(1)} ${labels[framework]}`,
      ...section(
        `${h(2)} Props only in ${labels[framework]}`,
        propList(perFramework[index].filter(([, { id }]) => !shared.has(id))),
      ),
      ...section(`${h(2)} Content`, list(content)),
      ...section(`${h(2)} Events`, list(events)),
      ...examples.map(
        ({ title, source }) =>
          `${h(2)} Example: ${title}\n\n\`\`\`${fences[framework]}\n${source.trim()}\n\`\`\``,
      ),
    ]),
  ].join("\n\n");
}
