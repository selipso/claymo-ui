// Server-side metadata only. Neither the browser entry point nor any bridge imports this module.
import { readFileSync } from "node:fs";
import { editDistance, searchText } from "@claymo/core/input";
import controls from "./controls.json" with { type: "json" };
import compound from "./compound.json" with { type: "json" };
import actions from "./actions.json" with { type: "json" };
import display from "./display.json" with { type: "json" };
import calendar from "./calendar.json" with { type: "json" };
import guidance from "./guidance.json" with { type: "json" };
import input from "./input.json" with { type: "json" };
import menu from "./menu.json" with { type: "json" };
import overlays from "./overlays.json" with { type: "json" };
import principles from "./principles.json" with { type: "json" };
import recipes from "./recipes/index.json" with { type: "json" };
import surfaces from "./surfaces.json" with { type: "json" };
import theme from "./theme.json" with { type: "json" };
import solidActions from "./solid/actions.js";
import solidCalendar from "./solid/calendar.js";
import solidDataTable from "./solid/data-table.js";
import solidInputs from "./solid/inputs.js";
import solidMenu from "./solid/menu.js";
import solidOverlays from "./solid/overlays.js";
import solidSurfaces from "./solid/surfaces.js";
export { theme };
export { componentMarkdown, propSignatures } from "./markdown.js";

const components = {
  ...controls,
  ...compound,
  ...actions,
  ...display,
  ...calendar,
  ...input,
  ...menu,
  ...overlays,
  ...surfaces,
};

const solidComponents = {
  ...solidActions,
  ...solidDataTable,
  ...solidCalendar,
  ...solidInputs,
  ...solidMenu,
  ...solidOverlays,
  ...solidSurfaces,
};

export const frameworks = Object.freeze(["astro", "svelte", "solid"]);
export const modes = Object.freeze(["system", "light", "dark"]);
export const palettes = Object.freeze(Object.keys(theme.palettes));
export const motionPresets = Object.freeze(Object.keys(theme.motion.presets));

// One definition for every component listed in theme.motion.components.
const motionProp = {
  type: "string",
  enum: motionPresets,
  description: `Motion preset for this component and its contents; omitted, it inherits the surrounding preset (default ${theme.motion.default}). See list_themes for what each preset does.`,
};

/** The `icon` prop of the components listed in theme.icons.components: one type, paired differently. */
function iconProp(framework, name) {
  const paired =
    name === "TextField"
      ? "Omitted, a type of email, password, search, tel or url shows its icon"
      : name === "Button" && framework === "svelte"
        ? "Omitted, the icon that matches the label is used if the preprocessor from @claymo/iconify/svelte is set up"
        : `Omitted, the icon that matches the ${name === "IconButton" ? "aria-label" : "label"} is used`;
  return {
    oneOf: [
      { type: "string" },
      {
        type: "object",
        required: ["body"],
        properties: {
          body: { type: "string" },
          width: { type: "number" },
          height: { type: "number" },
        },
      },
      { const: false },
    ],
    description: `A word ("save"), an Iconify name ("lucide:save") or icon data. Needs @claymo/iconify. ${paired}; false shows none.`,
  };
}

function choose(kind, value, choices) {
  if (!choices.includes(value))
    throw new RangeError(`Unknown ${kind} "${value}". Choose: ${choices.join(", ")}.`);
}

function bridgeFor(framework, name) {
  if (framework !== "solid") return components[name].bridges[framework];
  return Object.hasOwn(solidComponents, name) ? solidComponents[name] : undefined;
}

export function listComponents(framework) {
  choose("framework", framework, frameworks);
  return Object.keys(components)
    .filter((name) => bridgeFor(framework, name))
    .sort();
}

