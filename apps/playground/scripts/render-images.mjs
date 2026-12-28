// Draws public/og.png from the live landing page and the PNG icons from favicon.svg. Run it with a
// playground server up, and commit the result: `node scripts/render-images.mjs [base URL]`.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:4321";
const output = (name) => fileURLToPath(new URL(`../public/${name}`, import.meta.url));

const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    colorScheme: "light",
    reducedMotion: "reduce",
  });
  await page.goto(base, { waitUntil: "networkidle" });
  // The hero as it is, cropped for a card: headline and scene, without navigation and buttons.
  await page.addStyleTag({
    content: `
      .top, .hero__say, .hero__picker { display: none !important; }
      main { max-width: none !important; padding-inline: 56px !important; }
      .hero { display: block !important; padding-block: 40px 28px !important; }
      .hero h1 { max-width: 13em; font-size: 82px !important; }
    `,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: output("og.png") });

  const svg = readFileSync(output("favicon.svg"), "utf8");
  for (const [name, size] of [
    ["icon-192.png", 192],
    ["icon-512.png", 512],
    ["apple-touch-icon.png", 180],
  ]) {
    const icon = await browser.newPage({ viewport: { width: size, height: size } });
    // iOS fills transparent corners with black, so its icon gets the page color behind the shape.
    const background = name.startsWith("apple") ? "#f2faf9" : "transparent";
    await icon.setContent(
      `<style>body{margin:0;background:${background}}svg{display:block;width:100vw}</style>${svg}`,
    );
    await icon.screenshot({ path: output(name), omitBackground: true });
  }
} finally {
  await browser.close();
}
