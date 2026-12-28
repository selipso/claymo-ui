// Every reference example, on every kind of screen: no accessibility violations (axe, WCAG 2.2 AA),
// no sideways scrolling, nothing broken by dark mode, right-to-left text or high contrast.
import { AxeBuilder } from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { frameworks, getComponent, listComponents, type Framework } from "@claymo/core/reference";
import { exampleSlug } from "../src/lib/nav";

const urls = (framework: Framework) =>
  listComponents(framework).flatMap((name) =>
    getComponent(framework, name).examples.map(
      (_, index) => `/examples/${framework}/${exampleSlug(name, index)}/`,
    ),
  );

interface Profile {
  name: string;
  width: number;
  height: number;
  scheme: "light" | "dark";
  palette?: string;
  rtl?: boolean;
  forced?: boolean;
  frameworks: readonly Framework[];
}

const profiles: Profile[] = [
  { name: "small phone", width: 320, height: 568, scheme: "light", frameworks },
  { name: "phone, dark", width: 390, height: 844, scheme: "dark", frameworks },
  {
    name: "phone, rtl",
    width: 390,
    height: 844,
    scheme: "light",
    rtl: true,
    palette: "orbit",
    frameworks: ["astro"],
  },
  {
    name: "tablet, reef",
    width: 820,
    height: 1180,
    scheme: "light",
    palette: "reef",
    frameworks: ["astro"],
  },
  {
    name: "tablet, sorbet dark",
    width: 820,
    height: 1180,
    scheme: "dark",
    palette: "sorbet",
    frameworks: ["astro"],
  },
  {
    name: "desktop, atelier",
    width: 1440,
    height: 900,
    scheme: "light",
    palette: "atelier",
    frameworks: ["astro"],
  },
  {
    name: "desktop, canopy dark",
    width: 1440,
    height: 900,
    scheme: "dark",
    palette: "canopy",
    frameworks: ["astro"],
  },
  {
    name: "high contrast",
    width: 1280,
    height: 800,
    scheme: "dark",
    forced: true,
    frameworks: ["astro"],
  },
];

/** How far the page scrolls sideways, and what sticks out. */
const overflow = (page: Page) =>
  page.evaluate(() => {
    const { clientWidth, scrollWidth } = document.documentElement;
    if (scrollWidth <= clientWidth) return "";
    const wide = [...document.body.querySelectorAll("*")].filter((element) => {
      const box = element.getBoundingClientRect();
      return box.width > 0 && (box.right > clientWidth + 1 || box.left < -1);
    });
    return `+${scrollWidth - clientWidth}px: ${wide
      .slice(0, 3)
      .map((e) => e.getAttribute("class") ?? e.tagName)
      .join(" > ")}`;
  });

for (const profile of profiles) {
  for (const framework of profile.frameworks) {
    test(`${framework} examples: ${profile.name}`, async ({ browser, browserName }) => {
      test.setTimeout(300_000);
      // axe and forced colors only need one engine; layout is checked in all three.
      const audit = browserName === "chromium";
      test.skip(!audit && (framework !== "astro" || !!profile.forced || profile.width > 1000));
      const context = await browser.newContext({
        viewport: { width: profile.width, height: profile.height },
        colorScheme: profile.scheme,
        forcedColors: profile.forced ? "active" : "none",
        reducedMotion: "reduce",
        baseURL: "http://localhost:4331",
      });
      await context.addInitScript(
        ({ palette, rtl }) => {
          if (palette) localStorage.setItem("clay-palette", palette);
          if (rtl)
            document.addEventListener(
              "DOMContentLoaded",
              () => (document.documentElement.dir = "rtl"),
            );
        },
        { palette: profile.palette, rtl: profile.rtl },
      );
      const page = await context.newPage();
      const problems: string[] = [];
      page.on("pageerror", (error) => problems.push(`${page.url()} ${error.message}`));
      for (const url of urls(framework)) {
        await page.goto(url);
        if (framework === "svelte") await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
        if (framework === "solid")
          await expect(page.locator("[data-solid-example] > *").first()).toBeAttached();
        const wide = await overflow(page);
        if (wide) problems.push(`${url} scrolls sideways ${wide}`);
        if (!audit) continue;
        const { violations } = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          // In forced colors the browser picks the text color; axe reads the one it replaced.
          .disableRules(profile.forced ? ["color-contrast"] : [])
          .analyze();
        for (const { id, nodes } of violations)
          problems.push(
            `${url} ${id}: ${nodes.map((n) => `${n.target.join(" ")} (${n.any[0]?.message ?? ""})`).join("; ")}`,
          );
      }
      await context.close();
      expect(problems).toEqual([]);
    });
  }
}
