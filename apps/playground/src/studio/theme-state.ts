import type { ModeTokens } from "./color";

export type StudioMode = "light" | "dark";
export type PaletteTokens = Record<StudioMode, ModeTokens>;

export interface StudioTheme {
  palette: string;
  /** Only the tokens that differ from the palette. */
  edits: Record<StudioMode, ModeTokens>;
}

export const studioModes: StudioMode[] = ["light", "dark"];

/** `?palette=reef&light=primary:a8283f` holds a whole theme: the palette and what was changed. */
export function writeTheme({ palette, edits }: StudioTheme, params: URLSearchParams): void {
  if (palette === "default") params.delete("palette");
  else params.set("palette", palette);
  for (const mode of studioModes) {
    const list = Object.entries(edits[mode]).map(([name, hex]) => `${name}:${hex.slice(1)}`);
    if (list.length) params.set(mode, list.join(","));
    else params.delete(mode);
  }
}

/** The page's address for this theme. It always names the palette, or the visitor's own would load. */
export function themeLink(theme: StudioTheme, page: string): string {
  const url = new URL(page);
  writeTheme(theme, url.searchParams);
  url.searchParams.set("palette", theme.palette);
  return url.href;
}

/** Unknown palettes, tokens and malformed colors are dropped. */
export function readTheme(
  params: URLSearchParams,
  palettes: Record<string, PaletteTokens>,
): StudioTheme {
  const wanted = params.get("palette") ?? "default";
  const palette = Object.hasOwn(palettes, wanted) ? wanted : "default";
  const read = (mode: StudioMode) =>
    Object.fromEntries(
      (params.get(mode) ?? "")
        .split(",")
        .map((entry) => entry.split(":"))
        .filter(
          ([name, hex]) =>
            Object.hasOwn(palettes[palette][mode], name) && /^[0-9a-f]{6}$/i.test(hex ?? ""),
        )
        .map(([name, hex]) => [name, `#${hex.toLowerCase()}`]),
    );
  return { palette, edits: { light: read("light"), dark: read("dark") } };
}

/** CSS to load after Claymo's stylesheet; empty while nothing was changed. */
export function themeCss({ palette, edits }: StudioTheme, base: PaletteTokens): string {
  const names = Object.keys(base.light).filter(
    (name) => edits.light[name] !== undefined || edits.dark[name] !== undefined,
  );
  if (!names.length) return "";
  const selector = palette === "default" ? ":root" : `:root[data-palette="${palette}"]`;
  const lines = names.map((name) => {
    const [light, dark] = studioModes.map((mode) => edits[mode][name] ?? base[mode][name]);
    return `  --clay-${name}: light-dark(${light}, ${dark});`;
  });
  return `${selector} {\n${lines.join("\n")}\n}\n`;
}

export function themePrompt(theme: StudioTheme, label: string, css: string): string {
  const setup = `Use the claymo MCP server. Set up this project with get_setup: palette "${theme.palette}" (${label}), mode "system".`;
  if (!css) return `${setup}\n`;
  return `${setup}\nThen load this CSS after Claymo's stylesheet, once for the whole app:\n\n${css}\nKeep these token values as they are; do not hard-code colors in components.\n`;
}
