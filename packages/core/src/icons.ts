// The icon hook. Core ships no icon set: @claymo/iconify registers a resolver that turns a word
// ("Save", "Delete account", "correo") or an Iconify name into SVG. Server-safe: no DOM access.

/**
 * Iconify's icon shape: the SVG body and its view box size (24 by default). `body` is inserted as
 * markup, so it must come from your code or an icon set, never from user input.
 */
export interface IconData {
  body: string;
  width?: number;
  height?: number;
}

/** A word or icon name for the resolver, the icon itself, or `false` for no icon. */
export type IconProp = string | IconData | false;

export type IconResolver = (name: string) => IconData | undefined;

let resolver: IconResolver | undefined;

/** Registered once per app by @claymo/iconify; pass `undefined` to turn pairing off. */
export function setIconResolver(next: IconResolver | undefined): void {
  resolver = next;
}

/** True when a resolver is registered, so bridges can skip reading label text otherwise. */
export function hasIconResolver(): boolean {
  return resolver !== undefined;
}

/** Decorative by design: the word beside it is the accessible name. */
export function iconSvg({ body, width = 24, height = 24 }: IconData): string {
  return `<svg class="clay-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Number(width)} ${Number(height)}" width="1em" height="1em" aria-hidden="true" focusable="false">${body}</svg>`;
}

/**
 * SVG markup for a component's `icon` prop. Omitted, the component's own `label` is looked up, which
 * pairs an icon with each word; `false` opts out. Undefined when there is nothing to show.
 */
export function iconMarkup(icon: IconProp | undefined, label?: string): string | undefined {
  if (icon === false) return undefined;
  if (typeof icon === "object") return iconSvg(icon);
  const name = icon ?? label;
  const data = name ? resolver?.(name) : undefined;
  return data && iconSvg(data);
}

const fieldTypes = new Set(["email", "password", "search", "tel", "url"]);

/** Icon at the start of a text field: the `icon` prop, or the input type when it names a thing. */
export function fieldIconMarkup(
  icon: IconProp | undefined,
  type?: string | null | false,
): string | undefined {
  return iconMarkup(icon, type && fieldTypes.has(type) ? type : undefined);
}

/**
 * Icons for a list of labels, all or none: a menu where only some rows have an icon is harder to
 * scan than one without icons.
 */
export function iconMarkups(labels: readonly string[]): (string | undefined)[] {
  if (!resolver || labels.length === 0) return labels.map(() => undefined);
  const icons = labels.map((label) => iconMarkup(undefined, label));
  return icons.every(Boolean) ? icons : labels.map(() => undefined);
}
