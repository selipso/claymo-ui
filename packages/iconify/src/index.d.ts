import type { IconData } from "@claymo/core";

export type { IconData };

export interface IconConcept {
  /** Stable name, valid as a component's `icon` prop: `icon="add-to-cart"`. */
  name: string;
  /** Iconify name of its symbol: `lucide:shopping-cart-plus`. */
  icon: string;
  /** English words and phrases that mean it, besides the name. */
  words: readonly string[];
}

/** Words of one language, each with the concept or icon name it stands for, or `false` for none. */
export type IconWords = Record<string, string | false>;

export interface EnableIconsOptions {
  /** Extra icons, as for `addIcons`. */
  icons?: Record<string, IconData>;
  /** Extra words by locale, as for `defineIconWords`: `{ en: { shipment: "delivery" } }`. */
  words?: Record<string, IconWords>;
  /**
   * The languages your labels are written in, for a site with several: `["en", "de"]`. Omitted, only
   * the language set with `setLocale` counts, or all of them while that is English.
   */
  locales?: readonly string[];
}

/**
 * The icon for a concept name, a word or short label in any supported language, or an icon name
 * (`lucide:trash`, or one added with `addIcons`). Undefined when the text is unknown or ambiguous.
 */
export function resolveIcon(text: string): IconData | undefined;

/** The concept a label stands for: "Save changes" is `save`. A custom word returns its target. */
export function iconConcept(text: string): string | undefined;

/** Registers `resolveIcon` with Claymo, so labels show their icon. Run it on server and client. */
export function enableIcons(options?: EnableIconsOptions): void;

/**
 * Adds or changes words of a language: `defineIconWords("en", { shipment: "delivery" })`. `false`
 * keeps a label without an icon. Throws a RangeError when a target is not a concept or an icon.
 */
export function defineIconWords(locale: string, words: IconWords): void;

/** Adds icons under your own names (`acme:logo`), or replaces one of Claymo's (`lucide:trash`). */
export function addIcons(icons: Record<string, IconData>): void;

/** Concepts matching a query in any language, best first. `limit` defaults to 10. */
export function searchIcons(query: string, limit?: number): IconConcept[];

/** Every concept with its symbol and English words. */
export function iconConcepts(): readonly IconConcept[];
