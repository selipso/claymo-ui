import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  componentMarkdown,
  designPrinciples,
  frameworks,
  getComponent,
  getRecipe,
  getSetup,
  listComponents,
  listRecipes,
  listThemes,
  modes,
  palettes,
  propSignatures,
  searchComponents,
  searchRecipes,
  theme,
} from "@claymo/core/reference";
import { resolveIcon, searchIcons } from "@claymo/iconify";
import manifest from "../package.json" with { type: "json" };
import { reviewUsage } from "./review.js";

/** @typedef {import("@claymo/core/reference").Framework} Framework */

const componentNames = [...new Set(frameworks.flatMap(listComponents))].sort();
const frameworkChoices = frameworks.join(", ");

/**
 * @param {string | undefined} framework
 * @param {boolean} svelteIslands
 */
function instructions(framework, svelteIslands) {
  const project = framework
    ? `This project uses ${framework} (detected); every framework argument defaults to it.\n`
    : `Pass the project's framework (${frameworkChoices}) to each tool that accepts it.\n`;
  const islands = svelteIslands
    ? "Astro setup enables Svelte islands by default (detected); pass svelteIslands: false to disable them.\n"
    : "";
  return `Claymo builds claymorphic (soft, inflated) UIs from npm packages. ${project}${islands}For every view:
1. find_components with what the user needs ("pick a meeting time"), or list_recipes and get_recipe to start from a complete view.
2. get_components ONCE with every name you will use. Read guidance first, then copy the closest example and change only values its props allow.
3. Write the view. get_design_principles has the rules for layout, forms, states and phones; find_icon finds icons.
4. review_usage on every file you wrote. Fix what it finds and run it again until it is clean.
Claymo is not installed yet? First call list_themes to pick ONE palette and a mode, then get_setup: write or merge its files, then run its install command. Never replace an existing package.json.
Rules: never invent props or components. A component's color prop is a semantic role (primary, error, ...), never a palette name or a CSS color. Set theme attributes once on <html>, never on components. Raised clay means "press me": status labels stay flat.`;
}

/** @param {Framework | undefined} framework */
function frameworkInput(framework) {
  const schema = z.enum(frameworks);
  return framework
    ? schema
        .default(framework)
        .describe(`UI framework; defaults to ${framework}, detected from this project.`)
    : schema.describe(`The UI framework of the project: ${frameworkChoices}.`);
}

const readOnly = { readOnlyHint: true, idempotentHint: true, openWorldHint: false };

/**
 * JSON text for the model, one item per line. Thrown RangeErrors (bad combinations) reach the model
 * as isError results that list the valid choices.
 * @param {unknown} value
 * @returns {{ content: { type: "text"; text: string }[] }}
 */
const reply = (value) => ({ content: [{ type: "text", text: JSON.stringify(value, null, 1) }] });

/** What is needed to use a component correctly, in about a quarter of the full reference.
 * @param {Framework} framework
 * @param {string} name
 */
function essentials(framework, name) {
  const reference = getComponent(framework, name);
  const { category, useWhen, avoidWhen, pitfalls } = reference.guidance;
  return {
    name,
    package: reference.package,
    guidance: {
      category,
      useWhen,
      avoidWhen: avoidWhen.map(({ when, use }) => `${when}: use ${use}`),
      pitfalls,
    },
    props: propSignatures(reference),
    examples: reference.examples.slice(0, 1),
  };
}

