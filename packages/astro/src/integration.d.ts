import type { AstroIntegration } from "astro";

export interface ClaymoOptions {
  /**
   * Also inject `@claymo/core/page.css`: brand font, page colors and a focus ring on every element.
   * Turn off when Claymo is embedded in a page styled by something else. Default true.
   */
  pageStyles?: boolean;
  /**
   * Enable Svelte islands for `@claymo/svelte` by adding `@astrojs/svelte` (install `@astrojs/svelte`,
   * `svelte` and `@claymo/svelte` first). Skipped when the project already registers it. Default false.
   */
  svelte?: boolean;
  /**
   * Pair labels with icons: a "Save" button shows a disk, and `icon` takes a word or icon name. Also
   * enables `import Rocket from "~icons/lucide/rocket"` for any Iconify set you install. With Svelte
   * islands, both work in `.svelte` files too. Install `@claymo/iconify` first. Default false.
   */
  icons?: boolean;
  /**
   * Language of the strings Claymo writes itself ("Close", "No results found.") and of its dates, as
   * a BCP 47 tag such as `"de"` or `"pt-BR"`. Strings exist for English, `ar`, `de`, `es`, `fr`,
   * `it`, `ja`, `ko`, `nl`, `pt` and `zh`. Omitted, it is `i18n.defaultLocale`, or English. With
   * Astro's i18n routing, every language in `i18n.locales` is loaded and each page uses its own; in
   * the browser that is the `lang` of `<html>`.
   */
  locale?: string;
}

/**
 * Sets up Claymo in an Astro project: injects the stylesheet into every page and, optionally, icons
 * for labels, a language and Svelte islands. Use it once in `astro.config.mjs`:
 * `integrations: [claymo()]`.
 */
export default function claymo(options?: ClaymoOptions): AstroIntegration;
