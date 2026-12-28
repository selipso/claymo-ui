import assert from "node:assert/strict";
import { test } from "node:test";
import { claymoIcons } from "./vite.js";

const plugins = ["astro", "svelte", "solid"].map(
  (framework) => /** @type {any} */ (claymoIcons({ framework })),
);

/** Runs a hook the way Vite does: the first plugin with an answer wins. */
async function first(hook, ...args) {
  for (const plugin of plugins) {
    const result = await plugin[hook].handler.call({ addWatchFile() {} }, ...args);
    if (result) return result;
  }
}

test("side by side, each framework's files get their own kind of component", async () => {
  for (const [importer, extension, code] of [
    ["/src/Page.astro", ".astro", /Astro\.props/],
    ["/src/Island.svelte?raw", ".svelte", /\$props\(\)/],
    ["/src/App.tsx", ".tsx", /export default \(props/],
  ]) {
    const id = await first("resolveId", "~icons/lucide/rocket", importer);
    assert.ok(id.endsWith(`lucide/rocket${extension}`), id);
    const module = await first("load", id);
    assert.match(module.code, code);
    assert.match(module.code, /width="1em"/);
    assert.match(module.code, /class="clay-icon"/);
    assert.match(module.code, /aria-hidden="true"/);
  }
});

test("options reach unplugin-icons, and iconCustomizer has the last word", async () => {
  const plugin = /** @type {any} */ (
    claymoIcons({
      framework: "svelte",
      customCollections: { acme: { logo: '<svg viewBox="0 0 8 8"><path d="M0 0h8v8z"/></svg>' } },
      iconCustomizer(collection, icon, props) {
        props["aria-hidden"] = "false";
      },
    })
  );
  const { code } = await plugin.load.handler.call({}, "~icons/acme/logo.svelte");
  assert.match(code, /viewBox="0 0 8 8"/);
  assert.match(code, /aria-hidden="false"/);
});

test("an unknown framework lists the choices", () => {
  assert.throws(
    () => claymoIcons({ framework: /** @type {any} */ ("react") }),
    /Choose: astro, svelte, solid/,
  );
});

test("the Svelte plugin gives Buttons the icon of their text, whatever the project's config", async () => {
  const [astro, svelte] = /** @type {any[]} */ (plugins);
  const source = `<script>import { Button } from "@claymo/svelte";</script><Button>Save</Button>`;
  const { code, map } = await svelte.transform.handler(source, "/src/Page.svelte");
  assert.match(code, /<Button icon="Save">Save<\/Button>/);
  assert.equal(map.version, 3);
  assert.equal(await svelte.transform.handler(source, "/src/page.js"), undefined);
  assert.equal(astro.transform, undefined);
});