/** Prepends an import of the bridge components the example renders (as `<Name`), in list order. */
function componentExample(framework, names, markup) {
  const used = names.filter((name) => new RegExp(`<${name}\\b`).test(markup));
  const statement = `import { ${used.join(", ")} } from "@claymo/${framework}";`;
  const opening = framework === "astro" ? /^---\n/ : /^<script(?:\s[^>]*)?>\n/;
  if (opening.test(markup)) return markup.replace(opening, (match) => `${match}${statement}\n`);
  const header =
    framework === "astro" ? `---\n${statement}\n---` : `<script>\n${statement}\n</script>`;
  return `${header}\n\n${markup}`;
}

/** Tab objects take the same `icon` as the components that show one. */
function withTabIcons(framework, properties) {
  const item = properties.tabs?.items;
  if (!item) return properties;
  const items = { ...item, properties: { ...item.properties, icon: iconProp(framework, "Tab") } };
  return { ...properties, tabs: { ...properties.tabs, items } };
}

/** Configuration props are JSON data; native attributes, slots, bindings and callbacks belong in markup. */
export function getComponent(framework, name) {
  choose("framework", framework, frameworks);
  const bridge =
    typeof name === "string" && Object.hasOwn(components, name)
      ? bridgeFor(framework, name)
      : undefined;
  if (!bridge) {
    throw new RangeError(
      `No ${name} in @claymo/${framework}. Choose: ${listComponents(framework).join(", ")}.`,
    );
  }
  const { purpose, props } = components[name];
  return {
    framework,
    name,
    purpose: bridge.purpose ?? purpose,
    package: `@claymo/${framework}`,
    stylesheet: theme.stylesheet,
    props: {
      type: "object",
      properties: {
        ...props,
        ...withTabIcons(framework, bridge.props ?? {}),
        ...(theme.icons.components.includes(name) ? { icon: iconProp(framework, name) } : {}),
        ...(theme.motion.components.includes(name) ? { motion: motionProp } : {}),
      },
      required: bridge.required ?? [],
    },
    content: bridge.content,
    events: bridge.events,
    guidance: guidance[name],
    examples: bridge.examples.map(({ title, source }) => ({
      title,
      source: framework === "solid" ? source : componentExample(framework, bridge.imports, source),
    })),
  };
}

/** Rules for composing views, for people and coding agents. */
export const designPrinciples = principles;

const fillers = new Set(
  "a an and any are as at be by can do for from has have how i if in into is it its let like me my need of on one or our see should show some something that the their them there they this three to two up use user users want we what when where which who will with you your".split(
    " ",
  ),
);

