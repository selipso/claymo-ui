# Claymo v1.0 Roadmap & Architecture Plan

This document is the implementation plan for taking Claymo from `v0.4.0` (47 components across Astro, Svelte 5, and Solid 2) through `v0.5.0` (real-world ergonomics & MCP audit upgrades) to `v1.0.0`: a flagship, cross-platform claymorphic design system built on web-native TypeScript and CSS that works cleanly across modern browsers, PWAs, Capacitor (iOS WKWebView and Android WebView), Tauri, Electron, and every major frontend framework.

Every milestone preserves the core invariants in [AGENTS.md](AGENTS.md): zero runtime JS dependencies in `@claymo/core`, native-first HTML, reference-as-contract, 320px fit, WCAG 2.2 AA contrast, RTL logical properties, forced colors, and `prefers-reduced-motion`. (Note: `@claymo/elements` uses Lit as its Web Component authoring library while `@claymo/core` itself stays dependency-free.)

---

## 1. Strategic Targets & Compatibility Floor

### Runtime & Platform Targets

| Surface                            | Target Floor (Default Bundle)                                                                 | Extended Floor (`compat.css` + fallbacks)                                         |
| ---------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| Desktop browsers                   | Chrome 123+, Safari 17.5+, Firefox 128+                                                       | Chrome 105+, Safari 15.4+, Firefox 113+ (incl. ESR)                               |
| iOS Safari / Capacitor WKWebView   | iOS 17.5+                                                                                     | iOS 15.4+                                                                         |
| Android Chrome / Capacitor WebView | WebView 123+                                                                                  | WebView 105+                                                                      |
| Desktop WebViews                   | Tauri v2, Electron 28+                                                                        | Tauri v1+, Electron 22+                                                           |
| Frameworks                         | Astro, Svelte 5, Solid 2, React 18.3+/19, Lit Web Components (`@claymo/elements`), Vanilla TS | Vue 3, Angular, Ionic/Capacitor, HTMX, Rails/Laravel via `@claymo/elements` (Lit) |

### Milestone Dependency Order

Work through milestones in order unless a task is explicitly scoped to an independent leaf component. M1–M3 establish the platform, CSS cascade, and token foundation that M4–M7 build on, avoiding churn across bridges and reference schemas.

```text
v0.5.0 (Biblioplex Ergonomics, Disclosures, A11y Utilities & MCP Audits)
  └──> M1 (Mobile/Capacitor Platform & Compat)
         ├──> M2 (Next-Gen Clay Material & @layer)
         │      └──> M3 (Themes, Finishes, Density, Scale Tokens & CSS+Thin Layout Primitives)
         │             └──> M4 (@claymo/elements in Lit & @claymo/react + Framework Bridges)
         │                    ├──> M5 (Mobile & App-Shell Components incl. Responsive Navigation)
         │                    ├──> M6 (Form, FileUpload, Selectable Table & Feedback Upgrades)
         │                    └──> M7 (App Completeness, SSR Pagination & v1.0 E2E Gate)
         └──> (Independent leaf components like Pagination may be pulled forward after M3)
```

### Status Tracker

| Milestone | Scope                                                                                                                                                                                                                                                           | Status  |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Pre-M1    | Quick-win fixes (RTL logical padding, `@media (hover: hover)`, `@scope` removal, `*-on` contrast tests, `afterFormReset` dedupe, `dialog:modal` + `scrollbar-gutter`)                                                                                           | Done    |
| v0.5.0    | Biblioplex feedback release: `TextField` refs + `$bindable` value + cursor/scroll sync, `Button` `wrap`, compact `Accordion`, `Typography` `tabular`, `.clay-sr-only` / `VisuallyHidden`, `--clay-font-mono`/`--clay-content-width`, MCP audit & version checks | Done    |
| M1        | Mobile/Capacitor platform layer, safe areas, overlay stack, haptics hook, `commandfor` & `popover` fallbacks                                                                                                                                                    | Planned |
| M2        | CSS-only `inflated` lighting, dark-mode rim sheen, frosted scrims, `@layer claymo`                                                                                                                                                                              | Planned |
| M3        | Neutral/editorial palettes, `data-finish`, `data-density`, spacing/radius/typography/z-index tokens, CSS layout layer + thin primitives (`Container`, `Stack`, `Row`, `Grid`, `Toolbar`), `claymo.compat.css`                                                   | Planned |
| M4        | `@claymo/elements` (Lit Light-DOM Web Components), `@claymo/react`, 5-target contract pipeline alongside Astro/Svelte/Solid bridges                                                                                                                             | Planned |
| M5        | `BottomNavigation`, responsive `AppBar` + `Navigation`, gesture `BottomSheet`, `CommandPalette`, `Popover`, `ContextMenu`                                                                                                                                       | Planned |
| M6        | `Toast` queue, `SegmentedControl`, `TextField` ergonomics, `OTPInput`, `FileUpload` (with `loading`/`error`/replace), Selectable `Table` rows                                                                                                                   | Planned |
| M7        | `TimePicker`/`DateTimePicker`, Range `Slider`, `Breadcrumbs`, SSR-capable `Pagination` (with `href` & `showJump`), `Stepper`, `AvatarGroup`, `EmptyState`, real-device/Capacitor E2E                                                                            | Planned |

---

## 1.5 Release `v0.5.0`: Implementer Ergonomics, Disclosures, A11y Utilities & MCP Audits

### Goal

Ship the highest-impact, zero-architectural-conflict feedback from real-world Astro + Svelte production usage (`Biblioplex`) ahead of M1–M4 so downstream teams can immediately remove DOM workarounds and fragile overrides, while establishing clean contracts before M4 multiplies bridges.

### Scope

1. **`TextField` control reference, Svelte `$bindable` value, and cursor/scroll preservation**:
   - Core helper `syncControlValue(control, nextValue)` in `packages/core/src/behavior/input.ts` shared across bridges: skips redundant `.value` assignments, preserves and clamps `selectionStart`/`selectionEnd`/`selectionDirection` and `scrollTop`/`scrollLeft` when the control is focused.
   - Svelte `TextField` exposes `bind:control` (typed `HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement`) and `$bindable()` `value`.
   - Solid `TextField` exposes `controlRef` and uses `syncControlValue`.
2. **Multiline `Button` labels (`wrap`)**:
   - `wrap?: boolean` (`data-wrap`) in `ButtonOptions` and `button.css`: enables normal wrapping and `overflow-wrap: anywhere` for long labels/URLs with vertical padding and preserved icon alignment and touch targets.
3. **Compact `Accordion` / Disclosure variants**:
   - `variant?: "contained" | "outlined" | "plain" | "flush"` and `size?: "small" | "medium"` on `Accordion` (`surfaces.ts`, `surfaces.css`, all bridges) preserving native `<details>`/`<summary>` semantics.
