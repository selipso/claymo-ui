# MCP

`@claymo/mcp` gives coding agents what they otherwise guess: which component fits a need, its exact props and examples for your framework, the design rules, and a review of the code they wrote. It is a read-only stdio server. It needs Node 22.12+, no account and no network access once installed, and it never writes files.

## Configure a client

Run the server in the project directory, so it can detect your framework.

**Claude Code**

```sh
claude mcp add claymo -- npx -y @claymo/mcp
```

Add `--scope project` before `--` to share it with your team through `.mcp.json`.

**Codex**

```sh
codex mcp add claymo -- npx -y @claymo/mcp
```

Or in `~/.codex/config.toml`:

```toml
[mcp_servers.claymo]
command = "npx"
args = ["-y", "@claymo/mcp"]
```

**Cursor** (`.cursor/mcp.json`), Claude Desktop and other clients that use `mcpServers`:

```json
{ "mcpServers": { "claymo": { "command": "npx", "args": ["-y", "@claymo/mcp"] } } }
```

**VS Code** (`.vscode/mcp.json`):

```json
{
  "servers": { "claymo": { "type": "stdio", "command": "npx", "args": ["-y", "@claymo/mcp"] } }
}
```

**opencode** (`opencode.json`):

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "claymo": { "type": "local", "command": ["npx", "-y", "@claymo/mcp"], "enabled": true }
  }
}
```

### Framework detection

An explicit `framework` argument wins. Otherwise the server uses `--framework astro|svelte|solid`, then the working directory's `package.json`: a single installed Claymo bridge, then SvelteKit, SolidStart, Astro, Svelte, or Solid. Append the flag to your client's command if detection is ambiguous, for example `npx -y @claymo/mcp --framework svelte`.

In an Astro project with Svelte islands, use `framework: "astro"` for setup and pages and `framework: "svelte"` for the island components.

## Tools

The server tells the agent to find components, build with them and review the result, in the order below. The last two tools are for a project that does not have Claymo yet. Every tool that depends on the framework also takes `framework`, which defaults to the detected one.

| Tool                    | Input                               | Returns                                                                                      |
| ----------------------- | ----------------------------------- | -------------------------------------------------------------------------------------------- |
| `find_components`       | `query`                             | Components for a described need, best first, with the reason, and recipes that fit           |
| `list_recipes`          | None                                | Complete views with their purpose and components                                             |
| `get_recipe`            | `name`                              | One view as a complete file                                                                  |
| `list_components`       | None                                | Every component with its category and purpose                                                |
| `get_components`        | `names[]`, `detail?`                | When to use it, what to use instead, common mistakes, props and examples                     |
| `get_design_principles` | None                                | Rules for actions, spacing, forms, states, phones, color, motion, languages and dates        |
| `find_icon`             | `query`, `limit?`                   | Icons for a word, and whether Claymo already pairs one with it                               |
| `review_usage`          | `code`                              | Problems in one file, each with its line and the fix                                         |
| `list_themes`           | None                                | Palettes with their light and dark colors, modes, motion presets and tokens you can override |
| `get_setup`             | `palette`, `mode`, `svelteIslands?` | Install command and setup files for Astro, SvelteKit or Solid 2 with Vite                    |

Invalid input returns an error that lists the valid choices.

### Detail of `get_components`

`essentials` returns the guidance, every prop with its type on one line, and the first example: about 2,000 characters per component. `full` adds prop descriptions, content (slots, snippets or JSX props), events and all examples. Without `detail`, one or two names return `full` and more return `essentials`, so an agent can read six components at once without filling its context.

### What `review_usage` checks

The review reads the source of one `.astro`, `.svelte` or `.tsx` file, or a snippet of it. It does not run the code or change it.

| Severity  | Checks                                                                                                                                                                                                                                                                                                                                            |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `error`   | Unknown component or prop, missing import, import from another framework's package, value a prop does not accept, palette name or CSS color in `color`, missing required prop, Svelte `bind:` on a prop that cannot be bound, icon-only button without a name, placeholder as the only label, flat `Chip` used as a button, removed focus outline |
| `warning` | Native `<button>`, `<select>`, `<textarea>`, `<input type="date">` and similar where Claymo has a component, more than one contained primary `Button` shown together, hard-coded hex colors, fixed widths over 320px                                                                                                                              |

A value the source does not show, such as a variable or a spread, is never reported. A clean review does not replace a look in the browser at 320px, with the keyboard, in light and dark mode.

### Setup

For a new project, write the files from `get_setup` before running its install command. In an existing project, merge them; do not replace `package.json` or the Astro config. `svelteIslands` only affects Astro. It defaults to true when the project depends on `svelte` or `@claymo/svelte`, and adds the Svelte packages and `claymo({ svelte: true })`. See [Getting started](./getting-started.md) for an island.

## Resources and prompts

| Name                                    | Kind     | Content                                                    |
| --------------------------------------- | -------- | ---------------------------------------------------------- |
| `claymo://principles`                   | Resource | The design principles as Markdown                          |
| `claymo://component/{framework}/{name}` | Resource | The full reference of one component as Markdown            |
| `build_ui`                              | Prompt   | Builds a view from a `brief` and reviews it                |
| `review_ui`                             | Prompt   | Reviews `code` against the reference and design principles |

