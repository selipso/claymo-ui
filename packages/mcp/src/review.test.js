import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import {
  frameworks,
  getComponent,
  getRecipe,
  listComponents,
  listRecipes,
} from "@claymo/core/reference";
import { readDeclarations } from "./markup.js";
import { contentNames, reviewCss, reviewUsage } from "./review.js";

/** Rule and line of each finding: `["invalid-value:3"]`. */
const found = (framework, code) =>
  reviewUsage(framework, code).findings.map(({ rule, line }) => `${rule}:${line}`);

test("reports nothing in any reference example or recipe, and recognizes the component", () => {
  for (const framework of frameworks) {
    for (const name of listComponents(framework)) {
      for (const { title, source } of getComponent(framework, name).examples) {
        const { components, findings } = reviewUsage(framework, source);
        assert.deepEqual(findings, [], `${framework} ${name}: ${title}`);
        assert.ok(components.includes(name), `${framework} ${name}: ${title} was not read`);
      }
    }
    for (const { name } of listRecipes(framework)) {
      const { findings } = reviewUsage(framework, getRecipe(framework, name).source);
      assert.deepEqual(findings, [], `${framework} recipe ${name}`);
    }
  }
});

test("Svelte: finds each seeded problem on its line", () => {
  const code = `<script lang="ts">
  import { Alert, Button, Chip, Chips, IconButton, TextField } from "@claymo/svelte";
  import { Dialog } from "@claymo/react";
</script>
<Button variant="primary">Save</Button>
<Button variant="text" onClick={save}>Save</Button>
<Button variant="text" className="wide">Save</Button>
<Button color="orbit">Save</Button>
<Button color={late ? "red" : "default"}>Save</Button>
<Button variant="outlined" loading="true">Save</Button>
<IconButton><svg></svg></IconButton>
<Chip color="success" />
<Chip label="Filter" role="button" tabindex="0" />
<Chip label="Filter" clickable />
<a href="/paid"><Chip label="Paid" /></a>
<TextField placeholder="Email" />
<input placeholder="Email" />
<select><option>One</option></select>
<button>Send</button>
<Button variant="text"><svg></svg></Button>
<Card>Text</Card>
<div style="width: 480px"></div>
<style>
  a { color: #336699; }
  a:focus { outline: none; }
  p { min-width: 400px; }
</style>`;
  assert.deepEqual(found("svelte", code), [
    "unknown-component:2",
    "wrong-package:3",
    "invalid-value:5",
    "unknown-prop:6",
    "unknown-prop:7",
    "color-role:8",
    "color-role:9",
    "invalid-value:10",
    "missing-name:11",
    "missing-prop:12",
    "chip-as-button:13",
    "chip-as-button:14",
    "chip-as-button:15",
    "missing-label:16",
    "missing-label:17",
    "native-control:18",
    "native-control:19",
    "missing-name:20",
    "missing-import:21",
    "fixed-width:22",
    "hard-coded-color:24",
    "focus-ring:25",
    "fixed-width:26",
  ]);
  const { findings } = reviewUsage("svelte", code);
  assert.ok(findings.every(({ message, fix }) => message.length > 0 && fix.length > 0));
  assert.match(findings[0].fix, /Chip\?/);
  assert.match(findings[2].fix, /Use "contained"/);
  assert.match(findings[3].fix, /onclick/);
  assert.match(findings[5].fix, /data-palette="orbit"/);
  assert.match(findings[6].fix, /color="error"/);
});

test("Astro: slots, callbacks and required ids", () => {
  const code = `---
import { Button, Chip, DatePicker, Dialog } from "@claymo/astro";
import { Slider } from "@claymo/svelte";
const steps = 3;
---

<Button startIcon="x">Save</Button>
<Button variant="text" onClick={() => {}}>Save</Button>
<Dialog title="Rename">Text</Dialog>
{steps < 5 && <Chip label="New" color="green" />}
<Slider client:load max="10" aria-label="Volume" />
<input type="date" />`;
  assert.deepEqual(found("astro", code), [
    "unknown-prop:7",
    "unknown-prop:8",
    "missing-prop:9",
    "color-role:10",
    "invalid-value:11",
    "native-control:12",
  ]);
  const { findings } = reviewUsage("astro", code);
  assert.match(findings[0].fix, /slot="start-icon"/);
  assert.match(findings[4].fix, /max=\{10\}/);
  assert.match(findings[5].fix, /DatePicker/);
});

