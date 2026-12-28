export type Framework = "astro" | "svelte" | "solid";
export type Mode = "system" | "light" | "dark";
export const frameworks: readonly Framework[];
export const modes: readonly Mode[];
export const palettes: readonly string[];
export const motionPresets: readonly string[];
/** Sorted public component names for the selected bridge, not the MCP tool's name/purpose pairs. */
export function listComponents(framework: Framework): string[];

/** A complete, runnable file: imports of the components it renders, then the markup. */
export interface ComponentExample {
  title: string;
  source: string;
}

/** When to use a component, what to use instead, and what people get wrong. */
export interface ComponentGuidance {
  category: string;
  useWhen: string[];
  avoidWhen: { when: string; use: string }[];
  pitfalls: string[];
  related: string[];
  keywords: string[];
}

export interface ComponentReference {
  framework: Framework;
  name: string;
  purpose: string;
  package: string;
  stylesheet: string;
  props: {
    type: "object";
    properties: Record<string, Record<string, unknown>>;
    required: string[];
  };
  content: string[];
  events: string[];
  guidance: ComponentGuidance;
  /** At least one; the first is the most common use. */
  examples: ComponentExample[];
}
export function getComponent(framework: Framework, name: string): ComponentReference;

/** Every prop on one line each: `size?: 'small' | 'medium' = 'medium'`. */
export function propSignatures(reference: Pick<ComponentReference, "props">): string[];
/**
 * One component as Markdown, for one framework or several; props they share are listed once.
 * `level` is the heading depth of the title (default 1).
 */
export function componentMarkdown(
  references: [ComponentReference, ...ComponentReference[]],
  level?: number,
): string;

export interface ComponentMatch {
  name: string;
  category: string;
  /** The use that fits the query best. */
  why: string;
  /** Its name or keywords that the query hit; empty when only its description mentions a word. */
  matched: string[];
}
/** Components for a described need, best first. Not every word has to match. */
export function searchComponents(
  framework: Framework,
  query: string,
  limit?: number,
): ComponentMatch[];

/** Rules for composing views, for people and coding agents. */
export const designPrinciples: { id: string; title: string; rule: string }[];

export interface RecipeSummary {
  name: string;
  title: string;
  purpose: string;
  components: string[];
  keywords: string[];
}
export interface Recipe extends RecipeSummary {
  framework: Framework;
  /** Path relative to the package's reference/recipes folder. */
  file: string;
  /** A complete file with its imports. */
  source: string;
}
/** Complete views built from several components. */
export function listRecipes(framework: Framework): RecipeSummary[];
export function searchRecipes(framework: Framework, query: string, limit?: number): RecipeSummary[];
export function getRecipe(framework: Framework, name: string): Recipe;

export interface ThemeColors {
  page: string;
  surface: string;
  ink: string;
  primary: string;
  secondary: string;
}
export interface ThemeChoice {
  palette: string;
  label: string;
  description: string;
  colors: { light: ThemeColors; dark: ThemeColors };
}
/** Palette entries only; modes, overrides and motion are exported separately via modes and theme. */
export function listThemes(): ThemeChoice[];

export interface Setup {
  framework: Framework;
  palette: string;
  mode: Mode;
  install: string;
  files: { path: string; content: string }[];
  usage: string;
  notes: string[];
}
export function getSetup(
  framework: Framework,
  palette?: string,
  mode?: Mode,
  svelteIslands?: boolean,
): Setup;

export const theme: {
  stylesheet: string;
  pageStylesheet: string;
  mode: { attribute: string; target: string; system: string };
  palette: { attribute: string; target: string; default: string };
  palettes: Record<string, { label: string; description: string }>;
  componentColor: string;
  motion: {
    attribute: string;
    class: string;
    target: string;
    default: string;
    reducedMotion: string;
    components: string[];
    presets: Record<string, { label: string; recommended: boolean; description: string }>;
    tokens: Record<string, string>;
  };
  icons: { package: string; components: string[]; default: string; wordless: string };
  overrides: { surface: string[]; brand: string; geometry: string[]; geometryTarget: string };
};