const splitWords = (text) =>
  searchText(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Without common endings, so "Meetings" finds "meeting" and "deleting" finds "delete". */
const stem = (word) =>
  word.replace(/(?<=...)(?<!s)s$/, "").replace(/(?<=....)(?:ing|ed|able|e)$/, "");

const searchWords = (text) => splitWords(text).map(stem);
const searchTerms = (query) => [
  ...new Set(
    splitWords(query)
      .filter((word) => !fillers.has(word))
      .map(stem),
  ),
];

/** `label` is the name people know it by; `texts` are descriptions, the most telling first. */
function searchDocument(item, label, keywords, texts) {
  return {
    item,
    label,
    name: searchWords(label.replace(/([a-z])([A-Z])/g, "$1 $2")),
    phrases: keywords.map((text) => ({ text, words: searchWords(text) })),
    texts: texts.map(searchWords),
  };
}

const nameWeight = 6;
const keywordWeight = 4;
const textWeights = [2, 1];

function wordMatch(term, words) {
  if (words.includes(term)) return 1;
  return term.length > 2 && words.some((word) => word.startsWith(term)) ? 0.6 : 0;
}

const typoMatch = (term, words) =>
  term.length > 3 && words.some((word) => editDistance(term, word, 1) <= 1) ? 0.5 : 0;

/**
 * Ranks documents for a described need. Unlike the filter in a search field, not every word has to
 * match: rare words count more than common ones, and typing errors count only for unknown words.
 * `matched` names the keywords behind a result; documents that only mention a word in their
 * description have none and come after all others.
 */
function rankDocuments(documents, query, limit) {
  const terms = searchTerms(query);
  const spoken = new Set(searchWords(query));
  const weightOf = new Map();
  const ranked = documents.map(({ item, label, name, phrases }) => ({
    item,
    score: 0,
    // Part of a compound name says little: "list" is List, not ListItemIcon.
    coverage: spoken.has(stem(searchText(label)))
      ? 1
      : name.filter((word) => terms.includes(word)).length / name.length,
    matched: new Set(
      phrases
        .filter(({ words }) => words.every((word) => spoken.has(word)))
        .map(({ text }) => text),
    ),
  }));
  for (const term of terms) {
    const score = (match) =>
      documents.map(({ label, name, phrases, texts }, i) => {
        const { coverage, matched } = ranked[i];
        const named = match(term, name) * nameWeight * coverage;
        const hits = phrases
          .map(({ text, words }) => ({ text, words, match: match(term, words) }))
          .filter((hit) => hit.match);
        const keyword = Math.max(0, ...hits.map((hit) => hit.match)) * keywordWeight;
        if (named) matched.add(label);
        // Explain a synonym by the shortest keyword that has it, unless a whole phrase already does.
        if (hits.length && !hits.some(({ text }) => matched.has(text)))
          matched.add(
            hits.sort((a, b) => b.match - a.match || a.words.length - b.words.length)[0].text,
          );
        const described = texts.map((words, j) =>
          match === wordMatch ? match(term, words) * textWeights[j] : 0,
        );
        const all = [named, keyword, ...described];
        const best = Math.max(...all);
        // The most telling place decides; the others only separate equals.
        return best + (all.reduce((sum, hit) => sum + hit) - best) / 5;
      });
    let scores = score(wordMatch);
    if (!scores.some(Boolean)) scores = score(typoMatch);
    const found = scores.filter(Boolean).length;
    if (!found) continue;
    const weight = Math.log(1 + documents.length / found);
    weightOf.set(term, weight);
    scores.forEach((value, i) => (ranked[i].score += value * weight));
  }
  documents.forEach(({ phrases }, i) => {
    // A whole phrase ("time slot") says more than its words apart.
    for (const { text, words } of phrases)
      if (
        words.length > 1 &&
        words.every((word) => spoken.has(word)) &&
        ranked[i].matched.has(text)
      )
        for (const word of words) ranked[i].score += (weightOf.get(word) ?? 0.5) * 2;
  });
  const best = Math.max(0, ...ranked.map(({ score }) => score));
  // Someone who writes "TextField" means it. One word can be plain English ("more actions button"),
  // so it only counts as a name when it is the whole query.
  const words = splitWords(query);
  documents.forEach(({ label, name }, i) => {
    if (!words.includes(searchText(label)) || (name.length === 1 && words.length > 1)) return;
    ranked[i].score += best + 1;
    ranked[i].matched = new Set([label, ...ranked[i].matched]);
  });
  return ranked
    .filter(({ score }) => score > 0 && score >= best * 0.45)
    .sort((a, b) => Number(b.matched.size > 0) - Number(a.matched.size > 0) || b.score - a.score)
    .slice(0, limit)
    .map(({ item, matched }) => ({ item, matched: [...matched] }));
}

let componentDocuments;

/** Components for a described need ("pick a meeting time"), best first, each with the reason. */
export function searchComponents(framework, query, limit = 5) {
  choose("framework", framework, frameworks);
  componentDocuments ??= Object.keys(components).map((name) => {
    const { useWhen, pitfalls, keywords } = guidance[name];
    return searchDocument(name, name, keywords, [
      useWhen.join(" "),
      [components[name].purpose, ...pitfalls].join(" "),
    ]);
  });
  const available = componentDocuments.filter(({ item }) => bridgeFor(framework, item));
  const terms = searchTerms(query);
  return rankDocuments(available, query, limit).map(({ item, matched }) => {
    const { category, useWhen } = guidance[item];
    const hits = useWhen.map((text) => {
      const words = searchWords(text);
      return terms.filter((term) => wordMatch(term, words)).length;
    });
    return { name: item, category, why: useWhen[hits.indexOf(Math.max(...hits))], matched };
  });
}

const recipeSummary = ({ name, title, purpose, components, keywords }) => ({
  name,
  title,
  purpose,
  components,
  keywords,
});

/** Complete views built from several components, available for this framework. */
export function listRecipes(framework) {
  choose("framework", framework, frameworks);
  return recipes.filter(({ files }) => files[framework]).map(recipeSummary);
}

/** Recipes for a described need ("sign in page"), best first. */
export function searchRecipes(framework, query, limit = 3) {
  const documents = listRecipes(framework).map((recipe) =>
    searchDocument(recipe, recipe.title, [recipe.name, ...recipe.keywords], [recipe.purpose]),
  );
  return rankDocuments(documents, query, limit).map(({ item }) => item);
}

/** One recipe with its source: a complete file to copy and adapt. */
export function getRecipe(framework, name) {
  choose("framework", framework, frameworks);
  const recipe = recipes.find((entry) => entry.name === name);
  const file = recipe?.files[framework];
  if (!file) {
    const names = listRecipes(framework).map((entry) => entry.name);
    throw new RangeError(
      `No recipe "${name}" for ${framework}. Choose: ${names.join(", ") || "none available yet"}.`,
    );
  }
  const url = new URL(
    `reference/recipes/${file}`,
    import.meta.resolve("@claymo/core/package.json"),
  );
  return { framework, ...recipeSummary(recipe), file, source: readFileSync(url, "utf8") };
}

// Colors come from the shipped CSS, so the reference cannot drift from what renders. Resolved by
// package name, not relative to this module, so it still works once a bundler (e.g. an Astro
// prerender build) moves this code into another directory.
const tokensCss = readFileSync(
  new URL("css/tokens.css", import.meta.resolve("@claymo/core/package.json")),
  "utf8",
);

function tokenBlock(selector) {
  const start = tokensCss.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`tokens.css has no ${selector} block`);
  const body = tokensCss.slice(start, tokensCss.indexOf("}", start));
  return Object.fromEntries(
    [...body.matchAll(/(--clay-[\w-]+):\s*([^;]+);/g)].map((m) => m.slice(1)),
  );
}

