# @claymo/iconify

Icons for Claymo. It pairs a label with the icon people expect ("Save changes" gets a disk) and turns any [Iconify](https://icon-sets.iconify.design/) icon into a component for Astro, Svelte 5 or Solid 2.

## Install

```sh
npm install @claymo/iconify
```

| Framework | Setup                                                                         |
| --------- | ----------------------------------------------------------------------------- |
| Astro     | `claymo({ icons: true })` in `astro.config.mjs`                               |
| Svelte    | `import "@claymo/iconify/auto"` in the root layout, and the Vite plugin below |
| Solid     | `import "@claymo/iconify/auto"` in the entry file                             |

A Svelte component cannot read the text inside it, so the Vite plugin copies it at build time: `<Button>Save</Button>` becomes `<Button icon="Save">Save</Button>`. In `vite.config.js`:

```js
import { claymoIcons } from "@claymo/iconify/vite";
import { sveltekit } from "@sveltejs/kit/vite";

export default { plugins: [claymoIcons({ framework: "svelte" }), sveltekit()] };
```

Only plain text can be copied; for `<Button>{label}</Button>` write `icon={label}`. Without Vite, `claymoIcons()` from `@claymo/iconify/svelte` does the same as a Svelte preprocessor.

## Choose an icon

| `icon`                 | Result                                        |
| ---------------------- | --------------------------------------------- |
| omitted                | the icon that matches the label, if any       |
| `icon="add-to-cart"`   | a concept, or any word that means it          |
| `icon="lucide:trash"`  | one of the Lucide icons included here         |
| `icon={{ body: "…" }}` | your own SVG body, 24 by 24 unless it says so |
| `icon={false}`         | no icon                                       |

Add your own words and icons in code that runs on the server and the client:

```js
import { addIcons, defineIconWords } from "@claymo/iconify";

addIcons({ "acme:logo": { body: '<path d="…"/>', width: 32, height: 32 } });
defineIconWords("en", { shipment: "delivery", Acme: "acme:logo", "Top news": false });
```

`iconConcepts()` lists every concept, `searchIcons("remove item")` ranks them, and `iconConcept("Delete account")` tells which one a label resolves to.

## Any other icon

`claymoIcons` from `@claymo/iconify/vite` wraps [unplugin-icons](https://github.com/unplugin/unplugin-icons). Install the set you import from, for example `npm install -D @iconify-json/lucide`. `claymo({ icons: true })` adds the plugin in Astro; elsewhere add it before the framework's plugin:

```js
import { claymoIcons } from "@claymo/iconify/vite";
import solid from "@solidjs/vite-plugin";

export default { plugins: [claymoIcons({ framework: "solid" }), solid()] };
```

```jsx
import Rocket from "~icons/lucide/rocket";

<Button startIcon={<Rocket />}>Launch</Button>;
```

The icons are 1em in size, have class `clay-icon` and are hidden from assistive technology. For an icon that stands alone, pass `aria-hidden="false"`, `role="img"` and an `aria-label`. TypeScript finds the imports through `@claymo/iconify/types/svelte` or `@claymo/iconify/types/solid`; the Astro integration adds its types itself.

## How labels match

1. The whole label: "Log in", "Terms of service".
2. Its verb: "Delete account" is delete. German, Dutch, Japanese and Korean close with the verb: "Konto löschen".
3. The main noun of a short label: "Billing settings" is settings.

Case, accents and punctuation don't matter. Anything unknown or ambiguous gets no icon, because a wrong icon costs more than a missing one: "Go to security", "New York", "Katy Price", "Save 20%" and "Upload failed" stay plain.

English is the most complete. Arabic, Chinese, Dutch, French, German, Italian, Japanese, Korean, Portuguese and Spanish cover common actions and things. While the locale is English, the default, labels may be in any of them. Once `setLocale` (or `claymo({ locale })`) names another language, labels are read in that language only, apart from loanwords such as "Dashboard": Spanish "Todos" is "all", not a to-do list. A site in several languages lists them with `enableIcons({ locales: ["en", "de"] })` instead of the `/auto` import; the Astro integration does this from `i18n.locales`.

Names in lower case mean the same in every language, so `icon="save"` works whatever the label says.

## How the symbols were chosen

The logic follows Apple's Human Interface Guidelines: use the familiar object, and use it the same way everywhere.

- **One object per meaning.** Synonyms share a symbol: cancel, close and dismiss are all the cross.
- **One meaning per symbol.** No icon appears twice, and a test enforces it. Things that sit side by side must differ: delete is a trash can, remove a circled minus, close a cross, clear an eraser, archive a box.
- **Objects before abstractions.** A disk for save, a paper plane for send, a magnifier for search. Share uses the three linked dots, because Apple's box with an arrow reads as upload next to an actual upload.
- **States keep their shape.** Success is a circle, a warning a triangle, an error an octagon, so they differ without color.
- **Direction follows the text.** Back, next, undo, send, log in and other symbols that point along the line are mirrored in right-to-left pages. Media controls, checkmarks and numbered lists are not.

## Update the icons

`src/words.js` holds the concepts. After changing a symbol there or updating `@iconify-json/lucide`, run `npm run generate -w @claymo/iconify` and commit `src/icons.generated.js`.

The included icons come from [Lucide](https://lucide.dev) under the ISC License; see `LICENSE-LUCIDE`.
