import type Icons from "unplugin-icons/vite";

type IconsOptions = NonNullable<Parameters<typeof Icons>[0]>;
type IconsPlugin = Exclude<ReturnType<typeof Icons>, readonly unknown[]>;

export interface ClaymoIconsOptions extends Omit<
  IconsOptions,
  "compiler" | "jsx" | "webComponents"
> {
  /** Which kind of component the icons become. Add one plugin per framework in a mixed project. */
  framework: "astro" | "svelte" | "solid";
}

/**
 * Vite plugin for `import Rocket from "~icons/lucide/rocket"`: any Iconify icon as a component, 1em
 * in size, with class `clay-icon` and `aria-hidden="true"`. Install the set you import from, e.g.
 * `npm install -D @iconify-json/lucide`. The other options are those of unplugin-icons.
 *
 * For Svelte it also lets a `Button` with plain text choose its icon, so the preprocessor from
 * `@claymo/iconify/svelte` is not needed.
 */
export function claymoIcons(options: ClaymoIconsOptions): IconsPlugin;