test("Solid: reads JSX among generics, comparisons, strings and regular expressions", () => {
  const code = `import { Button, IconButton, Modal } from "@claymo/solid";
import { createSignal, Show, Switch, Match } from "solid-js";
const pick = <T,>(items: Array<T>, at: number): T | undefined => (at < items.length ? items[at] : undefined);
const tag = /<Button size="huge">/;
const text = "<Button size='huge'>";
export default function View() {
  const [name] = createSignal<string | null>(null);
  return (
    <main style={{ width: "30rem", "min-width": "20rem", color: "#123" }}>
      <Switch><Match when={name()}>Don't</Match></Switch>
      <Button size="huge">Save</Button>
      <Show when={name()} fallback={<IconButton icon="trash" />}><p>Hi</p></Show>
    </main>
  );
}`;
  assert.deepEqual(found("solid", code), [
    "unknown-component:1",
    "fixed-width:9",
    "hard-coded-color:9",
    "invalid-value:11",
    "missing-name:12",
  ]);
  assert.match(reviewUsage("solid", code).findings[0].fix, /Dialog/);
});

test("reads on after blocks, snippets and nested markup", () => {
  for (const [framework, code] of [
    ["svelte", "{#if a}<b>1</b>{:else if b}<i>2</i>{/if}</p>"],
    [
      "svelte",
      "<Card>{#snippet a()}<Avatar />{/snippet}</Card>{#each a as b, i (b.id)}{i / 2}{/each}",
    ],
    ["svelte", "{#await load() then { rows }}{rows.length > 1}{/await}{@html `<b>${x}</b>`}"],
    ["svelte", '<p title="{a ? "x" : \'y\'}">it\'s</p><!-- <Button> -->{@const n = a < b}'],
    ["astro", "{a.map((b) => (<li>{b / 2}</li>))}<br><img src=x>{/* note */}"],
    [
      "astro",
      "<style>a { content: '</p>' }</style><script>if (a < b) { run('<Button>') }</script>",
    ],
    ["solid", "const a = <For each={b()}>{(c) => <li>{c / 2} it's</li>}</For>;"],
    ["solid", "const a = b < c && d > e ? <></> : <p>{`${<b>1</b>}`}</p>; // it's"],
  ])
    assert.deepEqual(
      found(framework, `${code}\n<Button size="huge">Save</Button>`),
      ["invalid-value:2"],
      code,
    );
});

test("one primary action: counts what is always shown together", () => {
  const view = (body) => found("svelte", body);
  assert.deepEqual(view("<Button>Save</Button>\n<Button>Send</Button>"), ["one-primary-action:2"]);
  for (const body of [
    '<Button>Save</Button><Button variant="text">Cancel</Button><Button color="error">Delete</Button>',
    "{#if done}<Button>Next</Button>{:else}<Button>Save</Button>{/if}",
    '<Button>Open</Button><Dialog title="Edit">{#snippet actions()}<Button>Save</Button>{/snippet}</Dialog>',
    "<Card><Button>Buy</Button></Card><Card><Button>Buy</Button></Card>",
    '<ButtonGroup aria-label="Align"><Button>Left</Button><Button>Right</Button></ButtonGroup>',
  ])
    assert.deepEqual(view(body), [], body);
});

test("stays silent about what the source does not prove", () => {
  for (const [framework, code] of [
    ["svelte", "<Button {...rest}>Save</Button><Chip {...chip} /><IconButton {...rest} />"],
    ["svelte", "<Button size={size} variant={kind} {color}>{label}</Button>"],
    ["svelte", '<Button size="{size}">Save</Button>'],
    [
      "svelte",
      '<label for="mail">Mail</label><TextField id="mail" placeholder="ada@example.com" />',
    ],
    ["svelte", "<style>p { width: 640px; max-width: 100%; --brand: #336699; }</style>"],
    ["svelte", "<style>@media (min-width: 700px) { p { width: 640px } }</style>"],
    ["svelte", "<style>a:focus:not(:focus-visible) { outline: none }</style>"],
    ["svelte", "<style>main:focus { outline: none }</style>"],
    [
      "svelte",
      '<script>import Button from "./Button.svelte";</script><Button kind="huge">Save</Button>',
    ],
    ["astro", '<a href="#faded">Color</a><p>Order #336699</p>'],
    ["solid", 'const a = <Button data-id="1" aria-busy="true" onKeyDown={go}>Save</Button>;'],
  ])
    assert.deepEqual(found(framework, code), [], code);
});

