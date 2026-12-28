# AGENTS.md

For coding agents working **in this repository**. Building an app **with** Claymo instead? Use the MCP server, not this file: `npx -y @claymo/mcp` ([docs/mcp.md](docs/mcp.md)), or read https://claymo.neocyb.org/llms.txt.

Claymo is one design system for Astro, Svelte 5 and Solid 2. The logic, CSS and reference live once in `packages/core`; the bridges only map them to each framework.

## Commands

```sh
npm install              # also builds core, Svelte and Solid
npm start                # playground at http://localhost:4321, runs the packages from source
npm run check:contracts  # reference JSON against the real component types (add: -- svelte)
npm run check            # contracts, then types in every workspace
npm test                 # unit tests: core, iconify, MCP
npm run test:e2e         # Playwright against the playground
npm run test:packed      # tarballs in fresh apps; before a release only
npm run examples -w @claymo/playground   # after editing a reference example
npx prettier --write <your files>        # 100 columns, double quotes
```

While you work, run one workspace: `npm test -w @claymo/core`, `npm run check -w @claymo/svelte`. One file: `node --test packages/core/src/input.test.ts`.

`packages/mcp`, `check:contracts` and the reference read `packages/core/dist`. After changing `packages/core/src`, run `npm run build -w @claymo/core` before you check them.

## Map

| Path                              | Holds                                                                                               |
| --------------------------------- | --------------------------------------------------------------------------------------------------- |
| `packages/core/src/*.ts`          | Recipes: pure functions from props to classes, attributes and text. No DOM, so they run on servers  |
| `packages/core/src/behavior/*.ts` | DOM controllers: `attach*` for one element, `upgrade*` for a page. Shared by every bridge           |
| `packages/core/css/`              | `tokens.css` (palettes), `material.css` (the clay surface), `components/*.css`                      |
| `packages/core/reference/`        | What the docs, the MCP server and `llms.txt` say about each component                               |
| `packages/{astro,svelte,solid}`   | Bridges. Svelte: `src/lib/*.svelte`; Solid: several components per `.tsx`; Astro: one `.astro` each |
| `packages/iconify`                | Pairs words with icons; core only has the hook (`src/icons.ts`)                                     |
| `packages/mcp`                    | MCP server over the reference; `review.js` is the static checker                                    |
| `apps/playground`                 | The site. `src/examples` and `src/pages/examples` are generated                                     |
| `docs/`                           | Guides, rendered on the site                                                                        |
| `fixtures/`                       | Apps that install the packed tarballs                                                               |
| `v1-roadmap.md`                   | v1.0 milestone plan, cross-platform architecture, and implementation status tracker                 |

Inside `reference/`: `*.json` has shared props plus the Astro and Svelte bridges, `solid/*.js` the Solid bridge, `guidance.json` when to use what, `principles.json` design rules, `recipes/` complete views, `theme.json` palettes and motion.

## Invariants

1. **Raised means press me.** Only elements with `data-clay-interactive` or a native control lift, move or look raised. Labels and counts are flat. Wells (`--clay-well`) mean "type here" or "selected".
2. **The reference is the contract.** A prop that is not in the reference does not exist, and the other way round. Types, JSON, guidance and examples change in the same commit.
3. **Three bridges in lockstep.** Same names, props, defaults and markup. Only slots, snippets, callbacks and `clay-*` events differ. Logic needed by two bridges belongs in core.
4. **Every string goes through `message()`** from `core/src/locale.ts`, with its key in `messagesEn` and in every pack in `locales.ts`. Astro passes `Astro.currentLocale`.
5. **Color by role.** `data-color` picks the role; CSS reads `--c`, `--c-on`, `--c-ink` or a `--clay-*` token. No hex outside `tokens.css`. Text 4.5:1, edges and focus 3:1, enforced by `theme.test.ts`.
6. **Native first.** Use the HTML element that already does the job; ARIA only for what HTML lacks. Never remove a focus ring.
7. **It fits 320px.** No page overflow, targets of 44px (24px at the very least), logical properties for right-to-left.
8. **Motion reads `--clay-motion-*`** and stops under `prefers-reduced-motion`.
9. **Values are JSON.** Dates are ISO strings, events report values, not DOM nodes or framework objects.
10. **Core is dependency-free at runtime** (fonts aside) and uses erasable TypeScript with `.ts` import extensions.

## Deciding what to implement

Read [v1-roadmap.md](v1-roadmap.md) before starting new features, platform work, or components. Use its Status Tracker and Milestone Dependency Order to pick the next slice, follow the specified file map, tokens, and API contracts for that milestone, and update its Status Tracker as milestones progress.

## Add a component

1. Check that no existing component or prop covers it: `searchComponents` in `core/reference`, or `find_components`.
2. Core: options type, defaults and a recipe in `src/<area>.ts`. Behavior the browser lacks goes to `src/behavior/<area>.ts` as a controller that can be attached twice safely and removes its listeners.
3. CSS in `css/components/<area>.css` on a `clay-<name>` class, from tokens only. Cover hover, active, focus-visible, disabled, forced colors, right-to-left, reduced motion and `hover: none`.
4. Bridges: `packages/astro/src/Name.astro`, `packages/svelte/src/lib/Name.svelte`, `packages/solid/src/<area>.tsx`, and the export in each `index.ts`. Copy the structure of the nearest neighbor.
5. Reference: the entry in `reference/<area>.json` and `reference/solid/<area>.js`. Examples are complete, realistic and compile as they are; the first is the most common use.
6. `reference/guidance.json`: category, `useWhen`, `avoidWhen` (with the component to use instead), `pitfalls`, `related`, `keywords`. Every statement must be true in the code.
7. Add the name to `theme.json` under `motion.components` or `icons.components` if it takes those props.
8. Tests for recipes and edge cases in `packages/core/src/<area>.test.ts`; browser behavior in `apps/playground/tests`.
9. Look at it: `/components/<slug>/` at 320, 390 and 1280px, light and dark, two palettes, keyboard only.

Changing a prop: edit core, all three bridges, both reference files, the examples that use it, and `docs/` if a guide mentions it. There are no deprecated aliases; replace every use.

## Before you finish

| You changed                    | Run                                                                                                                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Core source or CSS             | `npm test -w @claymo/core`, `npm run check -w @claymo/core`                                                                                     |
| A bridge or its props          | `npm run check:contracts`, `npm run check -w @claymo/<bridge>`                                                                                  |
| Reference, guidance or recipes | `npm run check:contracts`, `npm test -w @claymo/mcp` (guidance names, recipe and example review), then `npm run examples -w @claymo/playground` |
| `packages/mcp`                 | `npm test -w @claymo/mcp`, `npm run check -w @claymo/mcp`                                                                                       |
| The site or browser behavior   | `npm run check -w @claymo/playground`, the matching file in `apps/playground/tests`                                                             |

Copy in docs and UI is plain, concrete and short. No emojis. Do not edit `dist/` or generated files, and do not commit or publish unless asked. Releases follow [docs/RUNBOOK.md](docs/RUNBOOK.md).
