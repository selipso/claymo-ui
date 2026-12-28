import type { PreprocessorGroup } from "svelte/compiler";

/**
 * Svelte preprocessor that lets a `Button` with plain text choose its icon, as in Astro and Solid:
 * `<Button>Save</Button>` becomes `<Button icon="Save">Save</Button>`. A Svelte component cannot
 * read the text of its children, so this happens at build time. Buttons with an `icon`, a
 * `startIcon`, spread props or any markup inside stay as written.
 */
export function claymoIcons(): PreprocessorGroup;
