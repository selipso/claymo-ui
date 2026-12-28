/**
 * One tree drives everything in the workbench: the Svelte and Solid previews render it, and the
 * code generator prints it for all three frameworks. Props and slots use the Svelte names.
 */
export interface UiNode {
  /** A component name (`Button`) or an HTML tag (`p`). */
  tag: string;
  props?: Record<string, unknown>;
  children?: (UiNode | string)[];
  slots?: Record<string, (UiNode | string)[]>;
}

export type Content = readonly (UiNode | string)[];

/** Messages between the workbench and its preview frame. */
export interface PreviewUpdate {
  claymoTree: UiNode;
}
export interface PreviewEvent {
  claymoPreview: "ready" | "closed";
}

/** Callback props travel as this marker: functions cannot cross a frame boundary. */
export const HANDLER = "claymo:handler";

/** Svelte names of every slot the sample trees use. */
export const slotNames = [
  "summary",
  "control",
  "action",
  "actions",
  "avatar",
  "panels",
  "startIcon",
  "secondaryAction",
] as const;

export const isComponent = (tag: string) => /^[A-Z]/.test(tag);
