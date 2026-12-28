import tokensCss from "../../../../packages/core/css/tokens.css?raw";
import { palettes } from "@claymo/core/reference";
import type { PaletteTokens } from "./theme-state";

/** Every `--clay-*: light-dark(#hex, #hex)` color of one rule in tokens.css. */
function block(selector: string): PaletteTokens {
  const start = tokensCss.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`tokens.css has no ${selector} rule`);
  const body = tokensCss.slice(start, tokensCss.indexOf("}", start));
  const tokens: PaletteTokens = { light: {}, dark: {} };
  for (const [, name, light, dark] of body.matchAll(
    /--clay-([\w-]+):\s*light-dark\(\s*(#\w{6}),\s*(#\w{6})\s*\)/g,
  )) {
    tokens.light[name] = light;
    tokens.dark[name] = dark;
  }
  return tokens;
}

/** The shipped colors, read from the stylesheet itself. */
export const paletteTokens: Record<string, PaletteTokens> = Object.fromEntries(
  palettes.map((palette) => [
    palette,
    palette === "default" ? block(":root") : block(`[data-palette="${palette}"]`),
  ]),
);
