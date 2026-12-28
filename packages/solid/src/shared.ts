import { iconMarkup, type IconData, type IconProp } from "@claymo/core";
import type { JSX } from "@solidjs/web";
import { omit as omitKeys } from "solid-js";

/**
 * SVG for an `icon` prop that also takes JSX: words, icon names and icon data are resolved, any
 * other JSX is left for the component to render.
 */
export function resolveIcon(
  icon: JSX.Element | IconData | undefined,
  label?: string,
): string | undefined {
  const named =
    icon === undefined ||
    icon === false ||
    typeof icon === "string" ||
    (icon !== null && typeof icon === "object" && "body" in icon);
  return named ? iconMarkup(icon as IconProp | undefined, label) : undefined;
}

/** Keep forwarded DOM attributes reactive while consuming component-specific props. */
export function omit<P extends object, K extends keyof P>(props: P, keys: readonly K[]) {
  return omitKeys(props, ...keys);
}

/** Solid native handlers can be functions or [handler, boundData] tuples. */
export function callHandler<E extends Event, D>(
  handler: ((event: E) => void) | { 0: (data: D, event: E) => void; 1: D } | undefined,
  event: E,
) {
  if (typeof handler === "function") handler(event);
  else if (handler) handler[0](handler[1], event);
}
