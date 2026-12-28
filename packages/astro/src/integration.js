// Plain JavaScript, unlike the components: Astro loads astro.config.mjs through Vite's module runner,
// which closes before integration hooks run. A .ts file in node_modules would execute inside that
// runner and its later `import("@astrojs/svelte")` would fail; a .js file loads natively in Node.

import { fileURLToPath } from "node:url";

/** Languages with a string pack in `@claymo/core/locales`. English is built in. */
const packs = new Set(["ar", "de", "es", "fr", "it", "ja", "ko", "nl", "pt", "zh"]);

/**
 * Sets up Claymo in an Astro project: injects the stylesheet into every page and, optionally, icons
 * for labels, a language and Svelte islands. Use it once in `astro.config.mjs`:
 * `integrations: [claymo()]`.
 * @param {import("./integration").ClaymoOptions} [options]
 * @returns {import("astro").AstroIntegration}
 */
export default function claymo({ pageStyles = true, svelte = false, icons = false, locale } = {}) {
  return {
    name: "@claymo/astro",
    hooks: {
      async "astro:config:setup"({ config, injectScript, updateConfig, logger }) {
        // `page-ssr` imports load before each page's own CSS, so project styles override Claymo.
        injectScript("page-ssr", 'import "@claymo/core/claymo.css";');
        if (pageStyles) injectScript("page-ssr", 'import "@claymo/core/page.css";');

        // Component scripts load core as plain modules from node_modules. A prebundled second copy for
        // everyone else would keep the icons and the language to itself in dev.
        updateConfig({
          vite: { optimizeDeps: { exclude: ["@claymo/core", "@claymo/iconify"] } },
        });

        // No `page` script: it would load on every page, and server-rendered icons and strings need
        // no JavaScript. Islands load `before-hydration` and wait for it, so they hydrate with what
        // the server rendered; component scripts import client-setup.ts.
        const setup = setupScripts({ icons, locale, i18n: config.i18n, logger });
        if (setup) {
          injectScript("page-ssr", setup.server);
          injectScript("before-hydration", setup.islands);
          updateConfig({ vite: { plugins: [clientSetup(setup.components)] } });
        }

        const hasSvelte = config.integrations.some(({ name }) => name === "@astrojs/svelte");
        if (icons)
          updateConfig({ vite: { plugins: await importIconPlugins(svelte || hasSvelte) } });
        if (svelte && !hasSvelte)
          updateConfig({ integrations: [(await importSvelteIntegration())()] });
      },
      "astro:config:done"({ injectTypes }) {
        if (icons)
          injectTypes({
            filename: "icons.d.ts",
            content: '/// <reference types="@claymo/iconify/types/astro" />\n',
          });
      },
    },
  };
}

/** @param {string} locale */
const languageOf = (locale) => /** @type {string} */ (locale.toLowerCase().split("-")[0]);

/** What the browser fills with labels, and so with icons: option lists and menus. */
const lists = [
  "select.clay-text-field__input:not([data-clay-native])",
  "[data-clay-suggestions]",
  "[data-clay-autocomplete]",
  "[data-clay-menu]",
].join(", ");

/**
 * Code that turns on icons and languages, for the server, for islands and for component scripts.
 * The strings of every routed language are loaded everywhere: a component asks for those of its
 * page, and `/pt/` may stand for "pt-BR".
 * @param {{
 *   icons: boolean,
 *   locale: string | undefined,
 *   i18n: import("astro").AstroConfig["i18n"],
 *   logger: import("astro").AstroIntegrationLogger,
 * }} options
 */
