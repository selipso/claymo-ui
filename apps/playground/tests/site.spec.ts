import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { frameworks, getComponent, listComponents, listRecipes } from "@claymo/core/reference";
import { componentHref, exampleSlug, guideHref, guides } from "../src/lib/nav";

const sidebar = (page: Page) => page.locator("[data-site-nav]");

/** The sidebar's Claymo dropdowns: a button that opens a list, with a hidden native select. */
const dropdown = (page: Page, name: string) => sidebar(page).getByRole("combobox", { name });

async function choose(page: Page, name: string, option: string) {
  await dropdown(page, name).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

/**
 * An example frame, scrolled into view as a visitor would: it loads only once it is near. Its load
 * event comes after its module scripts, so the example answers clicks from here on.
 */
async function example(page: Page, path: string) {
  const url = `/examples/${path}/`;
  const selector = `iframe[src="${url}"]`;
  await page.locator(selector).scrollIntoViewIfNeeded();
  const frame = await (await page.locator(selector).elementHandle())!.contentFrame();
  await frame!.waitForURL(`**${url}`);
  return page.frameLocator(selector);
}

/** Fails on WCAG A and AA violations, with the rule and the first elements in the message. */
async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    // Example frames are separate documents with their own audit.
    .exclude("iframe")
    .analyze();
  expect(
    violations.map(({ id, nodes }) => `${id}: ${nodes.slice(0, 4).map(({ target }) => target)}`),
  ).toEqual([]);
}