function perMode(value) {
  const pair = /^light-dark\(\s*([^,]+?)\s*,\s*([^)]+?)\s*\)$/.exec(value);
  return pair ? { light: pair[1], dark: pair[2] } : { light: value, dark: value };
}

const colorRoles = {
  page: "--clay-page",
  surface: "--clay-surface",
  ink: "--clay-ink",
  primary: "--clay-primary",
  secondary: "--clay-secondary",
};
const rootTokens = tokenBlock(":root");

function paletteColors(palette) {
  const tokens = {
    ...rootTokens,
    ...(palette === "default" ? {} : tokenBlock(`[data-palette="${palette}"]`)),
  };
  const colors = { light: {}, dark: {} };
  for (const [role, token] of Object.entries(colorRoles)) {
    const { light, dark } = perMode(tokens[token]);
    colors.light[role] = light;
    colors.dark[role] = dark;
  }
  return colors;
}

/** Every palette an agent may choose, with the resolved colors of each mode. */
export function listThemes() {
  return palettes.map((palette) => ({
    palette,
    ...theme.palettes[palette],
    colors: paletteColors(palette),
  }));
}

function htmlTag(palette, mode) {
  const attributes = [
    'lang="en"',
    mode === "system" ? "" : `${theme.mode.attribute}="${mode}"`,
    palette === "default" ? "" : `${theme.palette.attribute}="${palette}"`,
  ];
  return `<html ${attributes.filter(Boolean).join(" ")}>`;
}