function setupScripts({ icons, locale, i18n, logger }) {
  const current = locale ?? defaultCode(i18n);
  if (!icons && !current) return undefined;
  const routed = (i18n?.locales ?? []).flatMap((entry) =>
    typeof entry === "string" ? entry : entry.codes,
  );
  const languages = [...new Set([...(current ? [current] : []), ...routed].map(languageOf))];
  const strings = current ? stringsScript(current, languages, logger) : "";
  // The server answers every page with one process, so components pass their page's language along.
  // A browser shows one page at a time, and its controllers and islands take that page's language.
  const browserStrings =
    current && routed.length ? strings + followPageScript(current, languages) : strings;
  if (!icons) return { server: strings, islands: browserStrings, components: browserStrings };

  const options = routed.length ? JSON.stringify({ locales: languages }) : "";
  // Astro joins the scripts of all integrations into one module, hence the prefixed names.
  const iconsNow = `import { enableIcons as claymoIcons } from "@claymo/iconify";
claymoIcons(${options});
`;
  const load = options
    ? `import("@claymo/iconify").then(({ enableIcons }) => enableIcons(${options}))`
    : 'import("@claymo/iconify/auto")';
  // The word table is large, so only pages with a list to fill fetch it. It is there long before a
  // list opens; one opened sooner shows its labels without icons. So does a page whose request
  // failed (offline, or left before it finished); the next page tries again.
  const iconsForLists = `import { onEveryPage } from "./lifecycle.ts";
let icons;
onEveryPage(() => {
  if (document.querySelector(${JSON.stringify(lists)}))
    icons ??= ${load}.catch(() => (icons = undefined));
});
`;
  return {
    server: iconsNow + strings,
    islands: iconsNow + browserStrings,
    components: browserStrings + iconsForLists,
  };
}

/**
 * @param {string} current
 * @param {string[]} languages
 * @param {import("astro").AstroIntegrationLogger} logger
 */
function stringsScript(current, languages, logger) {
  const translated = languages.filter((language) => packs.has(language));
  for (const language of languages)
    if (language !== "en" && !packs.has(language))
      logger.warn(
        `Claymo has no strings for "${language}" yet, so its own labels stay English there. Register yours with defineMessages("${language}", { … }) from @claymo/core.`,
      );
  return [
    'import * as claymoCore from "@claymo/core";',
    ...(translated.length ? ['import * as claymoStrings from "@claymo/core/locales";'] : []),
    ...translated.map(
      (language) => `claymoCore.defineMessages("${language}", claymoStrings.${language});`,
    ),
    `claymoCore.setLocale(${JSON.stringify(current)});\n`,
  ].join("\n");
}

/**
 * @param {string} current
 * @param {string[]} languages
 */
const followPageScript = (current, languages) => `{
  const languages = ${JSON.stringify(languages)};
  const followPage = () => {
    const { lang } = document.documentElement;
    const routed = languages.includes(lang.toLowerCase().split("-")[0]);
    claymoCore.setLocale(routed ? lang : ${JSON.stringify(current)});
  };
  followPage();
  document.addEventListener("astro:after-swap", followPage);
}
`;

/**
 * Vite plugin that puts the project's setup in place of the empty client-setup.ts.
 * @param {string} code
 */
function clientSetup(code) {
  // Vite writes module ids with forward slashes on every system.
  const file = fileURLToPath(new URL("./client-setup.ts", import.meta.url)).replaceAll("\\", "/");
  return {
    name: "@claymo/astro:client-setup",
    enforce: /** @type {const} */ ("pre"),
    /** @param {string} id */
    load: (id) => (id.split("?")[0] === file ? code : undefined),
  };
}

/**
 * Astro names the default locale by its code or, for a custom path, by that path.
 * @param {import("astro").AstroConfig["i18n"]} i18n
 */
function defaultCode(i18n) {
  if (!i18n) return undefined;
  const entry = i18n.locales.find(
    (candidate) => typeof candidate === "object" && candidate.path === i18n.defaultLocale,
  );
  return typeof entry === "object" ? entry.codes[0] : i18n.defaultLocale;
}

/**
 * Icon components for .astro files and, with islands, for .svelte files, whose Buttons also get
 * their icon from their text.
 * @param {boolean} svelte
 */
async function importIconPlugins(svelte) {
  const { claymoIcons } = await importIconify();
  return [
    ...(svelte ? [claymoIcons({ framework: "svelte" })] : []),
    claymoIcons({ framework: "astro" }),
  ];
}

/**
 * Dynamic imports on purpose: @claymo/iconify and @astrojs/svelte are optional, and a static import
 * would break the projects that don't install them.
 */
async function importIconify() {
  try {
    return await import("@claymo/iconify/vite");
  } catch (cause) {
    throw new Error("claymo({ icons: true }) needs the icon package: npm install @claymo/iconify", {
      cause,
    });
  }
}

async function importSvelteIntegration() {
  try {
    return (await import("@astrojs/svelte")).default;
  } catch (cause) {
    throw new Error(
      "claymo({ svelte: true }) needs Svelte islands: npm install @astrojs/svelte svelte @claymo/svelte",
      { cause },
    );
  }
}
