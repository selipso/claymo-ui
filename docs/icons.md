# Icons

People recognize a familiar symbol faster than they read, and read a word more reliably than they guess a symbol. Claymo shows both: with `@claymo/iconify` set up, each supported component finds the icon that matches its label.

```svelte
<Button>Save changes</Button>
<!-- shows the save icon and the words -->
```

## Set up

`get_setup` in the [MCP server](./mcp.md) writes this for you.

```sh
npm install @claymo/iconify
```

| Framework | Setup                                                                                                                                                                                                                          |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Astro     | `claymo({ icons: true })` in `astro.config.mjs`                                                                                                                                                                                |
| Svelte    | `import "@claymo/iconify/auto"` in the root layout, and `claymoIcons({ framework: "svelte" })` from `@claymo/iconify/vite` first in the Vite `plugins`. A Svelte component cannot read its own label, so the plugin passes it. |
| Solid     | `import "@claymo/iconify/auto"` in the entry file                                                                                                                                                                              |

## Choose an icon

`Button`, `IconButton`, `Chip`, `Tab`, `ListItemText` and `TextField` take an `icon` prop. Menu rows and Astro's `tabs` data take the same field.

| Value                            | Result                                                                  |
| -------------------------------- | ----------------------------------------------------------------------- |
| Omitted                          | The icon that matches the label, or none if no word is known            |
| `icon="download"`                | The icon for that word. Use it when the label is translated or unusual. |
| `icon="lucide:rocket"`           | A named icon added with `addIcons`, or one Claymo bundles               |
| `icon={{ body, width, height }}` | Iconify icon data                                                       |
| `icon={false}`                   | No icon                                                                 |

`TextField` picks an icon from its `type` when it is `email`, `password`, `search`, `tel` or `url`.

## Any icon from Iconify

The Vite plugin from `@claymo/iconify/vite` wraps [unplugin-icons](https://github.com/unplugin/unplugin-icons), so an icon from any [Iconify set](https://icon-sets.iconify.design/) becomes a component. Install the set you use, for example `npm install -D @iconify-json/lucide`:

```svelte
<script>
  import Rocket from "~icons/lucide/rocket";
  import { Button } from "@claymo/svelte";
</script>

<Button>
  {#snippet startIcon()}<Rocket />{/snippet}
  Launch
</Button>
```

Only the icons you import are bundled.

## Rules behind the defaults

These follow Apple's Human Interface Guidelines on icons and on pairing them with text.

- **One symbol per meaning.** Delete is a bin, remove is a minus, close is a cross, archive is a box. They never stand in for each other.
- **The word stays.** Icons are hidden from screen readers because the label already says it. Use `IconButton` only where a word does not fit, and give it an `aria-label`.
- **All or none in a list.** A select, menu or suggestion list shows matched icons only when every row has one.
- **No guessing.** An unknown word gets no icon. A wrong symbol is worse than none.
- **Direction follows reading.** Back, next and send mirror in right-to-left layouts.