test("sidebar persists across navigation and follows the current page", async ({ page }) => {
  await page.goto("/docs/overview/");
  await expect(sidebar(page).getByRole("link", { name: "Overview", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await sidebar(page).evaluate((nav) => nav.setAttribute("data-test-marker", ""));

  await sidebar(page).getByRole("link", { name: "Theming" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Theming/);
  await expect(sidebar(page)).toHaveAttribute("data-test-marker", "");
  await expect(sidebar(page).getByRole("link", { name: "Theming" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(
    sidebar(page).getByRole("link", { name: "Overview", exact: true }),
  ).not.toHaveAttribute("aria-current");

  await sidebar(page).getByRole("link", { name: "Gallery" }).click();
  await expect(page.getByRole("heading", { name: "Component gallery" })).toBeVisible();
  await expect(sidebar(page)).toHaveAttribute("data-test-marker", "");
});

test("theme and motion choices apply across pages, reloads and example frames", async ({
  page,
}) => {
  await page.goto("/docs/overview/");
  await choose(page, "Palette", "Lunar Orbit");
  await choose(page, "Mode", "Dark");
  await choose(page, "Motion", "Lift");

  await sidebar(page).getByRole("link", { name: "Button", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Button");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(html).toHaveAttribute("data-palette", "orbit");
  await expect(html).toHaveAttribute("data-motion", "lift");
  const frame = await example(page, "astro/button-1");
  await expect(frame.locator("html")).toHaveAttribute("data-palette", "orbit");
  await expect(frame.locator("html")).toHaveAttribute("data-motion", "lift");

  // Example frames follow a change made after they loaded.
  await choose(page, "Mode", "Light");
  await expect(frame.locator("html")).toHaveAttribute("data-theme", "light");

  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(dropdown(page, "Palette")).toHaveText("Lunar Orbit");
  await expect(dropdown(page, "Motion")).toHaveText("Lift");

  // The default removes the attribute instead of storing a redundant preset.
  await choose(page, "Motion", "Subtle");
  await expect(html).not.toHaveAttribute("data-motion");
});

test("the app demo's Dark switch and the sidebar share one theme", async ({ page }) => {
  await page.goto("/demo/");
  // This Svelte island renders the switch before its browser handlers are attached.
  const hydratedDemo = page.locator("astro-island:not([ssr])");
  await hydratedDemo.getByRole("switch", { name: "Dark" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(dropdown(page, "Mode")).toHaveText("Dark");
});

test("system changes and changes from another tab keep the demo controls in sync", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/demo/");
  const dark = page.getByRole("switch", { name: "Dark" });
  await expect(dark).not.toBeChecked();
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(dark).toBeChecked();

  const settings = await context.newPage();
  await settings.goto("/docs/overview/");
  await choose(settings, "Mode", "Light");
  await choose(settings, "Palette", "Lunar Orbit");
  await expect(dark).not.toBeChecked();
  await expect(dropdown(page, "Mode")).toHaveText("Light");
  await expect(dropdown(page, "Palette")).toHaveText("Lunar Orbit");
});

test("every guide renders with links that stay inside the site", async ({ page }) => {
  for (const { slug, label } of guides) {
    await page.goto(guideHref(slug));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.locator("main a[href$='.md']"),
      `${label} links to a raw .md file`,
    ).toHaveCount(0);
  }
});

test("component pages run the Astro, Svelte and Solid examples live", async ({ page }) => {
  await page.goto("/components/tabs/");
  const astro = await example(page, "astro/tabs-1");
  await astro.getByRole("tab", { name: "Security" }).click();
  await expect(astro.locator("#account-selected")).toHaveText("security");

  await page.getByRole("tab", { name: "Svelte" }).click();
  const svelte = await example(page, "svelte/tabs-1");
  // The lazy iframe shows SSR markup before the island has attached its click handlers.
  await svelte.locator("astro-island:not([ssr])").getByRole("tab", { name: "Security" }).click();
  await expect(svelte.getByText("Selected tab: security. User changes: 1.")).toBeVisible();

  const frameworks = page.getByRole("tablist", { name: "Framework" });
  await frameworks.getByRole("tab", { name: "Svelte" }).press("ArrowRight");
  await expect(frameworks.getByRole("tab", { name: "Solid", selected: true })).toBeFocused();
  const panel = page.getByRole("tabpanel", { name: "Solid" });
  await expect(panel.locator("pre").first()).toContainText("export default function Example()");
  const solid = await example(page, "solid/tabs-1");
  await solid.getByRole("tab", { name: "Profile" }).press("ArrowRight");
  await expect(solid.getByRole("tab", { name: "Security", selected: true })).toBeFocused();
  await expect(solid.getByText("Review sign-in options.")).toBeVisible();
  await expect(solid.locator("output")).toHaveText("1");
  await solid.getByRole("tab", { name: "Profile" }).click();
  await solid.getByRole("button", { name: "Go to security" }).click();
  await expect(solid.getByRole("tab", { name: "Security", selected: true })).toBeVisible();
  await expect(solid.locator("output")).toHaveText("2");
});

test("the component overview links every component", async ({ page }) => {
  await page.goto("/components/");
  await expect(page.locator("main .component-list a")).toHaveCount(listComponents("solid").length);
});

test("every component reference page renders all three frameworks without unknown prop types", async ({
  page,
}) => {
  test.setTimeout(300_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const name of listComponents("astro")) {
    await page.goto(componentHref(name));
    await expect(page.getByRole("heading", { level: 1 }), name).toHaveText(name);
    const tabs = page.getByRole("tablist", { name: "Framework" });
    await expect(tabs.getByRole("tab"), name).toHaveCount(3);
    // Props table cells must never fall back to `unknown` for callbacks or union types.
    await expect(
      page.locator("table td code", { hasText: /^unknown(\[\])?$/ }),
      `${name} has an unknown prop type`,
    ).toHaveCount(0);
    // Let the workbench hydrate: leaving earlier cancels its imports, and hides real errors.
    await page.waitForLoadState("networkidle");
    expect(errors, name).toEqual([]);
  }
});

test("every generated Astro, Svelte, and Solid example page renders without runtime errors", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  for (const framework of frameworks) {
    for (const name of listComponents(framework)) {
      const { examples } = getComponent(framework, name);
      for (let index = 0; index < examples.length; index++) {
        const url = `/examples/${framework}/${exampleSlug(name, index)}/`;
        const response = await page.goto(url);
        expect(response?.status(), url).toBe(200);
        if (framework === "svelte") {
          await expect(page.locator("astro-island[ssr]"), url).toHaveCount(0);
        } else if (framework === "solid") {
          await expect(page.locator("[data-solid-example] > *").first(), url).toBeAttached();
        } else {
          await expect(page.locator("body > *").first(), url).toBeAttached();
        }
        expect(errors, url).toEqual([]);
      }
    }
  }
});

test("Svelte gallery and app demo respond to interactions, and CSS lab populates feature support", async ({
  page,
}) => {
  await page.goto("/gallery/");
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Component gallery" })).toBeVisible();
  await page.getByRole("textbox", { name: "Outlined", exact: true }).fill("Svelte input");
  await expect(page.getByText("Typed value: Svelte input")).toBeVisible();

  const shelves = page.getByRole("combobox", { name: "Shelves" });
  await shelves.fill("wish");
  await shelves.press("ArrowDown");
  await shelves.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Wishlist" })).toBeVisible();

  const table = page.getByRole("region", { name: "DataTable", exact: true });
  await expect(table.getByRole("row", { name: /Lantern Moth/ })).toHaveCount(0);
  await table.getByRole("button", { name: "Go to next page" }).click();
  await expect(table.getByRole("row", { name: /Lantern Moth/ })).toBeVisible();
  await table.getByLabel("Search", { exact: true }).fill("Ember");
  await expect(table.getByRole("row", { name: /Ember Sprite/ })).toBeVisible();
  await expect(table.getByRole("row", { name: /Lantern Moth/ })).toHaveCount(0);

  await page.goto("/demo/");
  await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
  await page.getByRole("tab", { name: "Settings" }).click();
  const email = page.getByRole("textbox", { name: /Email/ });
  const save = page.getByRole("button", { name: "Save changes" });
  await email.fill("not-an-email");
  await save.click();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await email.fill("new@example.com");
  await save.click();
  await expect(page.getByRole("status")).toContainText("Settings saved");

  await page.goto("/lab/");
  await expect(page.getByRole("heading", { name: /Can CSS do claymorphism/ })).toBeVisible();
  await expect(page.locator("#support-rows tr")).toHaveCount(3);
});

test("Solid app demo handles profile interactions and remounts after Astro navigation", async ({
  page,
}) => {
  await page.goto("/demo/");
  const switcher = page.getByRole("navigation", { name: "Showcase framework" });
  await switcher.getByRole("link", { name: "Solid" }).click();
  await expect(page).toHaveURL(/\/demo\/solid\/$/);
  await expect(switcher.getByRole("link", { name: "Solid" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(sidebar(page).getByRole("link", { name: "App demo" })).toHaveAttribute(
    "aria-current",
    "location",
  );
  await expect(page.getByRole("heading", { name: "Collection demo" })).toBeVisible();

  const trade = page.getByRole("button", { name: "Trade", exact: true });
  await expect(page.getByRole("row", { name: /Glass Compass/ })).toHaveCount(0);
  await trade.click();
  await expect(trade).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("row", { name: /Glass Compass/ })).toBeVisible();
  await page.getByRole("button", { name: "Remove Trade" }).click();
  await expect(trade).toHaveCount(0);
  await page.getByRole("button", { name: "Restore filters" }).click();
  await expect(trade).toHaveAttribute("aria-pressed", "false");

  await page.getByRole("switch", { name: "Dark" }).check();
  await expect(dropdown(page, "Mode")).toHaveText("Dark");
  await page.getByRole("tab", { name: "Settings" }).click();
  const notifications = page.getByRole("checkbox", { name: "All notifications" });
  await expect(notifications).toHaveJSProperty("indeterminate", true);
  await notifications.click();
  await expect(page.getByRole("checkbox", { name: "Reminders" })).toBeChecked();
  const email = page.getByRole("textbox", { name: /Email/ });
  const save = page.getByRole("button", { name: "Save changes" });
  await email.fill("not-an-email");
  await save.click();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await email.fill("new@example.com");
  await save.click();
  await expect(page.getByRole("status")).toContainText("Settings saved");

  const reset = page.getByRole("button", { name: "Reset sample data" });
  await reset.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Reset sample data?" });
  await expect(dialog).toBeVisible();
  await dialog.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(reset).toBeFocused();

  await sidebar(page).getByRole("link", { name: "Theming" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Theming/);
  await page.goBack();
  await expect(page.getByRole("tab", { name: "Dashboard", selected: true })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Dark" })).toBeChecked();
  await expect(page.getByRole("heading", { name: "Collection demo" })).toHaveCount(1);
});

test("Solid gallery previews respond to typing, keyboard selection, and table controls", async ({
  page,
}) => {
  await page.goto("/gallery/");
  await page
    .getByRole("navigation", { name: "Showcase framework" })
    .getByRole("link", { name: "Solid" })
    .click();
  await expect(page).toHaveURL(/\/gallery\/solid\/$/);
  await expect(page.getByRole("heading", { name: "Component gallery" })).toBeVisible();
  await page.getByRole("textbox", { name: "Outlined", exact: true }).fill("Solid input");
  await expect(page.getByText("Typed value: Solid input")).toBeVisible();
  const shelves = page.getByRole("combobox", { name: "Shelves" });
  await shelves.fill("wish");
  await shelves.press("ArrowDown");
  await shelves.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Wishlist" })).toBeVisible();

  const table = page.getByRole("region", { name: "DataTable", exact: true });
  await expect(table.getByRole("row", { name: /Lantern Moth/ })).toHaveCount(0);
  await table.getByRole("button", { name: "Go to next page" }).click();
  await expect(table.getByRole("row", { name: /Lantern Moth/ })).toBeVisible();
  await table.getByLabel("Search", { exact: true }).fill("Ember");
  await expect(table.getByRole("row", { name: /Ember Sprite/ })).toBeVisible();
  await expect(table.getByRole("row", { name: /Lantern Moth/ })).toHaveCount(0);
});

test.describe("narrow screens", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the menu opens, then closes after navigating", async ({ page }) => {
    await page.goto("/docs/overview/");
    const toggle = page.getByRole("button", { name: "Menu" });
    await expect(sidebar(page).getByRole("link", { name: "Theming" })).toBeHidden();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await sidebar(page).getByRole("link", { name: "Theming" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Theming/);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(sidebar(page).getByRole("link", { name: "Theming" })).toBeHidden();
  });

  test("the open menu keeps focus out of the page it covers", async ({ page }) => {
    await page.goto("/docs/overview/");
    const toggle = page.getByRole("button", { name: "Menu" });
    const content = page.locator("#content");
    await toggle.click();
    await expect(content).toHaveAttribute("inert", "");
    const last = sidebar(page).locator(".site-nav__panel a").last();
    await last.focus();
    await page.keyboard.press("Tab");
    expect(await content.evaluate((element) => element.contains(document.activeElement))).toBe(
      false,
    );

    await page.keyboard.press("Escape");
    await expect(content).not.toHaveAttribute("inert");

    await toggle.click();
    await page.setViewportSize({ width: 1200, height: 844 });
    await expect(content).not.toHaveAttribute("inert");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    await toggle.click();
    await sidebar(page).getByRole("link", { name: "Theming" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Theming/);
    await expect(content).not.toHaveAttribute("inert");
  });

  test("the Solid demo drawer opens and closes with keyboard controls", async ({ page }) => {
    await page.goto("/demo/solid/");
    const open = page.getByRole("button", { name: "Open navigation" });
    await open.press("Enter");
    const drawer = page.getByRole("dialog", { name: "Main navigation" });
    await expect(drawer).toBeVisible();
    await drawer.getByRole("button", { name: /Settings/ }).click();
    await expect(drawer).toBeHidden();
    await expect(open).toBeFocused();
    await expect(page.getByRole("tab", { name: "Settings", selected: true })).toBeVisible();
  });
});

test("an Astro select on the page leaves the selects of a Svelte island to the island", async ({
  page,
}) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (/hydrat/i.test(message.text())) problems.push(message.text());
  });
  await page.goto("/components/button/");
  await expect(page.locator(".workbench[data-ready]")).toBeVisible();
  await expect(dropdown(page, "Palette")).toHaveCount(1);
  const variant = page.locator(".workbench").getByRole("combobox", { name: "variant" });
  await expect(variant).toHaveCount(1);
  await variant.click();
  await page.getByRole("option", { name: "outlined" }).click();
  await expect(variant).toHaveText("outlined");
  expect(problems).toEqual([]);
});

test.describe("landing page", () => {
  test("restyles the scene, runs the kiln and copies commands", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Astro, Svelte and Solid");

    await page.getByRole("radio", { name: "Coral Reef" }).check({ force: true });
    await expect(page.locator("html")).toHaveAttribute("data-palette", "reef");
    await page.getByRole("group", { name: "Mode" }).getByRole("button", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    const heat = page.getByRole("slider", { name: "Target temperature" });
    await heat.press("End");
    await expect(page.locator("[data-kiln-heat]")).toHaveText("1,300");
    await page.getByRole("button", { name: "Start firing" }).click();
    await expect(page.getByRole("button", { name: "Stop firing" })).toBeVisible();

    const agents = page.getByRole("tablist", { name: "Agent client" });
    await agents.getByRole("tab", { name: "Cursor" }).click();
    await expect(page.getByRole("tabpanel", { name: "Cursor" })).toContainText("mcpServers");
    await page
      .getByRole("tabpanel", { name: "Cursor" })
      .getByRole("button", { name: /Copy/ })
      .click();
    await expect(page.locator("#site-announcer")).toHaveText(/Copied|Copy blocked/);
  });

  test("shows recorded MCP answers next to the running result", async ({ page }) => {
    await page.goto("/");
    const demo = page.getByRole("region", { name: "What your agent does with it" });
    await expect(demo.getByRole("heading", { name: "review_usage" })).toBeVisible();
    await demo.getByText("Request and answer").first().click();
    await expect(demo.locator("pre").first()).toContainText("TextField");
    await expect(demo.getByRole("button", { name: "Book the class" })).toBeVisible();
  });
});

test.describe("workbench", () => {
  const preview = (page: Page) => page.frameLocator(".workbench iframe");
  const code = (page: Page) => page.locator(".workbench pre");

  test("controls change the preview, the code and the URL, for each framework", async ({
    page,
  }) => {
    await page.goto("/components/button/");
    const workbench = page.locator(".workbench[data-ready]");
    await expect(preview(page).getByRole("button", { name: "Save changes" })).toBeVisible();

    await workbench.getByRole("textbox", { name: "content" }).fill("Send");
    await workbench.getByRole("switch", { name: "disabled" }).press("Space");
    await expect(preview(page).getByRole("button", { name: "Send" })).toBeDisabled();
    await expect(code(page)).toContainText("<Button disabled>Send</Button>");
    await expect(code(page)).toContainText('from "@claymo/astro"');

    await page
      .getByRole("tablist", { name: "Framework" })
      .getByRole("tab", { name: "Solid" })
      .click();
    await expect(code(page)).toContainText("export default function Example()");
    await expect(preview(page).locator("[data-solid-preview]")).toHaveCount(1);
    await expect(preview(page).getByRole("button", { name: "Send" })).toBeDisabled();

    // The address alone restores everything.
    await expect(page).toHaveURL(/disabled=true/);
    const shared = page.url();
    await page.evaluate(() => localStorage.clear());
    await page.goto("/components/");
    await page.goto(shared);
    await expect(preview(page).locator("[data-solid-preview]")).toHaveCount(1);
    await expect(preview(page).getByRole("button", { name: "Send" })).toBeDisabled();
    await workbench.getByRole("button", { name: "Reset" }).click();
    await expect(preview(page).getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  test("closing an overlay in the preview turns its control off", async ({ page }) => {
    await page.goto("/components/dialog/");
    const open = page.locator(".workbench[data-ready]").getByRole("switch", { name: "open" });
    await open.press("Space");
    const dialog = preview(page).getByRole("dialog", { name: "Delete this photo?" });
    await expect(dialog).toBeVisible();
    await dialog.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(open).not.toBeChecked();
  });

  test("a shared link cannot put a script URL into the preview or the code", async ({ page }) => {
    for (const href of ["javascript:alert(1)", " JaVa\tScript:alert(1)", "data:text/html,x"]) {
      await page.goto(`/components/button/?href=${encodeURIComponent(href)}`);
      await expect(page.locator(".workbench[data-ready]")).toBeVisible();
      await expect(preview(page).getByRole("button", { name: "Save changes" })).toBeVisible();
      await expect(preview(page).locator("a")).toHaveCount(0);
      await expect(code(page)).not.toContainText("href");
    }
    // Typed by hand it is refused with a reason; a web address works, without leaving the preview.
    const field = page.locator(".workbench").getByRole("textbox", { name: "href" });
    await field.fill("javascript:alert(1)");
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText("Use a path or a web address.")).toBeVisible();
    await expect(preview(page).locator("a")).toHaveCount(0);
    await field.fill("/components/");
    const link = preview(page).getByRole("link", { name: "Save changes" });
    await expect(link).toHaveAttribute("href", "/components/");
    await link.click();
    await expect(link).toBeVisible();
  });

  test("numbers that would stall SlotPicker are refused, in links and in fields", async ({
    page,
  }) => {
    await page.goto("/components/slot-picker/?step=0.0000000001&to=2999-01-01");
    const bench = page.locator(".workbench[data-ready]");
    await expect(preview(page).getByRole("radio").first()).toBeAttached();
    await expect(code(page)).not.toContainText("step");
    await expect(code(page)).not.toContainText("2999");
    const stepField = bench.getByRole("textbox", { name: "step" });
    await stepField.fill("0.001");
    await expect(bench.getByText("Use 5 to 240.")).toBeVisible();
    await expect(code(page)).not.toContainText("step");
    await expect(page).not.toHaveURL(/step=/);
    await stepField.fill("60");
    await expect(code(page)).toContainText("step={60}");
  });

  for (const framework of ["svelte", "solid"]) {
    test(`the ${framework} preview recovers once impossible props are corrected`, async ({
      page,
    }) => {
      await page.goto(`/components/slot-picker/?framework=${framework}`);
      const duration = page
        .locator(".workbench[data-ready]")
        .getByRole("textbox", { name: "duration" });
      await expect(preview(page).getByRole("radio").first()).toBeAttached();
      const failure = preview(page).getByRole("alert");
      for (const repair of [
        () => duration.fill("45"),
        () => page.getByRole("button", { name: "Reset" }).click(),
      ]) {
        await duration.fill("");
        await expect(failure).toContainText("These props do not work together");
        await repair();
        await expect(failure).toHaveCount(0);
        await expect(preview(page).getByRole("radio").first()).toBeAttached();
      }
    });
  }

  test("text that looks like markup stays text in the code", async ({ page }) => {
    const text = "Save {draft} <b> & </script>";
    await page.goto(`/components/button/?text=${encodeURIComponent(text)}`);
    await expect(preview(page).getByRole("button", { name: text })).toBeVisible();
    for (const name of ["Astro", "Svelte", "Solid"]) {
      await page.getByRole("tablist", { name: "Framework" }).getByRole("tab", { name }).click();
      await expect(code(page)).toContainText(
        '{"Save {draft} \\u003cb> & \\u003c/script>"}</Button>',
      );
    }
  });

  test("an edited Tab or TabPanel value keeps the pair linked and selected", async ({ page }) => {
    for (const component of ["tab", "tab-panel"]) {
      for (const [framework, value] of [
        ["svelte", "billing"],
        ["solid", "security"],
        ["astro", "billing"],
      ]) {
        await page.goto(`/components/${component}/?framework=${framework}&value=${value}`);
        const tab = preview(page).getByRole("tab", { name: "Profile" });
        await expect(tab).toHaveAttribute("aria-selected", "true");
        const panel = preview(page).getByRole("tabpanel", { name: "Profile" });
        await expect(panel).toBeVisible();
        await expect(panel).toHaveAttribute("id", (await tab.getAttribute("aria-controls"))!);
        // Once on the tab, once on its panel.
        const source = await code(page).innerText();
        expect(source.match(new RegExp(`<Tab(Panel)?\\b[^>]*value="${value}"`, "g"))).toHaveLength(
          2,
        );
      }
    }
  });

  test("a preview can be pinned to a device width, a mode and right-to-left", async ({ page }) => {
    await page.goto("/components/chip/");
    const bench = page.locator(".workbench[data-ready]");
    const html = preview(page).locator("html");
    await expect(preview(page).getByText("Stoneware")).toBeVisible();
    await bench.getByRole("button", { name: "320" }).click();
    await expect(bench.locator("iframe")).toHaveCSS("width", "320px");
    await bench.getByRole("button", { name: "Dark" }).click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await bench.getByRole("button", { name: "RTL" }).click();
    await expect(html).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).not.toHaveAttribute("data-theme");
    // Pressing the chosen mode again follows the site.
    await bench.getByRole("button", { name: "Dark" }).click();
    await expect(html).not.toHaveAttribute("data-theme");
  });
});

test("the command palette finds pages and icons from the keyboard alone", async ({ page }) => {
  await page.goto("/docs/overview/");
  const opener = sidebar(page)
    .getByRole("button", { name: /Search/ })
    .last();
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Search Claymo" });
  const field = dialog.getByRole("combobox");
  await expect(field).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();

  await page.keyboard.press("ControlOrMeta+k");
  await expect(field).toBeFocused();
  await page.keyboard.type("date tabel");
  // Forgives the typo, and says which row Enter opens.
  const active = dialog.locator("[role=option][aria-selected=true]");
  await expect(active).toContainText("DataTable");
  await expect(field).toHaveAttribute("aria-activedescendant", (await active.getAttribute("id"))!);

  await field.fill("trash");
  await expect(dialog.getByRole("option", { name: /delete.*Icon/i }).first()).toBeVisible();
  await field.fill("qqqqzz");
  await expect(dialog.getByRole("status")).toContainText("Nothing matches");

  await field.fill("tooltip");
  await expect(active).toContainText("Tooltip");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/components\/tooltip\/$/);
});

test("the theme studio measures contrast, repairs it and shares the theme", async ({ page }) => {
  await page.goto("/theme/?palette=orbit");
  const studio = page.locator(".studio[data-ready]");
  await studio.getByRole("button", { name: "Light", exact: true }).click();
  const checks = studio.getByRole("region", { name: "Contrast" });
  await expect(checks.getByRole("status")).toContainText("Light: all 30 checks pass.");

  const muted = studio.getByRole("textbox", { name: "Muted text, ink-muted, hex color" });
  await muted.fill("#cccccc");
  await muted.press("Enter");
  await expect(checks.getByRole("status")).toContainText("Light: 2 of 30 checks fail.");
  const row = checks.getByRole("listitem").filter({ hasText: "ink-muted on page" });
  await expect(row).toContainText("Fail");
  await expect(studio.locator("#export-css").locator("xpath=../..")).toContainText(
    "--clay-ink-muted: light-dark(#cccccc,",
  );
  await expect(page).toHaveURL(/light=ink-muted%3Acccccc/);

  await page.reload();
  await expect(muted).toHaveValue("#cccccc");
  await row.getByRole("button", { name: /Fix/ }).press("Enter");
  await expect(checks.getByRole("status")).toContainText("Light: all 30 checks pass.");
  await expect(muted).not.toHaveValue("#cccccc");

  await studio.getByRole("button", { name: "Undo all edits" }).click();
  await expect(studio.getByText("No edits yet.")).toBeVisible();
  // The palette survives a visit without parameters.
  await page.goto("/theme/");
  await expect(studio.getByRole("combobox", { name: "Start from" })).toHaveText("Lunar Orbit");
});

test("a copied link to the default theme overrides the recipient's own", async ({ page }) => {
  await page.goto("/theme/?palette=orbit");
  const start = page.locator(".studio[data-ready]").getByRole("combobox", { name: "Start from" });
  await expect(start).toHaveText("Lunar Orbit");
  await start.click();
  await page.getByRole("option", { name: "Tidal Pool" }).click();
  const copy = page.getByRole("button", { name: /^Copy link/ });
  await copy.click();
  const link = (await copy.getAttribute("data-copy"))!;
  expect(link).toContain("palette=default");

  // The recipient has saved another theme; an ordinary visit keeps it, the link does not.
  await page.goto("/theme/?palette=reef");
  await expect(start).toHaveText("Coral Reef");
  await page.goto("/theme/");
  await expect(start).toHaveText("Coral Reef");
  await page.goto(link);
  await expect(start).toHaveText("Tidal Pool");
});

test("theme color fields are named by what they show", async ({ page }) => {
  await page.goto("/theme/");
  await expect(page.locator(".studio[data-ready]")).toBeVisible();
  const names = await page
    .getByRole("form", { name: /^Token colors/ })
    // The color wells beside them have no visible label.
    .locator("input:not([type=color])")
    .evaluateAll((inputs) =>
      inputs.map((input) => [
        (input as HTMLInputElement).labels![0].textContent!.trim(),
        input.getAttribute("aria-label")!,
      ]),
    );
  expect(names).toHaveLength(24);
  for (const [visible, accessible] of names) expect(accessible).toContain(visible);
  expect(new Set(names.map(([, accessible]) => accessible)).size).toBe(names.length);
});

test("recipes filter, open and run in each framework", async ({ page }) => {
  await page.goto("/recipes/");
  const recipes = page.locator("[data-recipe]");
  await expect(recipes).toHaveCount(listRecipes("astro").length);
  await page.getByRole("searchbox", { name: "Filter recipes" }).fill("password");
  await expect(recipes.filter({ visible: true }).first()).toContainText("Sign in");
  await page.getByRole("link", { name: /Sign in/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Sign in");
  const frameworkTabs = page.getByRole("tablist", { name: "Framework" });
  for (const [name, framework] of [
    ["Astro", "astro"],
    ["Svelte", "svelte"],
    ["Solid", "solid"],
  ]) {
    await frameworkTabs.getByRole("tab", { name }).click();
    const panel = page.getByRole("tabpanel", { name });
    const frame = panel.frameLocator(`iframe[src="/examples/${framework}/recipe-sign-in/"]`);
    await expect(frame.getByRole("textbox").first()).toBeVisible();
    await expect(panel.locator("pre")).toContainText(`@claymo/${framework}`);
  }
});

test("the icon browser pairs labels, searches by meaning and copies the prop", async ({ page }) => {
  await page.goto("/icons/");
  const label = page.getByRole("textbox", { name: /^Label/ });
  await label.fill("Eliminar cuenta");
  await expect(page.locator("[data-pair-status]")).toContainText("delete");
  await label.fill("Xyzzy");
  await expect(page.locator("[data-pair-status]")).toContainText("No icon");

  await page.getByRole("searchbox", { name: "Search by meaning" }).fill("trash");
  const first = page.locator("[data-icon]").filter({ visible: true }).first();
  await expect(first).toHaveAttribute("data-icon", "delete");
  await expect(first.getByRole("button")).toHaveAttribute("data-copy", 'icon="delete"');

  // The palette links here with a query.
  await page.goto("/icons/?q=undo");
  await expect(page.locator("[data-icon]").filter({ visible: true }).first()).toHaveAttribute(
    "data-icon",
    "undo",
  );
});

test("an unknown address gets the 404 page with ways on", async ({ page }) => {
  const response = await page.goto("/no-such-page/");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("This page is not here.");
  await page.getByRole("link", { name: "All components" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Components");
});

for (const width of [390, 1440]) {
  for (const colorScheme of ["light", "dark"] as const) {
    test.describe(`${width}px ${colorScheme}`, () => {
      test.use({ viewport: { width, height: 900 }, colorScheme });

      for (const path of [
        "/",
        "/docs/overview/",
        "/docs/mcp/",
        "/components/",
        "/components/button/",
        "/components/data-table/",
        "/recipes/",
        "/recipes/sign-in/",
        "/icons/",
        "/theme/",
        "/gallery/",
        "/no-such-page/",
      ]) {
        test(`${path} is accessible and does not scroll sideways`, async ({ page }) => {
          await page.goto(path);
          await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
          await expectAccessible(page);
          expect(
            await page.evaluate(
              () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
            ),
          ).toBe(0);
        });
      }
    });
  }
}