4. **`Typography` `tabular` & foundational editorial tokens**:
   - `tabular?: boolean` (`data-tabular`, `font-variant-numeric: tabular-nums`) on `Typography`.
   - Add `--clay-font-mono` and `--clay-content-width` tokens in `tokens.css` (full spacing & fluid heading scale follows in M3).
5. **Public accessibility utilities**:
   - Document and stabilize `.clay-sr-only`, add `.clay-sr-only--focusable` for skip links in `material.css`, and ship a thin `VisuallyHidden` component (`as`, `focusable`) across Astro, Svelte, and Solid.
6. **MCP Audit & Version Compatibility (`@claymo/mcp`)**:
   - Read installed `@claymo/*` versions in `project.js` and surface version-drift warnings in `server.js` instructions and setup/audit output.
   - Detect internal `.clay-*__*` CSS selector overrides in `review.js`.
   - Support standalone `.css` file reviews (token duplication, hex colors, focus-ring removal, internal overrides, custom `.sr-only` duplication).
   - Recognize documented exception comments (`claymo-ignore: <rule> — <reason>`).
   - Add batch multi-file auditing (`review_files`) returning a consolidated report.

---

## 2. Milestone 1 (M1): Mobile & Capacitor Platform Layer and Compatibility Hardening

### Goal

Eliminate every browser/WebView cliff and make Claymo feel native inside Capacitor (iOS WKWebView, Android WebView) and installed PWAs without adding any runtime dependency to `@claymo/core`.

### Architectural Design

#### 1.1 Safe-Area Tokens & Viewport Hygiene

Add safe-area custom properties to `packages/core/css/tokens.css` so apps using `viewport-fit=cover` (Capacitor default) never collide with notches, Dynamic Islands, or home indicators, while host apps can override them if an outer shell already pads the viewport:

```css
:root {
  --clay-safe-top: env(safe-area-inset-top, 0px);
  --clay-safe-right: env(safe-area-inset-right, 0px);
  --clay-safe-bottom: env(safe-area-inset-bottom, 0px);
  --clay-safe-left: env(safe-area-inset-left, 0px);
}
```

Apply them in:

- `packages/core/css/components/surfaces.css` (`.clay-app-bar[data-position="sticky"|"fixed"]`): `padding-block-start: var(--clay-safe-top);` and `padding-inline: calc(16px + var(--clay-safe-left)) calc(16px + var(--clay-safe-right));` (using logical fallbacks or `max(16px, ...)`).
- `packages/core/css/components/overlays.css`:
  - `.clay-drawer[data-variant="temporary"]`: pad top/bottom/side anchors with `--clay-safe-*`; replace `calc(100vw - 48px)` with `calc(100% - 48px)` (or `100dvw` with `100vw` fallback).
  - `.clay-snackbar[data-vertical="bottom"]`: `padding-block-end: calc(24px + var(--clay-safe-bottom));` (`16px` under `max-width: 599px`); top variant uses `--clay-safe-top`.
  - `.clay-tooltip__bubble`: replace `calc(100vw - 24px)` with `calc(100dvw - 24px)`.
- `packages/core/css/components/dialog.css`: `max-height: calc(100dvh - 32px - var(--clay-safe-top) - var(--clay-safe-bottom));` (with `100vh` fallback line preceding `100dvh`).
- `packages/core/src/behavior/popup.ts`: read safe-area insets (via computed CSS variables or `visualViewport`) into `viewport` clamping so popups never sit under status bars or home indicators.

#### 1.2 Platform Adapter Hook (`packages/core/src/platform.ts`)

Follow the exact zero-dependency registration pattern of `packages/core/src/icons.ts` (`setIconResolver`):

```ts
export type HapticKind = "light" | "medium" | "selection" | "success" | "error";

export interface PlatformAdapter {
  /** Optional haptic feedback hook (e.g. Capacitor Haptics.impact / selectionChanged). */
  haptic?(kind: HapticKind): void;
  /** Optional safe-area or keyboard height provider when WebView CSS env() lags. */
  keyboardInset?(): number;
}

export function setPlatformAdapter(next: PlatformAdapter | undefined): void;
export function triggerHaptic(kind: HapticKind): void;
```

Add an **Overlay Stack Registry** in `packages/core/src/behavior/overlay-stack.ts`:

- Every open `Popup`, `Menu`, `Dialog`, and temporary `Drawer` pushes a `{ dismiss: () => boolean }` entry on open and removes it on close.
- Export `dismissTopOverlay(): boolean` and `hasOpenOverlay(): boolean` from `@claymo/core/platform` (and `@claymo/core/behavior/overlays`).
- Capacitor Android apps bind one line:
  ```ts
  App.addListener("backButton", () => {
    if (!dismissTopOverlay()) history.back();
  });
  ```

#### 1.3 Invoker Commands (`commandfor`) & Popover API Fallbacks

