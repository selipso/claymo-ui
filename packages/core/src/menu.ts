import type { IconProp } from "./icons.ts";
import type { Color, Size } from "./types.ts";

export interface MenuItem {
  label: string;
  /** Passed to the select handler; the label when omitted. */
  value?: string;
  /** Makes the row a link. */
  href?: string;
  /** Second line, or a keyboard shortcut to show at the end of the row. */
  description?: string;
  shortcut?: string;
  /** A word or icon name for the resolver (default: the label), icon data, or `false` for none. */
  icon?: IconProp;
  disabled?: boolean;
  /** Colored as an error. Put it last, after a divider, and confirm before doing it. */
  destructive?: boolean;
  /** Draws a divider above the row. */
  divider?: boolean;
}

export interface MenuOptions {
  /** Text of the button; with `iconOnly` it is the accessible name instead. */
  label: string;
  items: readonly MenuItem[];
  /** Show a "more" button with no visible text, for table rows and card headers. */
  iconOnly?: boolean;
  /** Edge of the button the menu lines up with. */
  align?: "start" | "end";
  variant?: "contained" | "outlined" | "text";
  color?: Color;
  size?: Size;
  disabled?: boolean;
}

export const menuDefaults = {
  align: "start",
  variant: "outlined",
  color: "primary",
  size: "medium",
} as const;

export const menuItemValue = (item: MenuItem): string => item.value ?? item.label;

/** Paths for `actionIconAttrs`: the button's chevron and the icon-only "more" dots. */
export const menuIcons = {
  chevron: "m6 9 6 6 6-6",
  more: "M12 5.01V5m0 7.01V12m0 7.01V19",
} as const;
