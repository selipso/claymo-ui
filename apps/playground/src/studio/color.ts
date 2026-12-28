// WCAG contrast and OKLab, for the rules packages/core/src/theme.test.ts enforces on every palette.

type Triple = [number, number, number];

const toLinear = (value: number) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
const fromLinear = (value: number) =>
  value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055;

const linear = (hex: string): Triple =>
  [1, 3, 5].map((at) => toLinear(parseInt(hex.slice(at, at + 2), 16) / 255)) as Triple;

function oklab(hex: string): Triple {
  const [r, g, b] = linear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Hex for an OKLab color, or undefined when sRGB cannot show it. */
function toHex([L, a, b]: Triple): string | undefined {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  if (rgb.some((value) => value < -0.0005 || value > 1.0005)) return undefined;
  const pair = (value: number) =>
    Math.round(fromLinear(Math.min(1, Math.max(0, value))) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${rgb.map(pair).join("")}`;
}

function luminance(hex: string): number {
  const [r, g, b] = linear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(x: string, y: string): number {
  const [low, high] = [luminance(x), luminance(y)].sort((p, q) => p - q);
  return (high + 0.05) / (low + 0.05);
}

const chroma = (hex: string) => Math.hypot(oklab(hex)[1], oklab(hex)[2]);

function deltaE(x: string, y: string): number {
  const [a, b] = [oklab(x), oklab(y)];
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

/**
 * The nearest color of the same hue that reaches `min` against every background: lightness moves
 * in small steps, away from the backgrounds, and chroma gives way where sRGB runs out.
 */
export function fixContrast(hex: string, backgrounds: string[], min: number): string {
  const [L, a, b] = oklab(hex);
  const passes = (candidate: string) =>
    backgrounds.every((background) => contrast(candidate, background) >= min);
  for (let step = 0.005; step <= 1; step += 0.005) {
    for (const lightness of [L - step, L + step]) {
      if (lightness < 0 || lightness > 1) continue;
      for (let keep = 1; keep >= 0; keep -= 0.1) {
        const candidate = toHex([lightness, a * keep, b * keep]);
        if (!candidate) continue;
        if (passes(candidate)) return candidate;
        break;
      }
    }
  }
  return passes("#000000") ? "#000000" : passes("#ffffff") ? "#ffffff" : hex;
}

export type ModeTokens = Record<string, string>;

export interface Check {
  id: string;
  label: string;
  /** Measured value and the rule, as shown. */
  value: string;
  rule: string;
  pass: boolean;
  /** Contrast checks: the token to change, what it sits on, and the ratio it needs. */
  pair?: { token: string; on: string; min: number };
}

const statuses = ["primary", "secondary", "success", "error", "warning", "info"];

export function checkTheme(tokens: ModeTokens): Check[] {
  const { page, surface } = tokens;
  const [pageChroma, surfaceChroma] = [chroma(page), chroma(surface)];
  const distance = deltaE(page, surface);
  const pair = (token: string, on: string, min: number): Check => {
    const ratio = contrast(tokens[token], tokens[on]);
    return {
      id: `${token}/${on}`,
      label: `${token} on ${on}`,
      // Rounded down, so a value just under the limit never reads as if it met it.
      value: `${(Math.floor(ratio * 100) / 100).toFixed(2)}:1`,
      rule: `at least ${min}:1`,
      pass: ratio >= min,
      pair: { token, on, min },
    };
  };
  const inks = ["ink", "ink-muted", ...statuses.map((name) => `${name}-ink`)];
  return [
    ...inks.flatMap((ink) => [pair(ink, "page", 4.5), pair(ink, "surface", 4.5)]),
    ...["edge", "focus"].flatMap((line) => [pair(line, "page", 3), pair(line, "surface", 3)]),
    ...statuses.map((name) => pair(`${name}-on`, name, 4.5)),
    {
      id: "page-neutral",
      label: "page is near-neutral",
      value: `chroma ${pageChroma.toFixed(3)}`,
      rule: "at most 0.015",
      pass: pageChroma <= 0.015,
    },
    {
      id: "surface-color",
      label: "surface is colored clay",
      value: `chroma ${surfaceChroma.toFixed(3)}`,
      rule: "at least 0.060",
      pass: surfaceChroma >= 0.06,
    },
    {
      id: "surface-ratio",
      label: "surface has 4 times the page's chroma",
      value: `${(surfaceChroma / Math.max(pageChroma, 0.0001)).toFixed(1)} times`,
      rule: "at least 4 times",
      pass: surfaceChroma >= 4 * pageChroma,
    },
    {
      id: "surface-distance",
      label: "surface stands off the page",
      value: `ΔE ${distance.toFixed(3)}`,
      rule: "at least 0.080",
      pass: distance >= 0.08,
    },
  ];
}
