import assert from "node:assert/strict";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import {
  frameworks,
  getComponent,
  listComponents,
  listRecipes,
  searchComponents,
  searchRecipes,
} from "@claymo/core/reference";
import { createServer } from "./server.js";

/** @param {Parameters<typeof createServer>[0]} [options] */
async function connect(options) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  await Promise.all([createServer(options).connect(serverSide), client.connect(clientSide)]);
  return client;
}

/** A tool error the model can read and correct from, whether the SDK returns or throws it. */
async function errorText(client, name, args) {
  try {
    const result = await client.callTool({ name, arguments: args });
    assert.equal(result.isError, true);
    return result.content[0].text;
  } catch (error) {
    return error.message;
  }
}

const json = (result) => JSON.parse(result.content[0].text);

test("exposes read-only tools, and instructions that lead from finding to reviewing", async () => {
  const client = await connect();
  const { tools } = await client.listTools();
  assert.deepEqual(
    tools.map((tool) => tool.name),
    [
      "find_components",
      "list_recipes",
      "get_recipe",
      "list_components",
      "get_components",
      "get_design_principles",
      "find_icon",
      "review_usage",
      "review_files",
      "list_themes",
      "get_setup",
    ],
  );
  assert.ok(tools.every((tool) => tool.annotations?.readOnlyHint));
  const instructions = client.getInstructions() ?? "";
  assert.match(
    instructions,
    /find_components[\s\S]*list_recipes[\s\S]*get_components[\s\S]*review_usage/,
  );
  assert.match(instructions, /list_themes[\s\S]*get_setup/);
  assert.match(instructions, /framework \(astro, svelte, solid\)/);
  for (const [name] of instructions.matchAll(/\b(?:find|list|get|review)_\w+/g))
    assert.ok(
      tools.some((tool) => tool.name === name),
      `${name} is not a tool`,
    );
});