In Claude Code, type `/mcp__claymo__build_ui` to run the prompt.

## Worked example

The request: "Show our invoices with their status. People need to sort them, and delete one." The project uses Svelte.

1. The agent describes each need. `find_components({ query: "status of an invoice" })` puts `Chip` first:

   ```json
   {
     "name": "Chip",
     "category": "Data display",
     "why": "A short status or category: Paid, Draft, Beta. Without a click or delete handler it is a flat label.",
     "matched": ["status"]
   }
   ```

   "Sort and filter records" leads to `DataTable`, "actions on a table row" to `Menu`, and "confirm a deletion" to `Dialog`.

2. `get_components({ names: ["DataTable", "Chip", "Menu", "Dialog", "Button"] })` returns the essentials of all five. The guidance says to set `loading`, to fill the empty state, and to put a destructive row last and confirm it.

3. The agent writes a first version:

   ```svelte
   <script lang="ts">
     import { Button, Chip, DataTable } from "@claymo/svelte";
     let { invoices } = $props();
   </script>

   {#snippet status({ row })}
     <Chip label={row.status} color="green" />
   {/snippet}

   <Button>New invoice</Button>
   <Button color="error" onClick={remove}>Delete</Button>
   <DataTable rows={invoices} columns={["number", { field: "status", renderCell: status }]} />
   ```

4. `review_usage` finds what is wrong with it:

   | Line | Problem                                       | Fix                                       |
   | ---- | --------------------------------------------- | ----------------------------------------- |
   | 7    | color takes a role, not the CSS color "green" | `color="success"`                         |
   | 11   | Button has no prop onClick                    | `onclick`                                 |
   | 12   | DataTable needs label                         | The accessible name of the table's region |

5. The agent fixes the three lines, runs the review again and gets no findings.

## Without MCP

The site serves the same data as text: [`/llms.txt`](https://claymo.neocyb.org/llms.txt) is an index, [`/llms-full.txt`](https://claymo.neocyb.org/llms-full.txt) is everything in one file, and every component page has a Markdown version, such as `/components/button.md`.

In Node 22.12+, import the reference itself:

```js
import {
  designPrinciples,
  getComponent,
  getRecipe,
  getSetup,
  listComponents,
  listRecipes,
  listThemes,
  searchComponents,
} from "@claymo/core/reference";

const names = listComponents("astro");
const button = getComponent("astro", "Button"); // props, content, events, guidance, examples
const matches = searchComponents("astro", "pick a meeting time");
const recipes = listRecipes("astro");
const setup = getSetup("astro", "reef", "system", true); // Enable Svelte islands
```

`props` describes component configuration and callback props. Use `content` and `events` for framework-specific slots, snippets, JSX and events. The repository checks the reference against the component types with `npm run check:contracts`, and compiles the examples in fresh apps. See [Theming](./theming.md) for color roles.

To embed the server in a Node process, connect it to a transport:

```js
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "@claymo/mcp";

await createServer({ framework: "astro" }).connect(new StdioServerTransport());
```