const principlesMarkdown = () =>
  `# Claymo design principles\n\n${designPrinciples
    .map(({ title, rule }) => `## ${title}\n\n${rule}`)
    .join("\n\n")}\n`;

/** @param {string} text @returns {{ messages: { role: "user", content: { type: "text", text: string } }[] }} */
const ask = (text) => ({ messages: [{ role: "user", content: { type: "text", text } }] });

/**
 * @param {{ framework?: string, svelteIslands?: boolean }} [options]
 */
export function createServer({
  framework: projectFramework,
  svelteIslands: projectSvelteIslands = false,
} = {}) {
  if (projectFramework !== undefined && !frameworks.some((name) => name === projectFramework))
    throw new RangeError(`Unknown framework "${projectFramework}". Choose: ${frameworkChoices}.`);
  const detected = /** @type {Framework | undefined} */ (projectFramework);
  const server = new McpServer(
    { name: "claymo", version: manifest.version },
    { instructions: instructions(detected, projectSvelteIslands) },
  );
  const framework = frameworkInput(detected);

  server.registerTool(
    "find_components",
    {
      title: "Find Claymo components for a need",
      description:
        "Start here. Describe what the user needs in plain words; returns the components that do it, best first, with the use that fits (why) and the keywords the query hit (matched), and complete recipes that fit.",
      inputSchema: {
        framework,
        query: z
          .string()
          .trim()
          .min(1)
          .describe('One need per call, e.g. "pick a meeting time" or "status of an invoice".'),
      },
      annotations: readOnly,
    },
    async ({ framework, query }) => {
      const components = searchComponents(framework, query);
      const recipes = searchRecipes(framework, query).map(({ name, purpose }) => ({
        name,
        purpose,
      }));
      return reply({
        components,
        recipes,
        ...(components.length
          ? {}
          : {
              hint: "Nothing matches. Describe the task in other English words, or call list_components.",
            }),
      });
    },
  );

  server.registerTool(
    "list_recipes",
    {
      title: "List Claymo recipes",
      description:
        "Lists complete views (forms, settings, tables with details, ...) built from several components, each with its purpose and components.",
      inputSchema: { framework },
      annotations: readOnly,
    },
    async ({ framework }) =>
      reply(
        listRecipes(framework).map(({ name, title, purpose, components }) => ({
          name,
          title,
          purpose,
          components: components.join(", "),
        })),
      ),
  );

  server.registerTool(
    "get_recipe",
    {
      title: "Get a Claymo recipe",
      description:
        "Returns one recipe as a complete file with imports, ready to copy and adapt to the project's data.",
      inputSchema: {
        framework,
        name: z.string().describe("A recipe name from list_recipes or find_components."),
      },
      annotations: readOnly,
    },
    async ({ framework, name }) => {
      const { keywords: _keywords, ...recipe } = getRecipe(framework, name);
      return reply(recipe);
    },
  );

  server.registerTool(
    "list_components",
    {
      title: "List Claymo components",
      description:
        "Lists every component you can import for this framework with its category and purpose. Use only these names.",
      inputSchema: { framework },
      annotations: readOnly,
    },
    async ({ framework }) =>
      reply(
        listComponents(framework).map((name) => {
          const { category, useWhen } = getComponent(framework, name).guidance;
          return { name, category, purpose: useWhen[0] };
        }),
      ),
  );

  server.registerTool(
    "get_components",
    {
      title: "Get Claymo components",
      description:
        'For each requested name, in order: guidance (when to use it, what to use instead, common mistakes), props and copyable examples with imports. "essentials" gives prop names with types and the first example (MotionPreset names are in list_themes); "full" adds prop descriptions, content (slots, snippets or JSX props), events and every example. Request every component you need in one call.',
      inputSchema: {
        framework,
        names: z
          .array(z.enum(componentNames))
          .min(1)
          .describe('Component names returned by the other tools, e.g. ["Button", "Dialog"].'),
        detail: z
          .enum(["essentials", "full"])
          .optional()
          .describe("Default: full for one or two names, essentials for more."),
      },
      annotations: readOnly,
    },
    async ({ framework, names, detail = names.length > 2 ? "essentials" : "full" }) =>
      reply(
        names.map((name) =>
          detail === "full" ? getComponent(framework, name) : essentials(framework, name),
        ),
      ),
  );

  server.registerTool(
    "get_design_principles",
    {
      title: "Get Claymo design principles",
      description:
        "Returns the rules for composing a view: what may look raised, actions, spacing, forms, empty, loading and error states, phones, color, motion, languages and dates.",
      annotations: readOnly,
    },
    async () => reply(designPrinciples),
  );

  server.registerTool(
    "find_icon",
    {
      title: "Find an icon",
      description:
        'Finds icons for a word or phrase, e.g. "delete" or "send invoice". With @claymo/iconify set up, components already show the icon that matches their label, so call this only to choose another one.',
      inputSchema: {
        query: z
          .string()
          .trim()
          .min(1)
          .describe("What the icon stands for, in one to three words."),
        limit: z.number().int().min(1).max(30).default(8),
      },
      annotations: readOnly,
    },
    async ({ query, limit }) => {
      const exact = searchIcons(query, limit);
      // "send invoice" as a whole matches nothing: look up its words.
      const found = exact.length
        ? exact
        : query.split(/\s+/).flatMap((word) => searchIcons(word, limit));
      const icons = [...new Map(found.map(({ name, icon }) => [name, { name, icon }])).values()];
      return reply({
        icons: icons.slice(0, limit),
        automatic: resolveIcon(query)
          ? `A label or icon="${query}" shows an icon without further setup.`
          : `No icon is paired with "${query}". Pass icon with a name from icons, or icon={false} for none.`,
        others:
          'Any Iconify icon is a component with the Vite plugin from @claymo/iconify/vite: import Rocket from "~icons/lucide/rocket".',
      });
    },
  );

  server.registerTool(
    "review_usage",
    {
      title: "Review code that uses Claymo",
      description:
        "Last step. Checks one file or snippet without running it: unknown components and props, invalid values, missing required props and labels, icon-only buttons without a name, native controls, more than one primary action, flat Chips used as buttons, hard-coded colors, widths that break phones and removed focus rings. Returns each problem with its line and the fix.",
      inputSchema: {
        framework,
        code: z
          .string()
          .min(1)
          .max(200_000)
          .describe("The complete source of one .astro, .svelte or .tsx file, or a snippet of it."),
      },
      annotations: readOnly,
    },
    async ({ framework, code }) => {
      const { components, findings } = reviewUsage(framework, code);
      return reply({
        components,
        findings,
        next: findings.length
          ? "Fix every error, and each warning unless there is a reason not to. Then run review_usage again."
          : "No problems found in the source. Now check it in a browser at 320px wide, with the keyboard only, and in light and dark mode.",
      });
    },
  );

  server.registerTool(
    "list_themes",
    {
      title: "List Claymo themes",
      description:
        "For a new project, before get_setup. Lists every palette with a description and its page, surface, ink, primary and secondary colors in light and dark mode, the available modes, and the motion presets with their tokens.",
      annotations: readOnly,
    },
    async () => {
      const { components: _components, ...motion } = theme.motion;
      return reply({ modes, palettes: listThemes(), overrides: theme.overrides, motion });
    },
  );

  server.registerTool(
    "get_setup",
    {
      title: "Get Claymo setup files",
      description:
        "Only when Claymo is not installed yet. Returns the install command and setup files that load Claymo's CSS and apply the chosen palette and mode. Follow the notes when merging into an existing project.",
      inputSchema: {
        framework,
        palette: z.enum(palettes).default("default").describe("A palette from list_themes."),
        mode: z
          .enum(modes)
          .default("system")
          .describe("system follows the visitor's preference; light or dark forces one."),
        svelteIslands: z
          .boolean()
          .default(projectSvelteIslands)
          .describe("Astro only: also enable Svelte islands for @claymo/svelte."),
      },
      annotations: readOnly,
    },
    async ({ framework, palette, mode, svelteIslands }) =>
      reply(getSetup(framework, palette, mode, svelteIslands)),
  );

  /** @param {URL} uri @param {string} text */
  const markdown = (uri, text) => ({
    contents: [{ uri: uri.href, mimeType: "text/markdown", text }],
  });

  server.registerResource(
    "principles",
    "claymo://principles",
    {
      title: "Claymo design principles",
      description: "Rules for composing views with Claymo.",
      mimeType: "text/markdown",
    },
    async (uri) => markdown(uri, principlesMarkdown()),
  );

  server.registerResource(
    "component",
    new ResourceTemplate("claymo://component/{framework}/{name}", {
      list: async () => ({
        resources: (detected ? [detected] : frameworks).flatMap((bridge) =>
          listComponents(bridge).map((name) => ({
            uri: `claymo://component/${bridge}/${name}`,
            name: `${name} (${bridge})`,
            mimeType: "text/markdown",
          })),
        ),
      }),
      complete: {
        framework: (value) => frameworks.filter((name) => name.startsWith(value)),
        name: (value) =>
          componentNames.filter((name) => name.toLowerCase().startsWith(value.toLowerCase())),
      },
    }),
    {
      title: "Claymo component reference",
      description: "Guidance, props, content, events and examples of one component.",
      mimeType: "text/markdown",
    },
    async (uri, { framework, name }) =>
      markdown(
        uri,
        componentMarkdown([
          getComponent(/** @type {Framework} */ (String(framework)), String(name)),
        ]),
      ),
  );

  const bridgeInput = z
    .enum(frameworks)
    .optional()
    .describe(`UI framework: ${frameworkChoices}.${detected ? ` Default: ${detected}.` : ""}`);

  server.registerPrompt(
    "build_ui",
    {
      title: "Build a view with Claymo",
      description: "Builds a page or part of one from a short brief, then reviews it.",
      argsSchema: {
        brief: z.string().describe("What to build and for whom."),
        framework: bridgeInput,
      },
    },
    ({ brief, framework = detected }) =>
      ask(`Build this with Claymo${framework ? ` for ${framework}` : ""}:

${brief}

1. List the things a person does or reads in this view. Call find_components for each, and list_recipes for a starting point.
2. Call get_components once with every component you chose, and get_design_principles.
3. Write complete files with realistic content. Cover the loading, empty and error states of everything that loads data. Start with one column at 320px.
4. Call review_usage for every file, fix the findings and repeat until it is clean.
5. Say which files you changed and what you could not check.`),
  );

  server.registerPrompt(
    "review_ui",
    {
      title: "Review a view built with Claymo",
      description: "Reviews code against the reference and the design principles.",
      argsSchema: {
        code: z.string().describe("The source of the view, or the path of its file."),
        framework: bridgeInput,
      },
    },
    ({ code, framework = detected }) =>
      ask(`Review this ${framework ?? "Astro, Svelte or Solid"} code, which uses Claymo:

${code}

1. Call review_usage with the complete source.
2. Call get_components for the components it uses and get_design_principles. Compare: is each component the right one for its job, are the pitfalls avoided, are the loading, empty and error states there, is there one primary action?
3. Report the problems, most serious first, each with its line, what goes wrong for the person using it, and the changed code. Do not list things that are fine.`),
  );

  return server;
}
