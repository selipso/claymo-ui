import { expect, test, type Locator, type Page } from "@playwright/test";
import { frameworks } from "@claymo/core/reference";

/** A reference example, once its framework has attached its handlers. */
async function example(page: Page, framework: string, slug: string) {
  await page.goto(`/examples/${framework}/${slug}/`);
  if (framework === "svelte") await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
  if (framework === "solid")
    await expect(page.locator("[data-solid-example] > *").first()).toBeAttached();
}

const shadow = (locator: Locator) => locator.evaluate((node) => getComputedStyle(node).boxShadow);

/** Fully inside the viewport, which is what "opens underneath" must mean on a phone. */
async function expectOnScreen(page: Page, locator: Locator) {
  const box = (await locator.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 0.5);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 0.5);
}

for (const framework of frameworks) {
  test.describe(framework, () => {
    test("a status chip is flat; only pressable clay is raised", async ({ page }) => {
      await example(page, framework, "chip-1");
      for (const chip of await page.locator(".clay-chip").all())
        expect(await shadow(chip)).toBe("none");
      await example(page, framework, "badge-1");
      expect(await shadow(page.locator(".clay-badge__indicator"))).not.toContain("inset");
      expect(await shadow(page.locator(".clay-button"))).toContain("inset");
    });

    test("a select opens a Claymo list under the field and submits the choice", async ({
      page,
    }) => {
      await example(page, framework, "text-field-1");
      const field = page.getByRole("combobox", { name: "Shelf" });
      const native = page.locator("select[name=shelf]");
      await expect(field).toHaveText("Paper");
      await field.click();
      const list = page.getByRole("listbox", { name: "Shelf" });
      await expect(list).toBeVisible();
      await expectOnScreen(page, list);
      expect((await list.boundingBox())!.y).toBeGreaterThan((await field.boundingBox())!.y);
      await expect(list.getByRole("option", { name: "Paper" })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await list.getByRole("option", { name: "Digital" }).click();
      await expect(list).toBeHidden();
      await expect(field).toHaveText("Digital");
      await expect(field).toBeFocused();
      await expect(native).toHaveValue("digital");

      // Pressing outside closes without choosing.
      await field.click();
      await page.mouse.click(5, page.viewportSize()!.height - 5);
      await expect(list).toBeHidden();
      await expect(native).toHaveValue("digital");
    });

    test("a select works from the keyboard and follows its form", async ({ page }) => {
      await example(page, framework, "text-field-1");
      const field = page.getByRole("combobox", { name: "Shelf" });
      const native = page.locator("select[name=shelf]");
      await page.evaluate(() => {
        const events: string[] = [];
        Object.assign(window, { events });
        const select = document.querySelector("select[name=shelf]")!;
        for (const name of ["input", "change"])
          select.addEventListener(name, () => events.push(name));
      });
      await field.focus();
      await field.press("ArrowDown");
      await expect(field).toHaveAttribute("aria-expanded", "true");
      const paper = page.getByRole("option", { name: "Paper" });
      await expect(field).toHaveAttribute(
        "aria-activedescendant",
        (await paper.getAttribute("id"))!,
      );
      await field.press("End");
      await field.press("Escape");
      await expect(field).toHaveAttribute("aria-expanded", "false");
      await expect(native).toHaveValue("paper");
      // Typing finds an option, as in a native select.
      await field.press("d");
      await field.press("Enter");
      await expect(native).toHaveValue("digital");
      expect(await page.evaluate(() => Reflect.get(window, "events"))).toEqual(["input", "change"]);

      await page.evaluate(() => document.querySelector("form")!.reset());
      // The Svelte example controls the value, and a form reset does not change its owner's state.
      await expect(field).toHaveText(framework === "svelte" ? "Digital" : "Paper");
      // A script that sets the value, as frameworks do, updates the visible text.
      await native.evaluate((select: HTMLSelectElement) => (select.value = "paper"));
      await expect(field).toHaveText("Paper");
      // The label still leads to the control.
      await page.locator("label", { hasText: "Shelf" }).click();
      await expect(field).toBeFocused();
    });

    test("a required select explains itself and clears once answered", async ({ page }) => {
      await example(page, framework, "text-field-1");
      const native = page.locator("select[name=shelf]");
      await native.evaluate((select: HTMLSelectElement) => {
        select.required = true;
        select.prepend(new Option("Choose a shelf", ""));
        select.selectedIndex = 0;
        document.querySelector<HTMLInputElement>("[name=displayName]")!.value = "Ada";
        select.form!.requestSubmit();
      });
      const field = page.getByRole("combobox", { name: "Shelf" });
      await expect(field).toHaveAttribute("aria-invalid", "true");
      await expect(page.locator(".clay-select__error")).toBeVisible();
      await expect(field).toHaveAccessibleDescription(/.+/);
      await field.click();
      await page.getByRole("option", { name: "Digital" }).click();
      await expect(page.locator(".clay-select__error")).toBeHidden();
      await expect(field).not.toHaveAttribute("aria-invalid", "true");
    });

    test("a text field suggests matches and still takes any text", async ({ page }) => {
      await example(page, framework, framework === "solid" ? "text-field-3" : "text-field-2");
      const city = page.getByRole("combobox", { name: "City" });
      await city.click();
      await city.fill("sao");
      const list = page.getByRole("listbox", { name: "City" });
      await expect(list.getByRole("option")).toHaveText(["São Paulo"]);
      await expectOnScreen(page, list);
      await expect(list.locator("mark")).toHaveText("São");
      await city.press("ArrowDown");
      await city.press("Enter");
      await expect(city).toHaveValue("São Paulo");
      await expect(list).toBeHidden();
      await city.fill("Reykjavik");
      await expect(list).toBeHidden();
      await expect(city).toHaveValue("Reykjavik");

      const assignee = page.getByRole("combobox", { name: "Assignee" });
      await assignee.fill("engin");
      await expect(page.getByRole("option")).toHaveCount(2);
      await page.getByRole("option", { name: /Grace/ }).click();
      await expect(assignee).toHaveValue("Grace Hopper");

      const email = page.getByRole("combobox", { name: "Work email" });
      await email.fill("ada@ic");
      await page.getByRole("option", { name: "ada@icloud.com" }).click();
      await expect(email).toHaveValue("ada@icloud.com");
    });

    test("a menu opens, moves with keys, reports the choice and returns focus", async ({
      page,
    }) => {
      await example(page, framework, "menu-1");
      const button = page.getByRole("button", { name: "Actions" });
      const output = page.locator("output");
      await button.focus();
      await button.press("ArrowDown");
      const menu = page.getByRole("menu", { name: "Actions" });
      await expect(menu.getByRole("menuitem", { name: "Edit" })).toBeFocused();
      await expectOnScreen(page, menu);
      await page.keyboard.press("ArrowUp");
      await expect(menu.getByRole("menuitem", { name: "Delete" })).toBeFocused();
      await page.keyboard.press("s");
      await expect(menu.getByRole("menuitem", { name: "Share" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(output).toHaveText("share");
      await expect(menu).toBeHidden();
      await expect(button).toBeFocused();
      await button.click();
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
      await expect(button).toBeFocused();
      await button.click();
      await menu.getByRole("menuitem", { name: "Duplicate" }).click();
      await expect(output).toHaveText("duplicate");
    });
  });
}

test("a select inside a dialog is not clipped, and Escape closes only the list", async ({
  page,
}) => {
  await example(page, "astro", "text-field-1");
  await page.evaluate(() => {
    const dialog = document.createElement("dialog");
    dialog.className = "clay clay-dialog";
    dialog.style.height = "160px";
    dialog.append(document.querySelector("form")!);
    document.body.append(dialog);
    dialog.showModal();
  });
  const field = page.getByRole("combobox", { name: "Shelf" });
  await field.click();
  await expectOnScreen(page, page.getByRole("listbox"));
  await page.getByRole("option", { name: "Digital" }).hover();
  await field.press("Escape");
  await expect(page.getByRole("listbox")).toBeHidden();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("a select keeps up when its options, value or attributes change", async ({ page }) => {
  await example(page, "astro", "text-field-1");
  const field = page.getByRole("combobox", { name: "Shelf" });
  const native = page.locator("select[name=shelf]");
  await field.click();
  await field.press("Escape");
  // Fewer options than when it was last open, then type to find one that is gone.
  await native.evaluate((select: HTMLSelectElement) => {
    select.replaceChildren(new Option("Audio", "audio"));
    const hidden = document.createElement("optgroup");
    hidden.hidden = true;
    hidden.append(new Option("Secret", "secret"));
    select.append(hidden);
  });
  await expect(field).toHaveText("Audio");
  await field.press("d");
  await expect(page.getByRole("option")).toHaveText(["Audio"]);
  await field.press("Escape");

  await native.evaluate((select: HTMLSelectElement) => {
    select.required = true;
    select.prepend(new Option("Choose", ""));
    select.value = "";
    select.reportValidity();
  });
  await expect(page.locator(".clay-select__error")).toBeVisible();
  await native.evaluate((select: HTMLSelectElement) => (select.value = "audio"));
  await expect(page.locator(".clay-select__error")).toBeHidden();
  await expect(field).not.toHaveAttribute("aria-invalid", "true");
});

test("a suggestion that is no longer offered cannot be picked", async ({ page }) => {
  await example(page, "astro", "text-field-2");
  const city = page.getByRole("combobox", { name: "City" });
  await city.fill("ber");
  await city.press("ArrowDown");
  await city.evaluate((input) => (input.dataset.claySuggestions = '["Bergen"]'));
  await city.press("Enter");
  await expect(city).toHaveValue("ber");
  await expect(page.getByRole("option")).toHaveText(["Bergen"]);
  await page.evaluate(() => document.querySelector("form")!.reset());
  await expect(page.getByRole("listbox")).toHaveCount(0);
});

test("a menu with nothing to choose still closes from the keyboard", async ({ page }) => {
  await example(page, "astro", "menu-1");
  await page.locator("[data-clay-menu]").evaluate((root) => {
    root.dataset.clayMenu = JSON.stringify([{ label: "Edit", disabled: true }]);
  });
  const button = page.getByRole("button", { name: "Actions" });
  await button.press("ArrowDown");
  await expect(page.getByRole("menu")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(button).toBeFocused();
});

test("high contrast mode keeps the edge of every raised control", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "Only Chromium can emulate forced colors.");
  await page.emulateMedia({ forcedColors: "active" });
  await example(page, "astro", "text-field-1");
  for (const control of [".clay-button", ".clay-text-field__input"])
    await expect(page.locator(control).first()).toHaveCSS("border-top-width", "1px");
});

test("dropdowns line up with the reading direction", async ({ page }) => {
  await example(page, "astro", "text-field-1");
  await page.evaluate(() => (document.documentElement.dir = "rtl"));
  const field = page.getByRole("combobox", { name: "Shelf" });
  await field.click();
  const [control, list] = [
    (await field.boundingBox())!,
    (await page.getByRole("listbox").boundingBox())!,
  ];
  expect(Math.abs(control.x + control.width - (list.x + list.width))).toBeLessThan(2);
});
