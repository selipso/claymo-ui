# Accessibility

## Component behavior

- Prefer native elements (`button`, `a`, `input`, `select`, `textarea`, `dialog`, `details`, `progress`). Use ARIA for semantics that HTML doesn't provide, such as `switch`, `tablist`, `tooltip`, and `status`.
- Fields, checkbox and radio edges, and slider tracks use `--clay-edge` to target at least 3:1 against the page. Text color pairs target 4.5:1.
- Claymo surfaces have a visible 3px keyboard focus ring. The optional page stylesheet extends it to all elements.
- Screen-reader utilities: `.clay-sr-only` and `.clay-sr-only--focusable` are supported public CSS utilities (with a matching `VisuallyHidden` component across all bridges) for live-region announcements (`role="status"`), hidden headings/legends, and keyboard-visible skip links.
- All bridges honor `prefers-reduced-motion: reduce` through the shared stylesheet. It overrides every [motion preset](./motion.md) without hiding loading or control states. Apply the preference separately to motion your app adds.
- Hover and press change surface depth with a short shadow transition on interactive elements only; static surfaces don't animate their shadows.
- In forced colors, clay surfaces use a `ButtonText` border in place of shadows, and selected rows and tabs a `Highlight` border.
- Default-size controls are at least 48px tall. `size="small"` is a dense 36px option.
- `DataTable` keeps native table semantics: sortable headers are buttons with `aria-sort` on the active column, the first data column is the row header, clickable rows make that header a keyboard button, row checkboxes are named after it ("Select logo.svg"), and the selected count and page range are `status` regions. It is not an ARIA grid; see [Data patterns](./data-patterns.md#limits).
- `TextField select` is a combobox with a listbox popup: arrows, Home/End, Page Up/Down, typing to find, Enter, Escape. A missing required choice is explained in text below the field. Suggestions never take over Enter unless one is highlighted.
- `Menu` follows the ARIA menu button pattern and returns focus to its button before your handler runs.
- `Autocomplete` follows the ARIA combobox pattern with a listbox popup (`aria-expanded`, `aria-activedescendant`, arrow keys, Enter, Escape). Chips have named remove buttons, and Backspace in an empty field removes the last one.

## Known limits

- The [technique comparison](./index.md) describes the rounded-corner fallback outside Chromium and the limits of SVG lighting and clip paths. The lighting and clipped silhouette are opt-in, not defaults.
- Demo data is hard-coded sample content. There are no backend calls.

## Verification coverage

| Suite                       | What it checks                                                                                                                                                                                                               |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tests/audit.spec.ts`       | Every reference example with axe (WCAG 2.2 A and AA rules) at 320, 390, 820, 1280 and 1440 px, in light and dark, all six palettes, right-to-left and forced colors, plus sideways scrolling in Chromium, Firefox and WebKit |
| `tests/controls.spec.ts`    | Dropdowns, suggestions and menus by mouse and keyboard in all three frameworks and engines, form reset and validation, placement on screen, use inside a dialog                                                              |
| `tests/site.spec.ts`        | The playground itself                                                                                                                                                                                                        |
| Core, iconify and MCP units | Recipes, state, search ranking, date and time-zone math, translations, contrast of every palette, icon matching, and the agent workflow                                                                                      |
| `npm run test:packed`       | Published tarballs in fresh Astro, SvelteKit and Solid apps: server rendering, hydration, forms, overlays and themes                                                                                                         |

These are automated checks. The kit has not been tested by people who use screen readers, switch control or voice control, or on physical iOS and Android devices.

## Review notes

Independent design reviews of the first complete build led to fixes for focus-ring contrast on colored fills (AppBar and filled Alert), Switch thumb contrast, Checkbox/Radio/Switch hover and press states, and the Dialog and Drawer scrim in dark mode. Round IconButtons and Avatars no longer use squircle corners. Demo copy is generic: no third-party card names, no feature or privacy claims, and a persistent “Prototype · sample data” label.

Open findings:

| Area               | Finding                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Defaults and scope | The reviews noted component defaults and API restrictions that remain in place; see [Frameworks](./frameworks.md). |
| Appearance         | Settings wells read as neumorphic. The `inflated` filter shifts hue, turning the primary toward cyan.              |