- **`commandfor` / `command` fallback (`packages/core/src/behavior/commands.ts`)**:
  - Feature-detect `"commandForElement" in HTMLButtonElement.prototype`.
  - When unsupported (Safari 17/18, iOS 17/18 WKWebView, Firefox <144), delegate click listeners on `document` for `button[commandfor][command]`:
    - `command="show-modal"` on `<dialog>` -> `setDialogOpen(target, true)`.
    - `command="close"` on `<dialog>` -> request close / `target.close()`.
    - Custom `--clay-show` / `--clay-hide` -> dispatch synthetic `Event("command")` with `.command` property so [overlays.ts](packages/core/src/behavior/overlays.ts#L177-L184) works identically.
  - Attach automatically from `upgradeDialogs`, `upgradeSnackbars`, and `upgradeClaymo`.
- **Popover API fallback (`packages/core/src/behavior/popup.ts` & `packages/core/css/components/popup.css`)**:
  - Feature-detect `typeof HTMLElement.prototype.showPopover === "function"`.
  - When available, use `popover="manual"` + `showPopover()` / `hidePopover()` as today.
  - When unavailable (iOS 16 WKWebView / older WebViews), toggle `data-clay-popover-open` + `z-index: var(--clay-z-popover, 1500)` and match `.clay-popup:not(:popover-open):not([data-clay-popover-open]) { display: none; }` (wrapped in `@supports selector(:popover-open)` so browsers that fail `:popover-open` parsing still render `[data-clay-popover-open]`).
- **Top-layer `Snackbar` (`packages/core/src/behavior/overlays.ts` & `packages/core/css/components/overlays.css`)**:
  - Upgrade `.clay-snackbar` to `popover="manual"` on open (falling back to `position: fixed; z-index: var(--clay-z-snackbar, 1400)`), ensuring toasts triggered inside a modal `<dialog>` or temporary `Drawer` render above the dialog backdrop instead of behind it.

#### 1.4 Touch, Scroll & iOS Input Zoom Polish

- `packages/core/css/components/input.css`:
  - Add `touch-action: pan-y;` (or `none` on the range input itself) on `.clay-slider__input` so horizontal drags do not fight WebView scrolling.
  - Under `@media (pointer: coarse)`, ensure `.clay-text-field[data-size="small"] .clay-text-field__input` keeps `font-size: max(1rem, 16px)` (or document + opt-in) so iOS WKWebView never auto-zooms the viewport on focus.
- `packages/core/css/components/calendar.css` & `display.css`:
  - Add `touch-action: manipulation;` on `.clay-calendar__cell` and `.clay-slot-picker__slot`.
  - Add `overscroll-behavior-x: contain;` and `::-webkit-scrollbar { display: none; }` alongside `scrollbar-width: none` on `.clay-slot-picker__strip` and `.clay-table`.
- **Unified Vanilla / Capacitor Upgrade Entrypoint (`packages/core/src/behavior/index.ts`)**:
  - Export `upgradeClaymo(scope?: ParentNode): void` and `disconnectClaymo(scope: ParentNode): void` calling every `upgrade*` controller in `@claymo/core/behavior/*`.
  - Add `./platform`, `./behavior`, `./behavior/popup`, and `./behavior/upgrade` to `packages/core/package.json` `exports`.

### File-by-File Change Map

- Create: `packages/core/src/platform.ts`, `packages/core/src/platform.test.ts`, `packages/core/src/behavior/overlay-stack.ts`, `packages/core/src/behavior/commands.ts`, `packages/core/src/behavior/index.ts`.
- Modify: `packages/core/package.json`, `packages/core/src/index.ts`, `packages/core/src/behavior/popup.ts`, `packages/core/src/behavior/dialog.ts`, `packages/core/src/behavior/overlays.ts`, `packages/core/src/behavior/menu.ts`, `packages/core/css/tokens.css`, `packages/core/css/components/{surfaces,overlays,dialog,popup,input,calendar,display}.css`.
- Docs: add `docs/mobile-capacitor.md` covering `viewport-fit=cover`, haptics wiring, Android back-button wiring, and offline font options.

### Verification Criteria

- Unit tests for `overlay-stack.ts` (LIFO dismissal across nested Dialog + Menu + DatePicker), `platform.ts` (haptics registration/cleanup), and `commands.ts` fallback.
- Playwright tests in `apps/playground/tests/controls.spec.ts` verifying: Snackbar visible above open modal Dialog, `commandfor` fallback when `showPopover`/`commandForElement` are stubbed absent, zero sticky hover after `.tap()` on `iphone` and `pixel` projects.

---

## 3. Milestone 2 (M2): Next-Gen Clay Aesthetics, CSS-Only Dome Lighting & Cascade Layering

### Goal

Elevate Claymo's visual craft—crisp 3D surfaces in both light and dark modes, zero-artifact dome lighting that runs at 120fps on mobile WebViews, optional frosted glass accents, and zero-conflict CSS layering for Tailwind v4 and host apps.

### Architectural Design

#### 2.1 Pure-CSS Specular Dome Lighting (`[data-inflated]`)

Currently `packages/core/src/lighting.ts` (`#clay-lit` SVG filter) shifts primary hues toward cyan, breaks inside Shadow DOM, and causes expensive resize repaints on mobile GPUs (noted in [docs/accessibility.md](docs/accessibility.md)).

Replace the default `[data-inflated]` rendering in `packages/core/css/material.css` with a pure-CSS multi-layered lighting model derived purely from `--clay-color` in OKLCH:

```css
.clay[data-inflated] {
  --clay-dome-spec: light-dark(
    color-mix(in oklab, var(--clay-highlight) 55%, transparent),
    color-mix(in oklab, var(--clay-highlight) 22%, transparent)
  );
  --clay-dome-glow: light-dark(
    color-mix(in oklab, var(--clay-color), var(--clay-highlight) 38%),
    color-mix(in oklab, var(--clay-color), var(--clay-highlight) 14%)
  );
  background:
    radial-gradient(120% 90% at 24% 16%, var(--clay-dome-spec) 0%, transparent 52%),
    radial-gradient(140% 120% at 30% 20%, var(--clay-dome-glow) 0%, var(--clay-color) 68%);
  box-shadow:
    var(--clay-outer),
    inset calc(var(--clay-d) * -1.15) calc(var(--clay-d) * -1.15) calc(var(--clay-d) * 2.2) 0
      var(--clay-shade),
    inset calc(var(--clay-d) * 0.9) calc(var(--clay-d) * 0.9) calc(var(--clay-d) * 1.8) 0
      var(--clay-light);
}
```

- Zero hue shift (stays strictly on `--clay-color`'s OKLCH hue).
- Zero SVG filter overhead, works inside Shadow DOM, works in every browser without requiring `<ClayLighting />` in the layout.
- Keep `ClayLighting` exported as a lightweight no-op (or opt-in `data-inflated="svg"`) until v1.0 cleanup to avoid breaking existing layouts prematurely; update `reference/surfaces.json` and `docs/theming.md`.

#### 2.2 Dark-Mode Specular Rim & Surface Elevation Polish

In dark mode, outer drop shadows blend into `#0e1415`-range dark pages, flattening card and button depth. Add a subtle, hue-matched top-left specular hairline inside `--clay-insets` for dark mode (`material.css`):

```css
--clay-rim: light-dark(
  transparent,
  color-mix(in oklab, var(--clay-color), var(--clay-highlight) 26%)
);
```

Layer `inset 0 1px 0 0 var(--clay-rim)` into `--clay-insets` so dark surfaces catch light cleanly along their upper rim without looking harsh or changing light-mode rendering.

#### 2.3 Optional Frosted Scrim & Translucent Chrome Tokens

Add opt-in tokens in `tokens.css` (defaulting cleanly so low-end WebViews aren't burdened unless opted in):

- `--clay-backdrop-blur: 4px;` (applied inside `@supports (backdrop-filter: blur(1px))` on `dialog::backdrop` / `.clay-drawer::backdrop`, disabled under `prefers-reduced-transparency: reduce`).
- `.clay-app-bar[data-translucent]` (and `BottomNavigation` in M5): translucent clay surface with `backdrop-filter: blur(14px) saturate(1.2)`.

#### 2.4 Cascade Layering (`@layer claymo`)

Add an explicit cascade order in `packages/core/css/claymo.css` (and export `@claymo/core/claymo.layered.css` first if a non-breaking transition is desired, making layered the v1.0 default):

```css
@layer claymo.tokens, claymo.motion, claymo.material, claymo.components, claymo.overrides;
```

- Every component stylesheet wraps rules in `@layer claymo.components { ... }` (and `tokens.css` in `claymo.tokens`, `motion.css` in `claymo.motion`, `material.css` in `claymo.material`).
- Result: any unlayered user stylesheet or Tailwind v4 `@layer utilities` overrides Claymo cleanly without `!important` or doubled class hacks (`.clay.clay`).

### File-by-File Change Map

- Modify: `packages/core/css/claymo.css`, `packages/core/css/tokens.css`, `packages/core/css/material.css`, `packages/core/css/components/*.css`, `packages/core/src/lighting.ts`, `docs/theming.md`, `docs/accessibility.md`.
- Optional new export in `packages/core/package.json`: `./claymo.layered.css` (if staged ahead of v1.0).

### Verification Criteria

- Visual review in `apps/playground` (`/gallery/`, `/components/button/`, `/components/card/`) at 320px, 390px, 1280px across light & dark and 2+ palettes.
- Unit test verifying Tailwind-style utility layer / unlayered class overrides `.clay-button` padding and `--clay-color` cleanly without `!important`.
- `audit.spec.ts` passes with 0 axe WCAG 2.2 AA violations and 0 forced-colors regressions.

---

## 4. Milestone 3 (M3): Broad Theme Architecture — Neutral Palettes, Finishes, Density, Scale Tokens & Compat CSS

### Goal

Make Claymo adaptable to enterprise SaaS, fintech, consumer mobile, and white-label brands—not just vibrant pastel apps—while preserving strict automated contrast guarantees.

### Architectural Design

#### 3.1 Neutral & Editorial Palettes

Add 4 curated palettes to `packages/core/css/tokens.css` and `packages/core/reference/theme.json`:

| `data-palette` | Label          | Aesthetic Direction                                                                      | Tier        |
| -------------- | -------------- | ---------------------------------------------------------------------------------------- | ----------- |
| `stone`        | Warm Porcelain | Warm alabaster / clay taupe surfaces, terracotta-amber primary, charcoal-umber dark mode | `neutral`   |
| `slate`        | Studio Slate   | Crisp cool gray-blue clay, indigo primary, obsidian dark mode                            | `neutral`   |
| `sage`         | Matcha Sage    | Soft botanical sage clay, forest-emerald primary, warm sand secondary                    | `chromatic` |
| `mono`         | Monochrome     | High-contrast ink-on-porcelain light, pure graphite dark, ultra-accessible               | `neutral`   |

Update `packages/core/src/theme.test.ts` and `apps/playground/src/studio/color.ts`:

- Tag palettes with `tier: "chromatic" | "neutral"` in `theme.json`.
- Chromatic palettes keep the existing rule (`page chroma <= 0.015`, `surface chroma >= 0.06`, `4x` ratio, `ΔE >= 0.08`).
- Neutral palettes enforce clean separation (`surface chroma <= 0.035`, `ΔE(page, surface) >= 0.045` light / `>= 0.06` dark) so cards still pop crisply off the page.
- **Both tiers** enforce `>= 4.5:1` for `ink`, `ink-muted`, `*-ink`, and `*-on` on fill, and `>= 3:1` for `edge` and `focus`.

#### 3.2 Material Finish (`data-finish`) & Density (`data-density`) Axes

Just like `data-motion` and `data-palette`, both work on `<html>`, any container, or (where appropriate) layout surfaces:

- **`data-finish="clay | soft | flat"`** (default `clay`):

  ```css
  :root {
    --clay-depth-scale: 1;
    --clay-outer-scale: 1;
    --clay-inset-scale: 1;
  }
  [data-finish="soft"] {
    --clay-depth-scale: 0.6;
    --clay-outer-scale: 0.65;
    --clay-inset-scale: 0.7;
  }
  [data-finish="flat"] {
    --clay-depth-scale: 0;
    --clay-outer-scale: 0;
    --clay-inset-scale: 0;
  }
  ```

  In `material.css`, compute `--clay-d-eff: calc(var(--clay-d) * var(--clay-depth-scale))` and add a crisp `1px solid var(--clay-edge)` fallback border automatically on `[data-finish="flat"]` surfaces so flat mode maintains strong hierarchy.

- **`data-density="comfortable | compact"`** (default `comfortable`):
  ```css
  :root {
    --clay-density: 1;
  }
  [data-density="compact"] {
    --clay-density: 0.85;
  }
  ```
  Controls spacing in `DataTable`, `List`, `Card`, `TextField`, `Button`, and `Menu` while preserving `>= 36px` desktop and `>= 44px` coarse-pointer touch targets (`@media (pointer: coarse)` clamps minimums).

#### 3.3 Public Design Token Scales & Responsive Typography

Expose semantic scale tokens in `packages/core/css/tokens.css` (aligned with `principles.json` 4px rhythm):

- Spacing: `--clay-space-1: 4px` through `--clay-space-12: 48px`.
- Radii: `--clay-radius-xs: 8px`, `--clay-radius-sm: 14px`, `--clay-radius-md: 22px`, `--clay-radius-lg: 32px`, `--clay-radius-pill: 999px`.
- Typography & measure: `--clay-font-display`, `--clay-font-mono` (introduced in `v0.5.0`), `--clay-content-width` (introduced in `v0.5.0`), responsive fluid heading scale (`--clay-text-xs` through `--clay-text-3xl` / heading clamp tokens), and optional `monospace` / fluid heading behavior on `Typography` (building on `tabular` from `v0.5.0`).
- Z-index layers: `--clay-z-sticky: 1100`, `--clay-z-tooltip: 1200`, `--clay-z-overlay: 1300`, `--clay-z-snackbar: 1400`, `--clay-z-popover: 1500` (used as fallback when top-layer `popover` is unavailable).

#### 3.4 Composition CSS Layout Layer + Thin Layout Primitives & `Toolbar`

Own common layout rhythm without shipping an atomic utility framework by layering **composition CSS classes first**, then **thin bridged components** over those exact classes:

- **CSS layer (`packages/core/css/components/layout.css`, inside `@layer claymo.components`)**:
  - `.clay-container` (`data-max-width="sm | md | lg | xl | prose"`, backed by `--clay-content-width`)
  - `.clay-stack` (vertical flex/grid stack, `data-gap="1..12"` mapped to `--clay-space-*`, `data-align`)
  - `.clay-row` (horizontal flex row, `data-wrap`, `data-gap="1..12"`, `data-align`, `data-justify`)
  - `.clay-grid` (responsive auto-fit grid, `data-gap="1..12"`, `--clay-grid-min`)
  - `.clay-toolbar` (`role="toolbar"` action bar with `data-wrap`, `data-gap`, consistent control sizing, distinct from connected `ButtonGroup` pills)
- **Thin primitives (`Container`, `Stack`, `Row`, `Grid`, `Toolbar`)**:
  - Pure recipe functions in `packages/core/src/layout.ts` (zero JS behavior) wrapped across all active bridges (`as` element prop supported so semantic tags stay clean; developers can also apply `.clay-stack` / `.clay-row` directly to `<form>`, `<section>`, `<nav>`, or `<ul>` without an extra wrapper `<div>`).

#### 3.5 Compatibility Stylesheet (`@claymo/core/claymo.compat.css`)

Add a build-time CSS generator script (`packages/core/scripts/build-compat-css.mjs`, zero runtime deps) invoked by `npm run build -w @claymo/core`:

- Compiles `light-dark(a, b)` declarations into `@media (prefers-color-scheme: dark)` + `:root[data-theme="light"]` / `:root[data-theme="dark"]` blocks.
- Pre-computes concrete light/dark `--clay-light`, `--clay-shade`, `--clay-drop` values for every palette & semantic role so relative `oklch(from ...)` is not required on iOS 15.4–17.4 or Android WebView 105–122.
- Exported as `"./claymo.compat.css": "./dist/claymo.compat.css"` in `packages/core/package.json`.

### File-by-File Change Map

- Create: `packages/core/scripts/build-compat-css.mjs`, `packages/core/src/compat-css.test.ts`.
- Modify: `packages/core/css/tokens.css`, `packages/core/css/material.css`, `packages/core/css/components/{surfaces,actions,display,input,overlays}.css`, `packages/core/reference/theme.json`, `packages/core/reference/index.js`, `packages/core/src/theme.test.ts`, `packages/core/package.json`, `apps/playground/src/studio/*`, `packages/mcp/src/server.js`, `docs/theming.md`.

### Verification Criteria

- `npm test -w @claymo/core` passes all 10 palettes × 2 modes (both chromatic and neutral rules + `*-on` contrast).
- `compat-css.test.ts` confirms `dist/claymo.compat.css` contains zero `light-dark(` and zero `oklch(from` expressions while declaring every token for both themes and all palettes.
- Theme Studio (`/theme/`) supports all new palettes and previews `data-finish` + `data-density`.

---

## 5. Milestone 4 (M4): Universal Platform Bridges — Lit Web Components (`@claymo/elements`) & Framework Bridges (`@claymo/react`, Astro, Svelte, Solid)

### Goal

Give Claymo true cross-framework and cross-platform reach so any TypeScript, React, Vue, Angular, Ionic/Capacitor, Tauri, Electron, or MPA app can adopt Claymo natively with full IDE types and MCP support—combining a **Lit-powered Web Components library (`@claymo/elements`)** with first-class **framework bridges** (`@claymo/astro`, `@claymo/svelte`, `@claymo/solid`, and `@claymo/react`).

### Architectural Design

#### 4.1 `@claymo/elements` — Lit Light-DOM Web Components

- **Why Lit + Light DOM (not Shadow DOM)?**
  1. **Lit (`lit`)** provides reactive property/attribute reflection, clean declarative templates (`html`), lifecycle hooks, `@lit-labs/ssr` support, and mature Custom Elements Manifest (`@custom-elements-manifest/analyzer`) tooling while `@claymo/core` itself remains zero-dependency.
  2. **Light DOM (`createRenderRoot() { return this; }`)** preserves Claymo's core strengths:
     - Single global `@claymo/core/claymo.css` stylesheet styles every element with zero style duplication or `::part()` boilerplate.
     - Native `<form>` submission, validation, `label[for]`, and `afterFormReset` work natively across all browsers and Capacitor WebViews without `ElementInternals` quirks.
     - Palette/theme/motion/finish/density inheritance (`data-palette`, `data-theme`, `data-motion`, `data-finish`, `data-density`) cascades naturally.
     - Zero FOUC on SSR/MPA: server HTML can render `<clay-button>` / `<clay-calendar>` directly and hydrate/upgrade cleanly.
- **Implementation pattern**:
  - Shared `ClayLitElement` base class extending `LitElement` with `createRenderRoot() { return this; }` and typed helpers mapping Lit reactive properties/attributes to `@claymo/core` recipes.
  - For simple recipe components (`Button`, `Card`, `Chip`, `Alert`, `Badge`, `Paper`, `Typography`, `Container`, `Stack`, `Row`, `Grid`), renders semantic markup from `@claymo/core` recipes via Lit templates (or syncs host attributes/classes cleanly with slotted light-DOM children).
  - For `ViewController<Options>` components (`Calendar`, `DatePicker`, `EventCalendar`, `SlotPicker`, `DataTable`, `Menu`, `Autocomplete`, `Select`, `Dialog`, `Drawer`, `Tabs`), delegates directly to `@claymo/core/behavior/*` `attach*` in `firstUpdated` / `updated` and tears down in `disconnectedCallback`.
  - Exports:
    - `@claymo/elements` — Lit element classes + `defineAll()` registration helper.
    - `@claymo/elements/define` — side-effect auto-registration of all `<clay-*>` tags.
    - `@claymo/elements/<component>` — per-component tree-shakeable entrypoints (e.g. `@claymo/elements/button`, `@claymo/elements/date-picker`).
    - `@claymo/elements/custom-elements.json` — Custom Elements Manifest (CEM) for VS Code, WebStorm, Storybook, Vue, and Angular IDE completions.
    - TypeScript JSX/template augmentation files for Vue (`@claymo/elements/vue`), Preact, and vanilla DOM (`HTMLElementTagNameMap`).

#### 4.2 Framework Bridges (`@claymo/react` alongside Astro, Svelte 5, and Solid 2)

Native framework bridges remain first-class alongside `@claymo/elements` so framework-idiomatic slots/snippets, SSR, RSC, and reactive bindings (`bind:value`, `bind:control`, refs) stay zero-friction:

- **Structure**: Mirror `packages/solid/src/` (grouped modules: `actions.tsx`, `calendar.tsx`, `data-table.tsx`, `inputs.tsx`, `menu.tsx`, `overlays.tsx`, `surfaces.tsx`, `shared.ts`, `index.ts`).
- **React idioms while honoring Claymo contracts**:
  - One-way controlled + `default*` uncontrolled state via a small `useControllableState` helper.
  - `ViewController<Options>` wrapper (`<CoreView />`) using `useEffect` + `useRef` + `dangerouslySetInnerHTML` for SSR hydration of `Calendar`, `DatePicker`, `EventCalendar`, `SlotPicker` (identical to `packages/solid/src/calendar.tsx`).
  - Full `React.Ref` forwarding (React 19 `ref` prop + React 18 compatibility), `"use client"` directive only on interactive modules so React Server Components (`Next.js` App Router) render static surfaces (`Card`, `Paper`, `Typography`, `Alert`, `Badge`, `Divider`, `Table`) as pure Server Components!
  - Add `react` compiler target (`@vitejs/plugin-react` / `unplugin-icons` `compiler: "jsx"`) to `packages/iconify/src/vite.js`.

#### 4.3 Contract, Reference, MCP & Packaging Upgrades

- **Reference & Contract Checker**:
  - Add `"react"` and `"elements"` to `frameworks` in `packages/core/reference/index.js`.
  - Add `packages/core/reference/react/*.js` and `packages/core/reference/elements/*.js` (or shared JSX metadata between `solid` and `react` to avoid redundant prop docs while keeping framework-specific event/slot examples).
  - Extend `scripts/check-contracts.mjs` to type-check `@claymo/react` (TSX) and `@claymo/elements` (`HTMLElementTagNameMap` + property/attribute types) alongside Astro, Svelte, and Solid.
- **MCP Server (`packages/mcp`)**:
  - Update `packages/mcp/src/project.js` auto-detection for `react`, `next`, `vue`, `@angular/core`, `@capacitor/core`, and plain Vite/TS projects.
  - Update `packages/mcp/src/review.js` and `packages/mcp/src/markup.js` to lint React JSX (`className` -> `class` mapping rule updated per framework) and `<clay-*>` Custom Elements.
- **Peer Dependency Hygiene**:
  - Loosen `@claymo/svelte` `peerDependencies.svelte` from `^5.57.0` to `^5.0.0` (verify against minimum Svelte 5 runes APIs used).
  - Move `unplugin-icons` and `magic-string` in `@claymo/iconify` to optional/peer dependencies (or split `@claymo/iconify/vite` build plugin docs) so runtime-only icon pairing in Capacitor/client bundles pulls zero bundler dependencies.
  - Document Solid 2 vs Solid 1 policy clearly (or evaluate whether `@claymo/elements` serves Solid 1.x users cleanly without maintaining two Solid compilers).

### File-by-File Change Map

- Create packages: `packages/elements/` (`package.json`, `tsconfig.json`, `src/*`, `scripts/generate-cem.mjs`) and `packages/react/` (`package.json`, `tsconfig.json`, `build.mjs`, `src/*`).
- Create fixtures: `fixtures/packed-react/`, `fixtures/packed-elements-capacitor/` (minimal Vite + TypeScript + Capacitor config smoke test).
- Modify: `package.json` (workspaces + `prepare`), `packages/core/reference/index.js`, `packages/core/reference/index.d.ts`, `scripts/check-contracts.mjs`, `scripts/test-packed.mjs`, `packages/iconify/src/vite.js`, `packages/iconify/package.json`, `packages/svelte/package.json`, `packages/mcp/src/{project,markup,review,server}.js`, `docs/frameworks.md`.

### Verification Criteria

- `npm run check:contracts` validates all 5 bridges in lockstep (`astro`, `svelte`, `solid`, `react`, `elements`).
- `npm run test:packed` passes `publint --strict` on every package and installs/runs all 5 consumer fixtures including React SSR and Web Components in a vanilla Vite/Capacitor shell.

---

## 6. Milestone 5 (M5): Mobile & App-Shell Component Suite

### Goal

Ship the core mobile, PWA, and desktop app-shell components that give Claymo apps a sleek, modern, native-caliber experience.

### Components & Technical Designs

#### 5.1 `BottomNavigation` & `BottomNavigationAction`

- **Core (`packages/core/src/navigation.ts`, `packages/core/css/components/navigation.css`)**:
  - Semantic `<nav class="clay clay-bottom-nav" aria-label="...">` containing a list of `<a href>` (route mode) or `<button aria-pressed>` (view-switch mode) actions.
  - Props: `value?`, `defaultValue?`, `variant?: "docked" | "floating"` (`floating` renders a sleek detached pill bar raised above the home indicator with `--clay-safe-bottom`), `showLabels?: "always" | "selected" | "never"`, `translucent?: boolean`, `color?: Color`, `motion?: MotionPreset`.
  - Each action supports `label`, `value`, `href?`, `icon?` (integrated with `@claymo/iconify`), `badge?` / `badgeDot?`, `disabled?`.
  - Touch targets: `min-height: 56px`, active item uses a pressed clay pill indicator (`--clay-well`) or raised primary pill.

#### 5.2 `BottomSheet` (Gesture-Enabled Mobile Sheet)

- **Core (`packages/core/src/overlays.ts`, `packages/core/src/behavior/bottom-sheet.ts`, `packages/core/css/components/overlays.css`)**:
  - Built on native modal `<dialog class="clay clay-bottom-sheet">` with a visible clay grab handle (`.clay-bottom-sheet__handle`, `44px` hit target, accessible button cycling snap points for keyboard/switch users).
  - Props: `open?`, `snapPoints?: readonly number[]` (fractions of `dvh`, e.g. `[0.5, 0.9]`), `defaultSnap?: number`, `dismissible?: boolean`, `title?`, `motion?: MotionPreset`.
  - Pointer gesture controller (`attachBottomSheet`):
    - Tracks pointer drag on the handle (and on the body only when `scrollTop === 0` and dragging downward), setting `--clay-sheet-drag-y` directly via `transform: translateY(...)` for 60/120fps motion.
    - Velocity + distance threshold decides next snap point or fires `clay-request-close` (`reason: "swipe"`).
    - Triggers `triggerHaptic("light")` on snap-point lock-in.
    - Respects `prefers-reduced-motion: reduce` (instant snap without spring transition) and `visualViewport` height when virtual keyboard opens.

#### 5.3 `CommandPalette`

- **Core (`packages/core/src/command-palette.ts`, `packages/core/src/behavior/command-palette.ts`, `packages/core/css/components/command-palette.css`)**:
  - Promotes and generalizes `apps/playground/src/components/CommandPalette.astro` into a first-class Claymo component.
  - Uses `search.ts` (`rankMatches`, `highlightMatch`), `icons.ts` (`iconMarkup`), and `behavior/dialog.ts` (`showModal()`).
  - Props: `open?`, `items: readonly CommandItem[]` (`{ id, label, group?, keywords?, shortcut?, icon?, href?, disabled? }`), `placeholder?`, `emptyText?`, `shortcut?: string | false` (default `"mod+k"` — Cmd+K on macOS, Ctrl+K elsewhere), `onSelect`, `onClose`.
  - Full ARIA combobox + listbox inside `<dialog>`, roving `aria-activedescendant`, grouped headings, keyboard shortcut chips hidden on `@media (hover: none)`.

#### 5.4 `Popover` & `ContextMenu`

- **`Popover`** (`packages/core/src/popover.ts`, `packages/core/src/behavior/popover.ts`):
  - Public anchored surface over `behavior/popup-dialog.ts` for rich interactive content (filters, profile cards, mini-forms, color pickers) with `align`, `side`, `matchWidth`, `open`, `onClose`, `trapFocus`.
- **`ContextMenu`** (`packages/core/src/menu.ts`, `packages/core/src/behavior/menu.ts`):
  - Wraps a target area and opens the existing `attachMenu` popup at pointer coordinates on desktop `contextmenu` and after a `500ms` touch long-press on mobile (with `triggerHaptic("medium")` and touch-move cancellation).

#### 5.5 Responsive `AppBar` + `Navigation`

- **Core (`packages/core/src/navigation.ts`, `packages/core/src/behavior/navigation.ts`, `packages/core/css/components/navigation.css`)**:
  - Composes cleanly inside `AppBar` (`brand`, `Navigation`, and `actions` regions) with active route styling (`aria-current="page"` via `current` prop), keyboard navigation, and SSR progressive enhancement.
  - Supports responsive collapse (`collapse="auto" | "mobile" | "none"`): collapses into an accessible mobile `Drawer` / overflow `Menu` below breakpoints or when horizontal space runs out, without causing layout flash on server render.

### File-by-File Change Map

- Create: `packages/core/src/{navigation,command-palette,popover}.ts`, `packages/core/src/behavior/{bottom-sheet,command-palette,popover}.ts`, `packages/core/css/components/{navigation,command-palette}.css`, `packages/core/reference/{navigation,command-palette}.json` (+ per-bridge reference files), unit tests in `packages/core/src/*.test.ts`.
- Modify: `packages/core/src/locales.ts` & `locale.ts` (all 11 language packs for new strings: `"Search commands…"`, `"Drag handle"`, `"Resize sheet"`, etc.), `packages/core/css/claymo.css`, `packages/core/reference/{guidance,theme,index}.*`, all bridges (`astro`, `svelte`, `solid`, `react`, `elements`), `apps/playground/tests/`.

### Verification Criteria

- Unit tests for snap-point math, velocity dismissal, command fuzzy ranking, and shortcut matching.
- Playwright E2E tests including mobile touch drag simulation on `BottomSheet`, `Cmd/Ctrl+K` keyboard open/select/close on `CommandPalette`, and safe-area layout checks at `320×568` and `390×844`.

---

## 7. Milestone 6 (M6): High-Leverage Form & Feedback Upgrades

### Goal

Close the most common real-world application UI gaps with sleek, tactile clay primitives that remove boilerplate across forms and async feedback flows.

### Components & Upgrades

#### 6.1 `Toast` / `ToastRegion` (Queueable Notification System)

- **Core (`packages/core/src/toast.ts`, `packages/core/src/behavior/toast.ts`, `packages/core/css/components/overlays.css`)**:
  - Builds atop `Snackbar` styling and `popover="manual"` top-layer placement.
  - Pure queue state machine (`createToastStore`): FIFO/LIFO stacking (default `maxVisible: 3`), deduplication by `id`, `severity`, `action`, `duration`, and `promise(p, { loading, success, error })` helper.
  - Touch swipe-to-dismiss horizontally on `.clay-toast` with pointer tracking; accessible `aria-live="polite"` / `"assertive"` announcements.

#### 6.2 `SegmentedControl`

- **Core (`packages/core/src/segmented-control.ts`, `packages/core/src/behavior/segmented-control.ts`, `packages/core/css/components/actions.css`)**:
  - Native `<fieldset role="radiogroup">` with hidden `<input type="radio">` (form-submittable!) inside a clay well (`--clay-well`) and a raised clay pill thumb (`--clay-raised`) that slides smoothly between options using measured `offsetLeft`/`offsetWidth` (or CSS anchor/transform, instant under `prefers-reduced-motion`).
  - Props: `options: readonly SegmentedOption[]`, `value?`, `defaultValue?`, `name?`, `size?: Size`, `color?: Color`, `fullWidth?: boolean`, `disabled?: boolean`, `motion?: MotionPreset`.
  - Replaces manual `ButtonGroup` + `aria-pressed` patterns; update `guidance.json` so `find_components("segmented control")` recommends `SegmentedControl` first.

#### 6.3 `TextField` Ergonomics & `NumberInput`

- **Enhance `TextField` (`packages/core/src/input.ts`, `packages/core/src/behavior/input.ts`, `packages/core/css/components/input.css`)**:
  - `clearable?: boolean`: renders a 44px-hit-area clear icon button when non-empty, fires native `input` + `change`, restores focus.
  - `passwordToggle?: boolean` (default `true` or opt-in when `type="password"`): built-in show/hide eye button with localized `aria-label` (`"Show password"` / `"Hide password"` in all 11 locales) and `aria-pressed`.
  - `showCount?: boolean`: live character counter beside `helperText` when `maxlength` is set.
- **`NumberInput`** (`packages/core/src/number-input.ts`, `packages/core/src/behavior/number-input.ts`):
  - Clay well input (`inputmode="decimal"|"numeric"`) paired with tactile `-` / `+` stepper buttons, `min`, `max`, `step`, locale-aware `Intl.NumberFormat` formatting, keyboard `ArrowUp`/`ArrowDown`/`PageUp`/`PageDown`, and pointer hold-to-repeat with haptic tick.

#### 6.4 `OTPInput`

- **Core (`packages/core/src/otp-input.ts`, `packages/core/src/behavior/otp-input.ts`, `packages/core/css/components/input.css`)**:
  - Renders `length` (default `6`) individual clay well slots + one hidden native `<input name>` for form submission.
  - Full mobile SMS autofill (`autocomplete="one-time-code"`), multi-character paste distribution, numeric/alphanumeric pattern filtering, Backspace/ArrowLeft/ArrowRight navigation (RTL-aware), optional `masked`, `groupSize` (e.g. `3-3` visual gap), and `onComplete`.

#### 6.5 `FileUpload`

- **Core (`packages/core/src/file-upload.ts`, `packages/core/src/behavior/file-upload.ts`, `packages/core/css/components/input.css`)**:
  - Inset clay dropzone well wrapping a native `<input type="file">` (`accept`, `multiple`, `capture` for mobile camera in Capacitor/PWA).
  - Client-side `maxSize` and `maxFiles` validation with localized error messages, external `error` and `loading` upload feedback states, single-file replace/remove actions, drag-over clay elevation cue, and uploaded file list rendered with removable clay chips + optional `LinearProgress`. Network transport and storage remain outside the component.

#### 6.6 Selectable `Table` Rows

- **Core (`packages/core/src/display.ts`, `packages/core/src/behavior/display.ts`, `packages/core/css/components/display.css`)**:
  - Extends `Table` (not only `DataTable`) with `selectionMode?: "single" | "multiple"`, `selectedKeys` / `defaultSelectedKeys`, and `onSelectionChange` (`clay-selection-change`) for custom table markup.
  - Uses stable `data-row-key` attributes on `<tr>`, keyboard navigation and Space/Enter activation, selected/hovered/focused row states, and automatically ignores clicks originating from nested interactive controls (`a`, `button`, `input`, `select`, `textarea`, `summary`, `[data-clay-row-ignore]`).

### File-by-File Change Map

- Create: `packages/core/src/{toast,segmented-control,number-input,otp-input,file-upload}.ts`, `packages/core/src/behavior/{toast,segmented-control,number-input,otp-input,file-upload}.ts`, corresponding `.test.ts` files and reference entries.
- Modify: `packages/core/src/input.ts`, `packages/core/src/behavior/input.ts`, `packages/core/src/locale.ts`, `packages/core/src/locales.ts`, `packages/core/css/components/{input,actions,overlays}.css`, `packages/core/reference/{input,actions,overlays,guidance,theme}.*`, all bridges.

### Verification Criteria

- Unit tests for `createToastStore`, `OTPInput` paste/RTL navigation, `NumberInput` clamping/stepping, `FileUpload` MIME/size validation.
- Playwright tests verifying form submission and native `form.reset()` on `SegmentedControl`, `NumberInput`, `OTPInput`, and `TextField clearable`.

---

## 8. Milestone 7 (M7): Application Completeness, Real-Device E2E & v1.0 Release Gate

### Goal

Complete the component catalog for full-featured web and mobile apps, close remaining Playwright/a11y testing blind spots, and validate v1.0 readiness across every bridge and target platform.

### Components & Enhancements

1. **`TimePicker` & `DateTimePicker`** (`packages/core/src/time-picker.ts`, `packages/core/src/behavior/time-picker.ts`):
   - Completes the `Dates` suite alongside `Calendar`, `DatePicker`, `EventCalendar`, and `SlotPicker`.
   - Pure ISO time strings (`"HH:mm"` / `"YYYY-MM-DDTHH:mm"`), locale-aware 12h/24h formatting & typed parsing, configurable `step` (e.g. 15 min), `minTime`/`maxTime`, scrollable clay time column popup.
2. **Two-Thumb Range `Slider`** (`packages/core/src/input.ts`, `packages/core/src/behavior/input.ts`, `packages/core/css/components/input.css`):
   - Extends `Slider` `value` / `defaultValue` to accept `[number, number]` with two native `<input type="range">` controls (dual keyboard focus stops, non-crossing clamp, filled clay track segment between thumbs, dual value bubbles).
3. **`Breadcrumbs`** (`packages/core/src/navigation.ts`, `packages/core/css/components/navigation.css`):
   - Semantic `<nav aria-label="Breadcrumb"><ol>`, `maxItems` collapse pill (expanding on click), custom separator, `aria-current="page"` on final item, horizontal truncation at 320px.
4. **`Pagination`** (`packages/core/src/navigation.ts`, `packages/core/css/components/navigation.css`):
   - Standalone pagination bar extracted cleanly so `DataTable` and arbitrary lists/feeds share one accessible pagination recipe (`count`, `page`, `siblingCount`, `boundaryCount`, `showFirstButton`, `showLastButton`, `showJump`, RTL mirrored prev/next icons).
   - Supports both **server-rendered link navigation (`href={(page) => url}` / works without JavaScript)** and controlled interactive state; as an independent leaf component, may be pulled forward ahead of M7 after M3 tokens land.
5. **`Stepper`** (`packages/core/src/navigation.ts`, `packages/core/css/components/navigation.css`):
   - Horizontal/vertical multi-step progress indicator (`steps`, `activeStep`, `orientation`, `interactive`, `completed`/`error` states with non-color icon cues).
6. **`AvatarGroup`** (`packages/core/src/display.ts`, `packages/core/css/components/display.css`):
   - Overlapping stack of `Avatar`s separated by page-color rings (`box-shadow: 0 0 0 2px var(--clay-page)`), `max` overflow counter pill (`+N`), RTL-safe overlap direction.
7. **`EmptyState`** (`packages/core/src/display.ts`, `packages/core/css/components/display.css`):
   - Codifies Principle #7 (`empty-loading-error`) into a clean centered clay surface/region with optional icon/illustration slot, heading, short description, and primary/secondary action slot.

### E2E & v1.0 Release Gate Hardening

- **Expand `apps/playground/tests/audit.spec.ts`**:
  - Run RTL, alternate palettes (including neutral `stone`/`slate`), desktop/tablet viewports, and `forcedColors: "active"` across **all** bridges (not Astro-only).
  - Add a non-reduced-motion test project (`reducedMotion: "no-preference"`) verifying transitions/animations finish cleanly with no layout thrash or stuck opacity.
- **Add `apps/playground/tests/mobile.spec.ts`** (running on `iphone` and `pixel` Playwright projects):
  - Real `.tap()` interactions verifying zero sticky hover states.
  - Swipe-to-dismiss on `BottomSheet` and `Toast`.
  - Virtual keyboard viewport-height shrink simulation verifying `Popup`, `DatePicker`, and `BottomSheet` stay fully visible inside `visualViewport`.
  - Safe-area inset CSS variable injection test verifying `AppBar`, `BottomNavigation`, `Drawer`, and `Snackbar` offset cleanly.
- **Capacitor & Multi-Framework Packed Verification (`scripts/test-packed.mjs`)**:
  - Add `fixtures/packed-react` and `fixtures/packed-elements-capacitor` (verifying `claymo.css`, `claymo.compat.css`, `@claymo/elements`, and `setPlatformAdapter` + `dismissTopOverlay` bundle cleanly with Vite for Capacitor builds).
- **v1.0 Release Checklist**:
  - `npm run check:contracts` (0 discrepancies across all bridges).
  - `ASTRO_TELEMETRY_DISABLED=1 npm run check` (0 errors, 0 warnings).
  - `npm test` (100% pass across core, iconify, mcp, astro, playground scripts).
  - `npm run test:e2e` (Chromium, Firefox, WebKit, iPhone, Pixel).
  - `npm run test:packed` (`publint --strict` + fresh tarball install across all fixtures).
  - Manual screen-reader pass (VoiceOver iOS/macOS, NVDA/Chrome) and physical iOS + Android Capacitor WebView smoke test.

---

## 9. Agent Implementation Guidelines

When picking up work from this roadmap:

1. **Check the Status Tracker above** and start with the earliest incomplete milestone unless the user explicitly scopes a later component.
2. **Ship vertical slices**: within a milestone, land one cohesive capability (e.g., M1.1 Safe Areas, or M5.1 `BottomNavigation`) completely across core, CSS, all active bridges, reference JSON, `guidance.json`, locales, tests, and playground examples before starting the next slice.
3. **Never break lockstep**: any new component or prop must pass `npm run check:contracts` and `npm test -w @claymo/mcp` before finishing.
4. **Update the Status Tracker** in this file as milestones move from `Planned` -> `In Progress` -> `Done`.
