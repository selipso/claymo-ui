import assert from "node:assert/strict";
import { SourceMap } from "node:module";
import { test } from "node:test";
import { compile, preprocess } from "svelte/compiler";
import { claymoIcons } from "./svelte.js";

const imports = `<script>\n  import { Button } from "@claymo/svelte";\n</script>\n\n`;
const run = async (source, filename = "/app/src/Page.svelte") =>
  (await preprocess(source, claymoIcons(), { filename })).code;

test("a Button with plain text gets that text as its icon", async () => {
  assert.equal(
    await run(`${imports}<Button color="error">\n  Delete\n  account\n</Button>`),
    `${imports}<Button icon="Delete account" color="error">\n  Delete\n  account\n</Button>`,
  );
});

test("Buttons are found at any depth, under an alias and in TypeScript files with Sass", async () => {
  const source = `<script module lang="ts">
  import { Button as Action, Card } from "@claymo/svelte";
</script>
<script lang="ts">
  import * as Clay from "@claymo/svelte";
  let open: boolean = $state(false);
</script>
{#if open}<Card>{#snippet actions()}<Action>Save</Action>{/snippet}</Card>{/if}
<Clay.Button>Close</Clay.Button>
<style lang="scss">
  // nested
  .a { .b { color: red } }
</style>`;
  const code = await run(source);
  assert.match(code, /<Action icon="Save">Save<\/Action>/);
  assert.match(code, /<Clay\.Button icon="Close">Close<\/Clay\.Button>/);
  assert.ok(code.endsWith(source.slice(source.indexOf("<style"))));
});

test("special characters survive as an attribute", async () => {
  const code = await run(`${imports}<Button>Save &amp; "quit" &#123;now&#125;</Button>`);
  assert.match(code, /icon="Save &#38; &#34;quit&#34; &#123;now&#125;"/);
  assert.match(compile(code, { generate: "server" }).js.code, /Save & "quit" \{now\}/);
});

test("everything else stays as written", async () => {
  for (const markup of [
    `<Button icon="check">Save</Button>`,
    `<Button icon={false}>Save</Button>`,
    `<Button {icon}>Save</Button>`,
    `<Button {startIcon}>Save</Button>`,
    `<Button {...props}>Save</Button>`,
    `<Button>{label}</Button>`,
    `<Button>Save {count}</Button>`,
    `<Button><b>Save</b></Button>`,
    `<Button>{#snippet startIcon()}+{/snippet}Save</Button>`,
    `<Button></Button>`,
    `<Button />`,
    `<button>Save</button>`,
    `<Chip>Save</Chip>`,
  ])
    assert.equal(await run(imports + markup), imports + markup);
  const own = `<script>\n  import Button from "./Button.svelte"; // not @claymo/svelte\n</script>\n<Button>Save</Button>`;
  assert.equal(await run(own), own);
  const broken = `${imports}<Button>Save`;
  assert.equal(await run(broken), broken);
});

test("source maps point into the original file, alone and after another preprocessor", async () => {
  const source = `${imports}<Button>Save</Button> <p>TARGET</p>`;
  const [line, column] = [4, source.split("\n")[4].indexOf("TARGET")];
  const untouched = { name: "untouched", markup: ({ content }) => ({ code: content }) };
  for (const chain of [claymoIcons(), [untouched, claymoIcons(), claymoIcons()]]) {
    const { code, map } = await preprocess(source, chain, { filename: "/app/src/Page.svelte" });
    const output = code.split("\n")[line];
    assert.equal(output.match(/icon=/g)?.length, 1);
    const entry = new SourceMap(/** @type {any} */ (map)).findEntry(line, output.indexOf("TARGET"));
    assert.equal(entry.originalSource, "Page.svelte");
    assert.deepEqual([entry.originalLine, entry.originalColumn], [line, column]);
  }
});
