import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import claymo from "../src/integration.js";

const src = fileURLToPath(new URL("../src/", import.meta.url));

/**
 * Runs the setup hook like Astro and returns the injected code by stage, without the stylesheets,
 * and what component scripts import as `client-setup.ts`.
 */
async function injected(options, config = {}) {
  const scripts = {};
  const warnings = [];
  const plugins = [];
  await claymo(options).hooks["astro:config:setup"](
    /** @type {any} */ ({
      config: { integrations: [], ...config },
      injectScript(stage, code) {
        if (!code.includes(".css")) scripts[stage] = `${scripts[stage] ?? ""}${code}\n`;
      },
      updateConfig: ({ vite }) => plugins.push(...(vite?.plugins ?? [])),
      logger: { warn: (text) => warnings.push(text) },
    }),
  );
  const setup = plugins.find(({ name }) => name === "@claymo/astro:client-setup");
  return { scripts, warnings, setup, component: setup?.load(`${src}client-setup.ts`) };
}

/** Prints an expression, awaited, after running injected code in a fresh process. */
function evaluate(code, expression, before = "") {
  const source = `${before}\n${code}\nimport { getLocale, hasIconResolver, message } from "@claymo/core";\nconsole.log(JSON.stringify(await ${expression}));`;
  return JSON.parse(
    execFileSync(process.execPath, ["--input-type=module", "-e", source], {
      cwd: src,
      encoding: "utf8",
    }),
  );
}

/** The parts of a page that the browser code reads; `match` is what `querySelector` finds. */
const page = (lang, match = "null") => `
  const listeners = {};
  const emit = (type) => listeners[type]?.forEach((listener) => listener());
  const settled = () => new Promise((resolve) => setTimeout(resolve, 200));
  const asked = [];
  globalThis.document = {
    documentElement: { lang: ${JSON.stringify(lang)} },
    match: ${match},
    querySelector(selector) { asked.push(selector); return this.match; },
    addEventListener: (type, listener) => (listeners[type] ??= []).push(listener),
  };`;

const i18n = {
  defaultLocale: "en",
  locales: ["en", { path: "brasil", codes: ["pt-BR", "pt"] }, "de"],
};

test("a regional locale also serves pages that ask for its language", async () => {
  const { scripts } = await injected({ locale: "pt-BR" });
  assert.deepEqual(
    evaluate(
      scripts["page-ssr"],
      `[getLocale(), message("close", {}, "pt"), message("close", {}, "pt-PT"), message("close")]`,
    ),
    ["pt-BR", "Fechar", "Fechar", "Fechar"],
  );
});

test("i18n routing brings the strings of every language to the server", async () => {
  const { scripts } = await injected({}, { i18n });
  assert.deepEqual(
    evaluate(
      scripts["page-ssr"],
      `["en", "pt-BR", "de", "fr"].map((locale) => message("close", {}, locale)).concat(getLocale())`,
    ),
    ["Close", "Fechar", "Schließen", "Close", "en"],
  );
});

test("in the browser, controllers and islands speak the language of the page", async () => {
  const { scripts, component } = await injected({}, { i18n });
  const speak = `[getLocale(), message("close")]`;
  for (const code of [scripts["before-hydration"], component]) {
    assert.deepEqual(evaluate(code, speak, page("de")), ["de", "Schließen"]);
    assert.deepEqual(evaluate(code, speak, page("pt")), ["pt", "Fechar"]);
    assert.deepEqual(evaluate(code, speak, page("fr")), ["en", "Close"]);
    assert.deepEqual(evaluate(code, speak, page("")), ["en", "Close"]);
    // ClientRouter swaps <html lang> without running the script again.
    assert.deepEqual(
      evaluate(
        code,
        `(document.documentElement.lang = "de", emit("astro:after-swap"), ${speak})`,
        page("en"),
      ),
      ["de", "Schließen"],
    );
  }
});

test("no option adds a script to pages without components or islands", async () => {
  for (const [options, config] of [
    [{ icons: true }],
    [{ locale: "de" }],
    [{ icons: true, locale: "de", svelte: true }, { i18n }],
  ]) {
    const { scripts } = await injected(options, config);
    assert.deepEqual(Object.keys(scripts).sort(), ["before-hydration", "page-ssr"]);
  }
});

test("component scripts fetch the icons only for pages with a list to fill", async () => {
  const { component } = await injected({ icons: true });
  const loaded = "settled().then(() => hasIconResolver())";
  assert.equal(evaluate(component, loaded, page("en")), false);
  assert.equal(evaluate(component, loaded, page("en", "{}")), true);
  assert.equal(
    evaluate(
      component,
      `(document.match = {}, emit("astro:page-load"), settled()).then(() => hasIconResolver())`,
      page("en"),
    ),
    true,
    "after ClientRouter navigation",
  );
  const [selector] = evaluate(component, "asked", page("en"));
  for (const part of ["select", "suggestions", "autocomplete", "menu"])
    assert.ok(selector.includes(part), part);
});

test("the client setup replaces its own module only, and only when there is something to set", async () => {
  const { setup, component } = await injected({ locale: "de" });
  assert.doesNotMatch(component, /iconify/);
  assert.equal(setup.load(`${src}client-setup.ts?v=1`), component);
  assert.equal(setup.load(`${src}lifecycle.ts`), undefined);
  assert.equal((await injected({})).setup, undefined);
});

test("icons know every routed language", async () => {
  const { scripts } = await injected({ icons: true, locale: "de" }, { i18n });
  const icons = `import { resolveIcon } from "@claymo/iconify";\n`;
  assert.deepEqual(
    evaluate(
      icons + scripts["page-ssr"],
      `["Speichern", "Save changes", "Salvar", "Enregistrer"].map((label) => !!resolveIcon(label))`,
    ),
    [true, true, true, false],
  );
});

test("a language without strings is named once, and nothing is injected without options", async () => {
  const { warnings } = await injected(
    { locale: "sv" },
    { i18n: { defaultLocale: "sv", locales: ["sv", "en", "sv-FI"] } },
  );
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /"sv"/);
  assert.deepEqual((await injected({})).scripts, {});
});