test("unfinished code is reviewed as far as it goes", () => {
  for (const framework of frameworks)
    for (const code of [
      "<",
      "<Button",
      '<Button size="',
      "<Button>{",
      "{{{<<>",
      "---\nimport {",
      "</p>",
      '<Button a)b="1">',
      "`${",
    ])
      assert.doesNotThrow(() => reviewUsage(framework, code), `${framework}: ${code}`);
  assert.deepEqual(found("svelte", '<Card>\n<Button size="huge">Save'), ["invalid-value:2"]);
});

test("content names are read from the reference prose exactly as the bridges declare them", () => {
  const source = {
    astro: { dir: "../../astro/src/", names: /<slot name="([\w-]+)"/g },
    svelte: { dir: "../../svelte/src/lib/", names: /^ {4}(\w+)\??: [^;(]*\bSnippet\b/gm },
  };
  for (const [framework, { dir, names }] of Object.entries(source)) {
    const folder = new URL(dir, import.meta.url);
    for (const file of readdirSync(folder).filter((name) => name.endsWith(`.${framework}`))) {
      const component = file.split(".")[0];
      if (!listComponents(framework).includes(component)) continue;
      const code = readFileSync(new URL(file, folder), "utf8");
      const declared = new Set([...code.matchAll(names)].map(([, name]) => name));
      const read = contentNames(getComponent(framework, component));
      for (const name of declared)
        // A prop that also takes a snippet may be documented as a prop only.
        if (!(name in getComponent(framework, component).props.properties))
          assert.ok(read.has(name), `${framework} ${component}: ${name} is not read`);
      for (const name of read)
        assert.ok(
          declared.has(name) || ["children", "default"].includes(name),
          `${framework} ${component}: ${name} is not content`,
        );
    }
  }
});

test("a word in the documentation is not a prop: Button takes its label as content", () => {
  for (const framework of frameworks) {
    const code = '<Button label="Save">Save</Button>';
    assert.deepEqual(found(framework, code), ["unknown-prop:1"], framework);
    assert.match(reviewUsage(framework, code).findings[0].fix, /between <Button> and <\/Button>/);
  }
});

test("a control without words needs a name that is not empty", () => {
  for (const framework of frameworks) {
    for (const code of [
      '<Button icon="delete" />',
      '<Button icon="delete"></Button>',
      '<Button icon="delete" aria-label="" />',
      '<IconButton aria-label=" " icon="delete" />',
    ])
      assert.deepEqual(found(framework, code), ["missing-name:1"], `${framework}: ${code}`);
    assert.deepEqual(found(framework, '<TextField label="" />'), ["missing-label:1"]);
    assert.deepEqual(found(framework, '<Button icon="delete" aria-label="Delete" />'), []);
  }
  assert.deepEqual(found("solid", "const a = <Button icon='x' children={label()} />;"), []);
  assert.deepEqual(found("astro", '<Button icon="x" set:text={label} />'), []);
});

test("aria-labelledby does not replace the aria-label a component requires", () => {
  for (const framework of frameworks)
    assert.deepEqual(found(framework, '<IconButton aria-labelledby="title" icon="delete" />'), [
      "missing-prop:1",
    ]);
});

test("reads namespace imports", () => {
  const files = {
    astro: (tag) => `---\nimport * as Clay from "@claymo/astro";\n---\n${tag}`,
    svelte: (tag) => `<script>\nimport * as Clay from "@claymo/svelte";\n</script>\n${tag}`,
    solid: (tag) => `import * as Clay from "@claymo/solid";\n\n\nconst a = ${tag};`,
  };
  for (const [framework, file] of Object.entries(files)) {
    const red = file('<Clay.Button color="red">Save</Clay.Button>');
    assert.deepEqual(found(framework, red), ["color-role:4"]);
    assert.deepEqual(reviewUsage(framework, red).components, ["Button"]);
    assert.deepEqual(found(framework, file("<Clay.Modal />")), ["unknown-component:4"]);
    assert.deepEqual(found(framework, file("<Clay.Button>Save</Clay.Button>")), []);
  }
  assert.deepEqual(
    found("svelte", '<script>import * as Clay from "@claymo/solid";</script><Clay.Card />'),
    ["wrong-package:1"],
  );
});

test("helpers of @claymo/iconify are not components", () => {
  assert.deepEqual(
    found("svelte", '<script>import { defineIconWords } from "@claymo/iconify";</script>'),
    [],
  );
});

test("Svelte: bind: works for this and bindings documented in the reference", () => {
  for (const code of [
    "<Checkbox checked={ok} bind:checked={ok} />",
    '<Dialog title="Edit" bind:open>Text</Dialog>',
  ])
    assert.deepEqual(found("svelte", code), ["not-bindable:1"], code);
  assert.match(
    reviewUsage("svelte", "<Dialog bind:open>Text</Dialog>").findings[0].fix,
    /\{open\}.*onClose/,
  );
  // TextField documents bind:value and bind:control in v0.5.0.
  assert.deepEqual(found("svelte", '<TextField label="Email" bind:value={email} />'), []);
  assert.deepEqual(
    found(
      "svelte",
      '<TextField label="Body" multiline bind:control={textarea} bind:value={body} />',
    ),
    [],
  );
  assert.deepEqual(found("svelte", '<TextField label="Email" bind:this={field} />'), []);
  assert.deepEqual(found("svelte", "<label>Name <input bind:value={name} /></label>"), []);
});

test("detects internal .clay-*__* overrides, standalone CSS issues, and claymo-ignore exceptions", () => {
  assert.deepEqual(found("svelte", "<style>.clay-button__label { white-space: normal; }</style>"), [
    "internal-css-override:1",
  ]);
  const cssResult = reviewCss(
    [
      ".card { color: #ff0000; width: 480px; }",
      ".clay-text-field__input { padding: 4px; }",
      ".sr-only { position: absolute; }",
      "button:focus { outline: none; }",
    ].join("\n"),
  );
  assert.deepEqual(
    cssResult.findings.map(({ rule, line }) => `${rule}:${line}`),
    [
      "hard-coded-color:1",
      "fixed-width:1",
      "internal-css-override:2",
      "duplicate-sr-only:3",
      "focus-ring:4",
    ],
  );
  // Documented claymo-ignore suppresses the named rule on the same or next line only.
  const suppressedMarkup = [
    "<!-- claymo-ignore: native-control — custom rich editor needs raw textarea -->",
    '<textarea aria-label="Editor"></textarea>',
    "<button>Still flagged</button>",
  ].join("\n");
  assert.deepEqual(found("astro", suppressedMarkup), ["native-control:3"]);
  const suppressedCss = [
    "/* claymo-ignore: internal-css-override — temporary shim until v0.6 */",
    ".clay-button__label { gap: 4px; }",
  ].join("\n");
  assert.deepEqual(reviewCss(suppressedCss).findings, []);
});

test("only the element that takes focus decides whether its outline may go", () => {
  const css = (rule) => found("svelte", `<style>${rule}</style>`);
  for (const rule of [
    "main button:focus-visible { outline: none }",
    "h1 > a:focus { outline: 0 }",
    '[tabindex="-1"] a:focus { outline: none }',
    "main:focus, button:focus { outline: none }",
    "main { a:focus { outline: none } }",
    "main-menu:focus { outline: none }",
  ])
    assert.deepEqual(css(rule), ["focus-ring:1"], rule);
  for (const rule of [
    "main:focus { outline: none }",
    ".page main:focus, h2:focus { outline: none }",
    '.panel[tabindex="-1"]:focus { outline: none }',
    ":global(main):focus { outline: none }",
    "main { &:focus { outline: none } }",
    "@media print { main:focus { outline: none } }",
    ".card a:focus:not(:focus-visible) { outline: none }",
  ])
    assert.deepEqual(css(rule), [], rule);
});

test("deeply nested styles take memory and time in proportion to their size", () => {
  const depth = 25_000;
  const css = "a{b:c;".repeat(depth) + "}".repeat(depth);
  const start = performance.now();
  const declarations = readDeclarations(css);
  assert.equal(declarations.length, depth);
  // Every declaration reaches its rules through shared objects instead of a copied list.
  assert.ok(!Object.values(declarations.at(-1)).some(Array.isArray));
  assert.deepEqual(found("svelte", `<style>${css}</style>`), []);
  assert.ok(performance.now() - start < 2000);
});