test("Astro setup injects CSS through its config and sets palette and mode on <html>", async () => {
  const client = await connect();
  const setup = json(
    await client.callTool({
      name: "get_setup",
      arguments: { framework: "astro", palette: "orbit", mode: "dark" },
    }),
  );
  const config = setup.files.find(({ path }) => path === "astro.config.mjs");
  const layout = setup.files.find(({ path }) => path === "src/layouts/Layout.astro");
  assert.ok(config && layout);
  assert.match(setup.install, /^npm install .*@claymo\/core @claymo\/astro\b/);
  assert.doesNotMatch(setup.install, /svelte/);
  assert.match(config.content, /from "@claymo\/astro\/integration"/);
  assert.match(config.content, /integrations: \[claymo\(/);
  assert.match(layout.content, /<html lang="en" data-theme="dark" data-palette="orbit">/);
  assert.doesNotMatch(layout.content, /@claymo\/core\/(?:claymo|page)\.css/);
});

test("detected Svelte islands default on for Astro setup and can be switched off", async () => {
  const client = await connect({ framework: "astro", svelteIslands: true });
  assert.match(client.getInstructions() ?? "", /Astro setup enables Svelte islands by default/);
  const setup = json(await client.callTool({ name: "get_setup", arguments: {} }));
  for (const name of ["core", "astro", "svelte"])
    assert.ok(setup.install.includes(`@claymo/${name}`), `${name} is not installed`);
  assert.match(setup.install, /@astrojs\/svelte@9 svelte@5/);
  const config = setup.files.find(({ path }) => path === "astro.config.mjs");
  assert.ok(config);
  assert.match(config.content, /integrations: \[claymo\(\{[^}]*svelte: true/);
  assert.ok(setup.notes.some((note) => note.includes("client:load")));
  const disabled = json(
    await client.callTool({ name: "get_setup", arguments: { svelteIslands: false } }),
  );
  const disabledConfig = disabled.files.find(({ path }) => path === "astro.config.mjs");
  assert.ok(disabledConfig);
  assert.doesNotMatch(disabledConfig.content, /svelte/);
});

test("SvelteKit setup ignores svelteIslands", async () => {
  const client = await connect({ framework: "svelte" });
  const setup = json(await client.callTool({ name: "get_setup", arguments: {} }));
  const withIslands = json(
    await client.callTool({ name: "get_setup", arguments: { svelteIslands: true } }),
  );
  assert.deepEqual(withIslands, setup);
  assert.ok(setup.files.some((file) => file.content.includes('<html lang="en">')));
});

test("Solid setup ignores Astro-only island settings", async () => {
  const client = await connect({ framework: "solid" });
  const args = { palette: "reef", mode: "light" };
  const setup = json(await client.callTool({ name: "get_setup", arguments: args }));
  const withIslands = json(
    await client.callTool({ name: "get_setup", arguments: { ...args, svelteIslands: true } }),
  );
  assert.deepEqual(withIslands, setup);
  assert.equal(setup.framework, "solid");
});

test("lists the same importable catalog for all bridges, each with a category and one line of purpose", async () => {
  const client = await connect();
  const list = async (framework) =>
    json(await client.callTool({ name: "list_components", arguments: { framework } }));
  const astro = await list("astro");
  assert.deepEqual(astro, await list("svelte"));
  const solid = await list("solid");
  assert.deepEqual(
    solid.map((component) => component.name),
    astro.map((component) => component.name),
  );
  for (const { name, category, purpose } of [...astro, ...solid]) {
    assert.ok(category, `${name} has no category`);
    assert.match(purpose, /^[^\n]+[.!?]$/, `${name} needs a purpose of one sentence`);
  }
});

test("list_themes describes motion presets, and animated components take a motion prop", async () => {
  const client = await connect({ framework: "astro" });
  const { motion } = json(await client.callTool({ name: "list_themes", arguments: {} }));
  assert.equal(motion.attribute, "data-motion");
  assert.equal(motion.default, "subtle");
  assert.ok(motion.presets["lift-push"].description.length > 0);
  assert.ok(motion.tokens["--clay-motion-duration"]);
  const [button, card] = json(
    await client.callTool({ name: "get_components", arguments: { names: ["Button", "Card"] } }),
  );
  assert.deepEqual(button.props.properties.motion.enum, Object.keys(motion.presets));
  assert.equal(card.props.properties.motion, undefined);
});

test("one get_components call returns every requested component, in order", async () => {
  const client = await connect();
  const components = json(
    await client.callTool({
      name: "get_components",
      arguments: { framework: "svelte", names: ["Dialog", "Button"] },
    }),
  );
  assert.deepEqual(
    components.map((c) => c.name),
    ["Dialog", "Button"],
  );
  for (const { examples } of components) {
    assert.ok(examples.length > 0);
    for (const { title, source } of examples) {
      assert.ok(title.length > 0);
      assert.match(source, /from "@claymo\/svelte"/);
    }
  }
});

test("get_components adapts its detail to the number of names, and essentials stay small", async () => {
  const client = await connect({ framework: "svelte" });
  const get = async (args) => {
    const result = await client.callTool({ name: "get_components", arguments: args });
    return { size: result.content[0].text.length, components: json(result) };
  };
  const names = ["TextField", "Button", "Dialog", "Chip", "Card", "Snackbar"];
  const { size, components } = await get({ names });
  assert.ok(size < 12_000, `${size} characters for six components`);
  const [field, button] = components;
  assert.ok(field.props.includes("label?: string"));
  assert.ok(button.props.includes("size?: 'small' | 'medium' | 'large' = 'medium'"));
  assert.equal(button.examples.length, 1);
  assert.ok(components.every(({ guidance }) => guidance.pitfalls.length > 0));

  const [full] = (await get({ names: ["TextField"] })).components;
  assert.equal(full.props.type, "object");
  assert.ok(full.events.length > 0 && full.guidance.useWhen.length > 0);
  const [short] = (await get({ names: ["TextField"], detail: "essentials" })).components;
  assert.deepEqual(short, field);
  const long = await get({ names: names.slice(0, 3), detail: "full" });
  assert.ok(long.components.every(({ props }) => props.type === "object"));
});

test("Solid Alert does not inherit Astro's dismissal API", async () => {
  const client = await connect();
  const getAlert = async (framework) => {
    const [alert] = json(
      await client.callTool({
        name: "get_components",
        arguments: { framework, names: ["Alert"] },
      }),
    );
    return alert;
  };
  const astro = await getAlert("astro");
  const solid = await getAlert("solid");
  assert.ok("dismissible" in astro.props.properties);
  assert.ok(!("dismissible" in solid.props.properties));
  assert.ok(solid.events.some((event) => event.includes("onClose")));
});

test("a detected project framework becomes the default for every tool", async () => {
  const client = await connect({ framework: "solid" });
  assert.match(client.getInstructions() ?? "", /uses solid/);
  assert.equal(
    json(await client.callTool({ name: "get_setup", arguments: {} })).framework,
    "solid",
  );
  const [button] = json(
    await client.callTool({ name: "get_components", arguments: { names: ["Button"] } }),
  );
  assert.equal(button.framework, "solid");
  // Explicit framework and Svelte islands still win when the project has different defaults.
  const astro = json(
    await client.callTool({
      name: "get_setup",
      arguments: { framework: "astro", svelteIslands: true },
    }),
  );
  assert.equal(astro.framework, "astro");
  assert.match(astro.install, /@claymo\/svelte @astrojs\/svelte@9 svelte@5/);
});

test("guidance covers every component and names only real ones", () => {
  const names = new Set(listComponents("astro"));
  for (const framework of frameworks) {
    for (const name of listComponents(framework)) {
      const { guidance } = getComponent(framework, name);
      assert.ok(guidance, `${name} has no guidance`);
      for (const key of ["useWhen", "pitfalls", "related", "keywords"])
        assert.ok(guidance[key].length > 0, `${name}.${key} is empty`);
      for (const other of [...guidance.related, ...guidance.avoidWhen.map(({ use }) => use)]) {
        assert.ok(names.has(other), `${name} refers to ${other}, which does not exist`);
        assert.notEqual(other, name, `${name} refers to itself`);
      }
    }
  }
});

test("find_components puts the obvious component first and explains the match", async (t) => {
  const client = await connect({ framework: "svelte" });
  const find = async (query) =>
    json(await client.callTool({ name: "find_components", arguments: { query } }));
  for (const [query, expected] of [
    ["dropdown to pick a template", "TextField"],
    ["choose a country from a long list", "Autocomplete"],
    ["tag input", "Autocomplete"],
    ["status label", "Chip"],
    ["unread count", "Badge"],
    ["more actions button", "Menu"],
    ["kebab", "Menu"],
    ["overflow menu", "Menu"],
    ["confirm before deleting", "Dialog"],
    ["toast", "Snackbar"],
    ["loading placeholder", "Skeleton"],
    ["on/off setting", "Switch"],
    ["date of birth", "DatePicker"],
    ["month view of events", "EventCalendar"],
    ["find a time that works for everyone", "SlotPicker"],
    ["sortable list of users", "DataTable"],
    ["side navigation", "Drawer"],
    ["page header", "AppBar"],
    ["volume", "Slider"],
    ["error message banner", "Alert"],
    ["collapse section", "Accordion"],
    ["user photo", "Avatar"],
    ["spinner", "CircularProgress"],
    ["upload progress", "LinearProgress"],
    ["pick a meeting time", "SlotPicker"],
    ["email address field", "TextField"],
    ["multiline comment box", "TextField"],
    ["select one of three plans", "RadioGroup"],
    ["accept the terms", "Checkbox"],
    ["submit button", "Button"],
    ["icon only close button", "IconButton"],
    ["switch between profile and billing sections", "Tabs"],
    ["hint on hover", "Tooltip"],
    ["pricing cards", "Card"],
    ["plain surface behind content", "Paper"],
    ["frequently asked questions", "Accordion"],
    ["choose check-in and check-out dates", "DatePicker"],
    ["always visible month to choose a day", "Calendar"],
    ["undo after archiving", "Snackbar"],
    ["bold italic underline button row", "ButtonGroup"],
    ["page title", "Typography"],
    ["line between sections", "Divider"],
    ["hamburger menu on phones", "Drawer"],
    ["assign people to a task", "Autocomplete"],
    ["filter by category with removable pills", "Chip"],
    ["inbox with messages to scan", "List"],
    ["compare plans in a static table", "Table"],
    ["modal with a form", "Dialog"],
    ["dark mode toggle", "Switch"],
    ["sidebar links with the current page highlighted", "ListItemButton"],
    ["appointment booking", "SlotPicker"],
    ["search box", "TextField"],
    ["password", "TextField"],
    ["select box for a category", "TextField"],
    ["language selector", "TextField"],
    ["choose several people from a long list", "Autocomplete"],
    ["invoice is overdue tag", "Chip"],
    ["number of notifications on the bell", "Badge"],
    ["three dots menu in a card", "Menu"],
    ["are you sure you want to leave", "Dialog"],
    ["your changes were saved", "Snackbar"],
    ["shimmer while the profile loads", "Skeleton"],
    ["enable two-factor authentication", "Switch"],
    ["birthday", "DatePicker"],
    ["team calendar with meetings", "EventCalendar"],
    ["schedule a call across time zones", "SlotPicker"],
    ["orders with pagination", "DataTable"],
    ["mobile menu that slides in", "Drawer"],
    ["top navigation bar", "AppBar"],
    ["brightness", "Slider"],
    ["payment failed warning", "Alert"],
    ["show more details", "Accordion"],
    ["initials of a person", "Avatar"],
    ["waiting for a response", "CircularProgress"],
    ["storage quota used", "LinearProgress"],
    ["yes or no question in a form", "Checkbox"],
    ["shipping speed options all visible", "RadioGroup"],
    ["download a report", "Button"],
    ["explain what an icon does", "Tooltip"],
    ["notification settings", "Switch"],
    ["product tile with buy button", "Card"],
    ["edit a customer in a popup", "Dialog"],
    ["phone number", "TextField"],
    ["contact list", "List"],
    ["segmented control", "ButtonGroup"],
    ["label with the status of an invoice", "Chip"],
    ["dropdown of actions on a table row", "Menu"],
    ["due date field", "DatePicker"],
    ["show my events this month", "EventCalendar"],
    ["message that something was saved, with undo", "Snackbar"],
    ["choose several tags", "Autocomplete"],
    ["turn a setting on or off", "Switch"],
    ["turn on notifications", "Switch"],
    ["sort and filter records", "DataTable"],
    ["spiner", "CircularProgress"],
    ["gender field with a few fixed options", "TextField"],
    ["new messages counter", "Badge"],
    ["order is shipped label", "Chip"],
    ["delete account warning popup", "Dialog"],
    ["copy link confirmation", "Snackbar"],
    ["trial expires soon notice", "Alert"],
    ["vacation date range", "DatePicker"],
    ["doctor appointment slots", "SlotPicker"],
    ["file upload percentage", "LinearProgress"],
    ["list of transactions with search", "DataTable"],
    ["settings navigation on the left", "Drawer"],
    ["logo and sign in link at the top", "AppBar"],
    ["zoom level", "Slider"],
    ["newsletter opt in", "Checkbox"],
    ["terms and conditions text that expands", "Accordion"],
    ["monthly or yearly billing", "RadioGroup"],
    ["overview and history views of a customer", "Tabs"],
    ["address form", "TextField"],
    ["edit icon in a row", "IconButton"],
  ]) {
    await t.test(query, async () => {
      const { components } = await find(query);
      const [first] = components;
      assert.equal(first?.name, expected, components.map(({ name }) => name).join(", "));
      assert.ok(first.why && first.category && first.matched.length > 0);
      const matched = components.map((component) => component.matched.length > 0);
      assert.ok(matched.lastIndexOf(true) < (matched.indexOf(false) + 1 || Infinity));
    });
  }
  // A synonym names the keyword that has it.
  assert.deepEqual((await find("toast")).components[0].matched, ["toast"]);
  assert.ok((await find("kebab")).components[0].matched.includes("kebab"));
  const { components, hint } = await find("xylophone");
  assert.deepEqual(components, []);
  assert.match(hint, /list_components/);
});

test("a component's own name finds it first", () => {
  for (const framework of frameworks)
    for (const name of listComponents(framework)) {
      for (const query of [name, name.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()]) {
        const [first] = searchComponents(framework, query);
        assert.equal(first?.name, name, `${framework}: ${query}`);
        assert.ok(first.matched.includes(name), `${query} does not name ${name} as the match`);
      }
      if (/[a-z][A-Z]/.test(name))
        assert.equal(searchComponents(framework, `${name} with a label`)[0].name, name);
    }
});

test("recipe search finds the view that is asked for", () => {
  for (const [query, expected] of [
    ["login page", "sign-in"],
    ["user preferences", "settings"],
    ["analytics overview with revenue", "dashboard"],
    ["manage team members", "team-directory"],
    ["shopping cart and payment", "checkout"],
    ["split a bill with friends", "expense-split"],
    ["pomodoro timer", "focus-timer"],
    ["track daily habits", "habit-tracker"],
    ["find a meeting time", "book-a-meeting"],
    ["calendar of events", "event-planner"],
  ])
    for (const framework of frameworks)
      assert.equal(searchRecipes(framework, query)[0]?.name, expected, `${framework}: ${query}`);
});

test("recipes are listed with their components and returned as complete files", async () => {
  const client = await connect({ framework: "solid" });
  const recipes = json(await client.callTool({ name: "list_recipes", arguments: {} }));
  assert.deepEqual(
    recipes.map(({ name }) => name),
    listRecipes("solid").map(({ name }) => name),
  );
  for (const framework of frameworks) {
    const names = new Set(listComponents(framework));
    for (const { name, components } of listRecipes(framework)) {
      const recipe = json(
        await client.callTool({ name: "get_recipe", arguments: { framework, name } }),
      );
      assert.match(recipe.source, new RegExp(`@claymo/${framework}`), `${framework} ${name}`);
      assert.ok(
        components.every((component) => names.has(component)),
        `${name} lists a component that does not exist`,
      );
      const [best] = searchRecipes(framework, recipe.title);
      assert.equal(best.name, name, `"${recipe.title}" should find ${name}`);
    }
  }
  assert.match(
    await errorText(client, "get_recipe", { name: "spaceship" }),
    /No recipe "spaceship" for solid/,
  );
});

test("find_icon returns icons and says whether the word is paired already", async () => {
  const client = await connect();
  const find = async (query) =>
    json(await client.callTool({ name: "find_icon", arguments: { query } }));
  const known = await find("delete");
  assert.ok(known.icons.length > 0);
  assert.match(known.automatic, /icon="delete" shows an icon/);
  const phrase = await find("delete invoice");
  assert.ok(phrase.icons.some(({ name }) => name === "delete"));
  const unknown = await find("zzzz");
  assert.deepEqual(unknown.icons, []);
  assert.match(unknown.automatic, /No icon is paired/);
  assert.match(await errorText(client, "find_icon", { query: " " }), /query/);
});

test("review_usage reports problems with their line, and what to do when there are none", async () => {
  const client = await connect({ framework: "svelte" });
  const review = async (code) =>
    json(await client.callTool({ name: "review_usage", arguments: { code } }));
  const bad = await review('<script>\n</script>\n\n<Button color="reef">Save</Button>');
  assert.equal(bad.findings.length, 1);
  assert.equal(bad.findings[0].line, 4);
  assert.equal(bad.findings[0].rule, "color-role");
  assert.match(bad.next, /review_usage again/);
  const good = await review("<Button>Save</Button>");
  assert.deepEqual(good.components, ["Button"]);
  assert.deepEqual(good.findings, []);
  assert.match(await errorText(client, "review_usage", { code: "" }), /code/);
});

test("design principles are a tool and a resource; components are resources in Markdown", async () => {
  const client = await connect({ framework: "astro" });
  const rules = json(await client.callTool({ name: "get_design_principles", arguments: {} }));
  assert.ok(rules.length >= 10 && rules.every(({ title, rule }) => title && rule));
  const principles = await client.readResource({ uri: "claymo://principles" });
  assert.ok(rules.every(({ title }) => principles.contents[0].text.includes(`## ${title}`)));

  const { resources } = await client.listResources();
  assert.ok(resources.some(({ uri }) => uri === "claymo://component/astro/Chip"));
  assert.ok(!resources.some(({ uri }) => uri.startsWith("claymo://component/solid/")));
  const chip = await client.readResource({ uri: "claymo://component/solid/Chip" });
  assert.match(
    chip.contents[0].text,
    /^# Chip\n[\s\S]*```tsx\nimport \{ Chip \} from "@claymo\/solid"/,
  );
  await assert.rejects(
    client.readResource({ uri: "claymo://component/solid/Carousel" }),
    /No Carousel in @claymo\/solid/,
  );
});

test("prompts carry the brief and the detected framework into the workflow", async () => {
  const client = await connect({ framework: "solid" });
  const text = async (name, args) => {
    const { messages } = await client.getPrompt({ name, arguments: args });
    return messages[0].content.text;
  };
  const build = await text("build_ui", { brief: "A page to book a room" });
  assert.match(build, /for solid:\n\nA page to book a room/);
  assert.match(build, /find_components[\s\S]*review_usage/);
  assert.match(
    await text("review_ui", { code: "<Button>Go</Button>", framework: "svelte" }),
    /this svelte code[\s\S]*<Button>Go<\/Button>/,
  );
  await assert.rejects(client.getPrompt({ name: "build_ui", arguments: {} }), /brief/);
});

test("invalid input returns the valid choices", async () => {
  const client = await connect();
  assert.match(
    await errorText(client, "get_setup", { framework: "astro", palette: "neon" }),
    /reef/,
  );
  assert.match(await errorText(client, "list_components", {}), /astro[\s\S]*svelte[\s\S]*solid/);
  assert.match(
    await errorText(client, "get_components", { framework: "astro", names: ["Carousel"] }),
    /Button/,
  );
  assert.throws(() => createServer({ framework: "react" }), /Choose: astro, svelte, solid/);
});

test("the reference describes icon pairing and measured progress as they work", () => {
  const icon = (framework, name) => getComponent(framework, name).props.properties.icon.description;
  assert.match(icon("svelte", "Button"), /@claymo\/iconify\/svelte/);
  assert.doesNotMatch(icon("solid", "Button"), /preprocessor/);
  for (const framework of frameworks) {
    assert.match(icon(framework, "TextField"), /\btype\b/);
    assert.doesNotMatch(icon(framework, "TextField"), /matches the label/);
  }
  const { pitfalls } = getComponent("astro", "LinearProgress").guidance;
  assert.ok(pitfalls.some((text) => text.includes("determinate") && text.includes("buffer")));
});

test("review_files audits markup and CSS files in batch and surfaces version drift", async () => {
  const client = await connect({
    framework: "astro",
    installedVersions: { "@claymo/astro": "0.3.0" },
  });
  assert.match(
    client.getInstructions() ?? "",
    /Version notice:[\s\S]*@claymo\/astro is on 0\.3\.0/,
  );
  const report = json(
    await client.callTool({
      name: "review_files",
      arguments: {
        files: [
          { path: "src/Clean.astro", code: '<Button variant="outlined">Save</Button>' },
          { path: "src/Dirty.svelte", code: "<button>Click</button>" },
          { path: "src/site.css", code: ".clay-button__label { color: #123456; }" },
        ],
      },
    }),
  );
  assert.equal(report.summary.filesReviewed, 3);
  assert.equal(report.summary.cleanFiles, 1);
  assert.equal(report.summary.filesWithIssues, 2);
  assert.equal(report.summary.warnings, 3);
  assert.equal(report.files.length, 2);
  assert.ok(report.versionWarnings.length === 1);
});