const setupFiles = {
  astro: (html, integration) => [
    {
      path: "astro.config.mjs",
      content: `import { defineConfig } from "astro/config";\nimport claymo from "@claymo/astro/integration";\n\nexport default defineConfig({ integrations: [${integration}] });\n`,
    },
    {
      path: "src/layouts/Layout.astro",
      content: `---\ninterface Props {\n  title: string;\n}\nconst { title } = Astro.props;\n---\n\n<!doctype html>\n${html}\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    <title>{title}</title>\n  </head>\n  <body>\n    <slot />\n  </body>\n</html>\n`,
    },
  ],
  svelte: (html) => [
    {
      path: "src/routes/+layout.svelte",
      content: `<script>\n  import "${theme.stylesheet}";\n  import "${theme.pageStylesheet}";\n  import "@claymo/iconify/auto";\n\n  let { children } = $props();\n</script>\n\n{@render children()}\n`,
    },
    {
      path: "src/app.html",
      content: `<!doctype html>\n${html}\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    %sveltekit.head%\n  </head>\n  <body data-sveltekit-preload-data="hover">\n    <div style="display: contents">%sveltekit.body%</div>\n  </body>\n</html>\n`,
    },
  ],
  solid: (html) => [
    {
      path: "package.json",
      content: `{
  "name": "claymo-solid-app",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "check": "tsc",
    "preview": "vite preview"
  }
}
`,
    },
    {
      path: "vite.config.ts",
      content: `import { defineConfig } from "vite";
import { claymoIcons } from "@claymo/iconify/vite";
import solid from "@solidjs/vite-plugin";

export default defineConfig({ plugins: [claymoIcons({ framework: "solid" }), solid()] });
`,
    },
    {
      path: "tsconfig.json",
      content: `{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "jsx": "preserve",
    "jsxImportSource": "@solidjs/web",
    "types": ["vite/client", "@claymo/iconify/types/solid"],
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["src", "vite.config.ts"]
}
`,
    },
    {
      path: "index.html",
      content: `<!doctype html>
${html}
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Claymo Solid</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,
    },
    {
      path: "src/main.tsx",
      content: `import { render } from "@solidjs/web";
import "${theme.stylesheet}";
import "${theme.pageStylesheet}";
import "@claymo/iconify/auto";
import App from "./App";

render(() => <App />, document.getElementById("root")!);
`,
    },
    {
      path: "src/App.tsx",
      content: `import { createSignal } from "solid-js";
import { Button } from "@claymo/solid";

export default function App() {
  const [count, setCount] = createSignal(0);
  return (
    <main>
      <h1>Claymo with Solid</h1>
      <Button variant="contained" onClick={() => setCount(count() + 1)}>
        Count: {count()}
      </Button>
    </main>
  );
}
`,
    },
  ],
};

const usage = {
  astro:
    'Wrap every page: `import Layout from "../layouts/Layout.astro";` then `<Layout title="Page title">…</Layout>`. Import components in each page\'s frontmatter.',
  svelte:
    'SvelteKit: write the files, then edit the existing vite.config.js or vite.config.ts, which Button icons need: add `import { claymoIcons } from "@claymo/iconify/vite";` and put `claymoIcons({ framework: "svelte" })` first in plugins, as in `plugins: [claymoIcons({ framework: "svelte" }), sveltekit()]`. Keep the options sveltekit() already has, such as its adapter. The layout applies to every route. Import components in each +page.svelte. In an Astro site with Svelte islands, use the astro setup instead.',
  solid:
    "For a new Solid 2 Vite app, write the setup files, run the install command, then run `npm run dev`. Replace src/App.tsx with any complete example from get_components or import components into your own TSX files.",
};

const iconNotes = {
  astro: [
    'Labels show a matching icon by default: "Save" gets a disk, unknown words get none. Pass icon="search" or icon="lucide:trash" to choose one, icon={false} for none. icons: false turns this off.',
    'For any other icon, install its set (npm install -D @iconify-json/lucide), write import Rocket from "~icons/lucide/rocket" and put <Rocket /> in a slot such as start-icon.',
  ],
  svelte: [
    'Labels show a matching icon by default: "Save" gets a disk, unknown words get none. Pass icon="search" or icon="lucide:trash" to choose one, icon={false} for none. Leave out the @claymo/iconify/auto import to turn this off.',
    "Svelte cannot read the text inside a Button at run time, so claymoIcons in the Vite config passes it when the app is built. It reads plain text only: for <Button>{label}</Button>, write icon={label}.",
    'For any other icon, install its set (npm install -D @iconify-json/lucide), add import "@claymo/iconify/types/svelte" to src/app.d.ts, write import Rocket from "~icons/lucide/rocket" and render <Rocket />, for example in the startIcon snippet.',
  ],
  solid: [
    'Labels show a matching icon by default: "Save" gets a disk, unknown words get none. Pass icon="search" or icon="lucide:trash" to choose one, icon={false} for none. Leave out the @claymo/iconify/auto import to turn this off.',
    'For any other icon, install its set (npm install -D @iconify-json/lucide), write import Rocket from "~icons/lucide/rocket" and pass startIcon={<Rocket />}.',
  ],
};

/** Exact files that load Claymo's CSS and icons and apply the chosen palette and mode. */
export function getSetup(framework, palette = "default", mode = "system", svelteIslands = false) {
  choose("framework", framework, frameworks);
  choose("palette", palette, palettes);
  choose("mode", mode, modes);
  const astro = framework === "astro";
  const solid = framework === "solid";
  const withIslands = astro && svelteIslands;
  const integration = `claymo({ icons: true${withIslands ? ", svelte: true" : ""} })`;
  return {
    framework,
    palette,
    mode,
    install: solid
      ? "npm install @claymo/core @claymo/solid @claymo/iconify solid-js@^2.0.3 @solidjs/web@^2.0.3 && npm install -D vite@^8 @solidjs/vite-plugin@^3.0.1 typescript@^6"
      : `npm install @claymo/core @claymo/${framework} @claymo/iconify` +
        (withIslands ? " @claymo/svelte @astrojs/svelte@9 svelte@5" : ""),
    files: setupFiles[framework](htmlTag(palette, mode), integration),
    usage: usage[framework],
    notes: [
      ...(astro
        ? [
            `The Claymo integration injects ${theme.stylesheet} and ${theme.pageStylesheet}. Set pageStyles: false to skip the page stylesheet.`,
            `If astro.config.mjs already has integrations, import claymo and add ${integration} to that list rather than replacing the config.`,
            ...(withIslands
              ? [
                  "The install command targets Astro 7. For Astro 5 use @astrojs/svelte@7 instead; for Astro 6 use @astrojs/svelte@8.",
                  "Use a client directive (e.g. client:load) on Svelte components.",
                ]
              : []),
          ]
        : [
            `${theme.pageStylesheet} sets the font, page colors and focus ring on every element. Remove that import only when embedding Claymo in a page styled by something else.`,
          ]),
      ...(solid
        ? [
            "The standalone install command targets Solid 2 and requires Node.js 22.12 or later.",
            "In an existing Solid 2 project, install @claymo/core, @claymo/solid and @claymo/iconify, keep your package.json, and merge only needed scripts and Vite/TypeScript settings. Apply the <html> attributes to your own index.html and import Claymo's CSS and @claymo/iconify/auto once in your existing entry point.",
          ]
        : []),
      ...iconNotes[framework],
      solid
        ? "If any component uses inflated, render ClayLighting once in your application root."
        : "If any component uses inflated, render ClayLighting once in the layout.",
      theme.componentColor,
    ],
  };
}
