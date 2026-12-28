import Icons from "unplugin-icons/vite";

/** What unplugin-icons compiles an icon to, and which importing files get the result. */
const targets = {
  astro: { compiler: "astro", importers: /\.astro$/, extension: ".astro" },
  svelte: { compiler: "svelte", importers: /\.svelte$/, extension: ".svelte" },
  // Its Solid compiler writes plain JSX, which @solidjs/vite-plugin compiles for Solid 2.
  solid: { compiler: "solid", importers: /\.[jt]sx$/, extension: ".tsx" },
};
const componentFile = /\.(?:astro|svelte|[jt]sx)$/;

/** @param {string} id */
const pathOf = (id) => /** @type {string} */ (id.split("?")[0]);

/** @type {typeof import("./vite.js").claymoIcons} */
export function claymoIcons({ framework, iconCustomizer, ...options }) {
  if (!Object.hasOwn(targets, framework))
    throw new RangeError(
      `claymoIcons: unknown framework "${framework}". Choose: ${Object.keys(targets).join(", ")}.`,
    );
  const { compiler, importers, extension } = targets[framework];
  const plugin = /** @type {any} */ (
    Icons({
      scale: 1,
      defaultClass: "clay-icon",
      ...options,
      compiler: /** @type {"astro" | "svelte" | "solid"} */ (compiler),
      async iconCustomizer(collection, icon, props) {
        // Decorative by default, like Claymo's own icons: the words beside it are its name.
        props["aria-hidden"] = "true";
        props.focusable = "false";
        await iconCustomizer?.(collection, icon, props);
      },
    })
  );

  // An Astro site with Svelte islands needs both compilers. Each plugin takes only the imports of its
  // own component files and the modules it named itself, so that several can run side by side.
  const { resolveId, load } = plugin;
  return {
    ...plugin,
    name: `@claymo/iconify:${framework}`,
    resolveId: {
      ...resolveId,
      /** @this {unknown} @param {string} id @param {string} [importer] @param {unknown[]} rest */
      handler(id, importer, ...rest) {
        const from = importer && pathOf(importer);
        if (from && componentFile.test(from) && !importers.test(from)) return null;
        return resolveId.handler.call(this, id, importer, ...rest);
      },
    },
    load: {
      ...load,
      /** @this {unknown} @param {string} id @param {unknown[]} rest */
      handler(id, ...rest) {
        const path = pathOf(id);
        if (componentFile.test(path) && !path.endsWith(extension)) return null;
        return load.handler.call(this, id, ...rest);
      },
    },
    ...(framework === "svelte" ? { transform: buttonIcons } : {}),
  };
}

/**
 * The preprocessor of `@claymo/iconify/svelte` as a transform. It needs no `preprocess` option, which
 * lives in svelte.config.js or in vite.config.js depending on the SvelteKit version.
 */
const buttonIcons = {
  // Before vite-plugin-svelte compiles the file, wherever this plugin stands in the list.
  order: "pre",
  filter: { id: /\.svelte$/ },
  /** @param {string} content @param {string} id */
  async handler(content, id) {
    // Vite before 6.3 ignores `filter`.
    if (!id.endsWith(".svelte")) return;
    // Loaded here because svelte is an optional peer, absent from Astro and Solid projects.
    const { claymoIcons: preprocessor } = await import("./svelte.js");
    return preprocessor().markup?.({ content, filename: id });
  },
};
