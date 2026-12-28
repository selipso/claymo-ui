import { expect, test, type Locator, type Page } from "@playwright/test";
import { frameworks } from "@claymo/core/reference";
import { addDays, addMonths } from "@claymo/core/calendar";

// Every page starts at this moment, wherever and whenever the suite runs: a Wednesday.
const today = "2026-07-08";
test.use({ timezoneId: "America/New_York", locale: "en-US" });
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date(`${today}T08:00:00-04:00`)));

/** A page, once its framework has attached its handlers. */
async function open(page: Page, framework: string, path: string) {
  await page.goto(path);
  await settle(page, framework);
}
async function settle(page: Page, framework: string) {
  if (framework === "svelte") await expect(page.locator("astro-island[ssr]")).toHaveCount(0);
  if (framework === "solid")
    await expect(page.locator("[data-solid-example] > *").first()).toBeAttached();
}
const example = (page: Page, framework: string, slug: string) =>
  open(page, framework, `/examples/${framework}/${slug}/`);

const cell = (page: Page | Locator, date: string) => page.locator(`[data-date="${date}"]`);
const field = (page: Page, label: string) => page.getByRole("textbox", { name: label });
const submitted = (page: Page, name: string) => page.locator(`input[type=hidden][name=${name}]`);
const focusedDate = (page: Page) =>
  page.evaluate(() => (document.activeElement as HTMLElement).dataset.date);

for (const framework of frameworks) {
  test.describe(framework, () => {
    test("a day is chosen with the pointer and the keyboard", async ({ page }) => {
      await example(page, framework, "calendar-1");
      const output = page.locator("output");
      await cell(page, "2026-07-10").click();
      await expect(output).toHaveText("2026-07-10");
      await expect(cell(page, "2026-07-10")).toHaveAttribute("aria-selected", "true");
      await expect(cell(page, today)).toHaveAttribute("aria-current", "date");
      await expect(cell(page, "2026-07-10")).toBeFocused();

      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowDown");
      expect(await focusedDate(page)).toBe("2026-07-18");
      await page.keyboard.press("Enter");
      await expect(output).toHaveText("2026-07-18");
      await page.keyboard.press("PageDown");
      expect(await focusedDate(page)).toBe("2026-08-18");
      await expect(page.locator("[aria-live=polite]")).toHaveText("August 2026");

      // Sundays cannot be chosen, and nothing past `max` can be reached.
      await cell(page, "2026-08-23").click({ force: true });
      await expect(output).toHaveText("2026-07-18");
      await page.keyboard.press("PageDown");
      expect(await focusedDate(page)).toBe(addDays(today, 60));
      await expect(page.getByRole("button", { name: "Next month" })).toHaveAttribute(
        "aria-disabled",
        "true",
      );
    });

    test("month navigation and arrows mirror in right-to-left pages", async ({ page }) => {
      await example(page, framework, "calendar-1");
      await page.evaluate(() => (document.documentElement.dir = "rtl"));
      const previous = page.getByRole("button", { name: "Previous month" });
      const next = page.getByRole("button", { name: "Next month" });
      expect((await next.boundingBox())!.x).toBeLessThan((await previous.boundingBox())!.x);
      await cell(page, "2026-07-10").focus();
      await page.keyboard.press("ArrowLeft");
      expect(await focusedDate(page)).toBe("2026-07-11");
      // Safari does not focus a clicked button, so the keyboard is what must not lose its place.
      await next.press("Enter");
      await expect(page.locator("[aria-live=polite]")).toHaveText("August 2026");
      await expect(next).toBeFocused();
      await previous.click();
      await expect(page.locator("[aria-live=polite]")).toHaveText("July 2026");
    });

    test("a range is chosen around booked nights", async ({ page }) => {
      await example(page, framework, "calendar-2");
      const chosen = page.locator("[data-date][aria-selected=true]");
      await expect(chosen).toHaveCount(5);
      await cell(page, "2026-07-23").click();
      await cell(page, "2026-07-25").hover();
      await expect(page.locator("[data-band]")).toHaveCount(3);
      await cell(page, "2026-07-25").click();
      await expect(chosen).toHaveCount(3);
      // July 20 and 21 are booked, so a range cannot reach across them.
      await cell(page, "2026-07-18").click();
      await cell(page, "2026-07-22").click();
      await expect(chosen).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(chosen).toHaveCount(3);
    });

    test("typed words become a date that the form submits", async ({ page }) => {
      await example(page, framework, "date-picker-1");
      const due = field(page, "Due date");
      await due.pressSequentially("next friday");
      await expect(page.locator(".clay-date-picker__preview")).toHaveText("Friday, July 10, 2026");
      await due.press("Enter");
      await expect(due).toHaveValue("Jul 10, 2026");
      await expect(page.locator("output")).toHaveText("nothing yet");
      await due.press("Enter");
      await expect(page.locator("output")).toHaveText("2026-07-10");

      await due.fill("banana");
      await page.getByRole("button", { name: "Save" }).click();
      await expect(page.getByRole("alert")).toContainText("Enter a valid date.");
      await expect(due).toHaveAttribute("aria-invalid", "true");
      await expect(page.locator("output")).toHaveText("2026-07-10");
    });

    test("a form sent while the field has focus gets the typed date", async ({ page }) => {
      await example(page, framework, "date-picker-1");
      const due = field(page, "Due date");
      const send = () =>
        page.locator("form").evaluate((form: HTMLFormElement) => form.requestSubmit());
      await due.pressSequentially("tomorrow");
      await expect(submitted(page, "due")).toHaveValue("2026-07-09");
      await send();
      await expect(page.locator("output")).toHaveText("2026-07-09");
      await expect(due).toHaveValue("Jul 9, 2026");
      await due.fill("in 3 days");
      await send();
      await expect(page.locator("output")).toHaveText("2026-07-11");
      await due.fill("banana");
      await send();
      await expect(page.locator("output")).toHaveText("2026-07-11");
    });

    test("the calendar popup picks a date and gives focus back", async ({ page }) => {
      await example(page, framework, "date-picker-1");
      const due = field(page, "Due date");
      const dialog = page.getByRole("dialog", { name: "Due date" });
      await page.getByRole("button", { name: "Choose date" }).click();
      await expect(dialog).toBeVisible();
      await expect(cell(dialog, today)).toBeFocused();
      for (let step = 0; step < 5; step++) {
        await page.keyboard.press("Tab");
        expect(await dialog.evaluate((node) => node.contains(document.activeElement))).toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      await expect(due).toBeFocused();

      await due.press("ArrowDown");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Enter");
      await expect(dialog).toBeHidden();
      await expect(due).toHaveValue("Jul 9, 2026");
      await expect(submitted(page, "due")).toHaveValue("2026-07-09");

      await page.getByRole("button", { name: "Choose date" }).click();
      await cell(dialog, "2026-07-21").click();
      await expect(submitted(page, "due")).toHaveValue("2026-07-21");
    });

    test("form reset empties the date and its message", async ({ page }) => {
      await example(page, framework, "date-picker-1");
      const due = field(page, "Due date");
      await due.fill("banana");
      await due.press("Tab");
      await expect(page.getByRole("alert")).toBeVisible();
      await page.locator("form").evaluate((form: HTMLFormElement) => form.reset());
      await expect(due).toHaveValue("");
      await expect(page.getByRole("alert")).toHaveCount(0);
      await expect(submitted(page, "due")).toHaveValue("");
    });

    test("shortcuts choose a range and Clear removes it", async ({ page }) => {
      await example(page, framework, "date-picker-2");
      const period = field(page, "Report period");
      await page.getByRole("button", { name: "Choose dates" }).click();
      await page.getByRole("button", { name: "Next 14 days" }).click();
      await expect(period).toHaveValue(/^Jul 8\s–\s21, 2026$/);
      await page.getByRole("button", { name: "Choose dates" }).click();
      await expect(page.getByRole("button", { name: "Next 14 days" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await page.getByRole("button", { name: "Clear" }).click();
      await expect(period).toHaveValue("");
      await period.fill("7/6 - 7/10");
      await period.press("Enter");
      await expect(period).toHaveValue(/^Jul 6\s–\s10, 2026$/);
    });

    test("events report a click and a full day opens", async ({ page, isMobile }) => {
      test.skip(isMobile, "A phone lists the day below the grid; the next test covers it.");
      await example(page, framework, "event-calendar-1");
      const output = page.locator("output");
      await page.locator(".clay-event", { hasText: "Standup" }).click();
      await expect(output).toHaveText("standup");
      await page.getByRole("button", { name: "+2 more", includeHidden: true }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog.getByRole("listitem")).toHaveCount(4);
      await expect(dialog.getByText("Conflicts with Dentist")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(cell(page, today)).toBeFocused();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Enter");
      await dialog.getByRole("button", { name: "Team offsite" }).click();
      await expect(output).toHaveText("offsite");
      await expect(dialog).toBeHidden();

      await page.getByRole("button", { name: "Next month" }).click();
      await expect(page.locator("[aria-live=polite]")).toHaveText("August 2026");
      await page.getByRole("button", { name: "Today" }).click();
      await page.getByRole("button", { name: "Agenda" }).click();
      await expect(page.locator(".clay-event-calendar__agenda-day")).toHaveCount(5);
    });

    test("on a phone the chosen day's events are listed below the grid", async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 700 });
      await example(page, framework, "event-calendar-1");
      const list = page.locator(".clay-event-calendar__day");
      await expect(list.getByRole("listitem")).toHaveCount(4);
      await expect(page.locator(".clay-event").first()).toBeHidden();
      await list.getByRole("button", { name: /Standup/ }).click();
      await expect(page.locator("output")).toHaveText("standup");
      await cell(page, "2026-07-11").click();
      await expect(list.getByRole("listitem")).toHaveText(/Team offsite/);
      await example(page, framework, "slot-picker-2");
      const days = page.locator(".clay-slot-picker__strip button");
      await days.nth(1).click();
      await expect(days.nth(1)).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".clay-slot-picker__date:visible")).toHaveText("Thu, Jul 9");
      for (const slug of ["calendar-2", "date-picker-2", "event-calendar-2", "slot-picker-1"]) {
        await example(page, framework, slug);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, slug).toBeLessThanOrEqual(0);
      }
    });

    test("a time is chosen and submitted as an instant", async ({ page }) => {
      await example(page, framework, "slot-picker-1");
      // Ana is busy until 10:30 and wants 15 minutes before the call; Jonas stops at noon in New York.
      const slots = page.locator(".clay-slot");
      await expect(slots.first()).toContainText("11:00 AM");
      await expect(slots.first()).toContainText("Next available");
      await slots.first().click();
      await slots.first().getByRole("radio").press("ArrowDown");
      await page.getByRole("button", { name: "Book" }).click();
      await expect(page.locator("output")).toHaveText("2026-07-09T15:30Z");
      await page.locator("form").evaluate((form: HTMLFormElement) => form.reset());
      await expect(page.locator(".clay-slot__input:checked")).toHaveCount(0);
    });

    test("times without everyone say who is missing", async ({ page, isMobile }) => {
      await example(page, framework, "slot-picker-2");
      const best = page.locator(".clay-slot", { hasText: "Best time" });
      await expect(best).toHaveCount(1);
      // A phone shows one day at a time.
      if (isMobile)
        await page.locator(".clay-slot-picker__strip button", { hasText: "Thu" }).click();
      const thursday = page.getByRole("group", { name: "Thu, Jul 9" });
      await expect(thursday.getByRole("radio", { name: /^9:00 AM.*Without Mia/ })).toBeAttached();
      await expect(thursday.getByRole("radio", { name: /^1:00 PM.*Without Noah/ })).toBeAttached();
    });

    test("choosing another delivery date clears the checkout preview", async ({ page }) => {
      await open(page, framework, `/examples/${framework}/recipe-checkout/`);
      await page.getByLabel("Street address").fill("22 Harbor Road");
      await page.getByLabel("City").fill("Portland");
      await page.getByLabel("ZIP code").fill("04101");
      await field(page, "Delivery date").fill("tomorrow");
      await field(page, "Delivery date").press("Enter");
      await page.getByRole("button", { name: "Review order" }).click();
      const status = page.getByRole("status").filter({ hasText: "Delivery to" });
      await expect(status).toContainText("on 2026-07-09");
      await page.getByRole("button", { name: /^Choose date/ }).click();
      await cell(page, "2026-07-15").click();
      await expect(status).toHaveCount(0);
      await page.getByRole("button", { name: "Review order" }).click();
      await expect(status).toContainText("on 2026-07-15");
    });

    test("recipes and examples follow the visitor's day, not the build's", async ({ page }) => {
      const later = addMonths(today, 7);
      await page.clock.setFixedTime(new Date(`${later}T08:00:00-05:00`));
      await open(page, framework, `/examples/${framework}/recipe-book-a-meeting/`);
      const slot = page.locator(".clay-slot__input:visible").first();
      await expect(slot).toBeAttached();
      expect((await slot.getAttribute("value"))! > later).toBe(true);
      await open(page, framework, `/examples/${framework}/recipe-event-planner/`);
      await expect(page.locator(".clay-event-row")).toHaveCount(2);
      await expect(page.locator(".clay-event-calendar [aria-live=polite]")).toHaveText(
        "February 2027",
      );
      await example(page, framework, "event-calendar-1");
      await expect(
        page
          .locator(".clay-event:visible, .clay-event-row:visible", { hasText: "Standup" })
          .first(),
      ).toBeVisible();
      await example(page, framework, "calendar-2");
      await expect(page.locator("[data-date][aria-selected=true]")).toHaveCount(5);
      await example(page, framework, "slot-picker-3");
      await expect(page.locator(".clay-slot").first()).toBeVisible();
    });
  });
}

test("text typed before a Svelte island hydrates is kept and read", async ({ page }) => {
  let hydrate = () => {};
  const held = new Promise<void>((resolve) => (hydrate = resolve));
  await page.route(/\/DatePicker\.svelte/, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto("/examples/svelte/date-picker-1/", { waitUntil: "commit" });
  const due = field(page, "Due date");
  await due.pressSequentially("tomorrow");
  await expect(page.locator("astro-island[ssr]")).toHaveCount(1);
  hydrate();
  await settle(page, "svelte");
  await expect(due).toBeFocused();
  await expect(due).toHaveValue("tomorrow");
  await due.press("Enter");
  await expect(submitted(page, "due")).toHaveValue("2026-07-09");
});

// The controllers behind all three bridges, in states the examples do not reach. `update` is what a
// framework calls when props change.
test.describe("controllers", () => {
  type Controllers = typeof import("@claymo/core/behavior/calendar");
  const source = decodeURIComponent(
    new URL("../../../packages/core/src/behavior/calendar.ts", import.meta.url).pathname,
  );

  /** An empty form with one component in it, run by the page's own copy of core. */
  async function mount(page: Page, script: string) {
    await page.goto("/examples/astro/button-1/");
    await page.evaluate(
      async ({ source, script }) => {
        document.body.innerHTML = '<form><div id="root"></div><button>Send</button></form>';
        const form = document.querySelector("form")!;
        const log: unknown[] = [];
        form.addEventListener("submit", (event) => {
          event.preventDefault();
          log.push([...new FormData(form).values()].join());
        });
        const core = (await import(/* @vite-ignore */ `/@fs${source}`)) as Controllers;
        Object.assign(window, { log });
        new Function("core", "root", "log", script)(core, document.querySelector("#root"), log);
      },
      { source, script },
    );
  }
  const log = (page: Page) => page.evaluate(() => (window as unknown as { log: unknown[] }).log);
  const send = (page: Page) => page.getByRole("button", { name: "Send" }).click();
  const run = (page: Page, script: string) => page.evaluate(script);

  test("a date that is no longer allowed blocks the form until it is corrected", async ({
    page,
  }) => {
    for (const [value, change, range] of [
      ["2026-07-10", { min: "2026-07-11" }, false],
      ["2026-07-10", { disabledDates: ["2026-07-10"] }, false],
      ["2026-07-06/2026-07-12", { disabledDates: ["2026-07-10"] }, true],
    ] as const) {
      const options = { id: "d", label: "Day", name: "day", range, defaultValue: value };
      await mount(
        page,
        `window.picker = core.attachDatePicker(root, ${JSON.stringify(options)}, () => log.push("change"));`,
      );
      await send(page);
      expect(await log(page)).toEqual([value]);
      await run(page, `picker.update(${JSON.stringify({ ...options, ...change })})`);
      await expect(page.getByRole("alert")).toHaveCount(0);
      await send(page);
      await expect(page.getByRole("alert")).toContainText("That date is not available.");
      expect(await log(page)).toEqual([value]);
      // Allowed again: the message goes and the form can be sent.
      await run(page, `picker.update(${JSON.stringify(options)})`);
      await expect(page.getByRole("alert")).toHaveCount(0);
      await send(page);
      expect(await log(page)).toEqual([value, value]);
    }
  });

  test("a changed id keeps the field working", async ({ page }) => {
    await mount(
      page,
      `const props = { label: "Day", name: "day" };
       const picker = core.attachDatePicker(root, { ...props, id: "a" }, (_, value) => log.push(value));
       window.rename = () => picker.update({ ...props, id: "b", label: "Date" });`,
    );
    await field(page, "Day").fill("tom");
    await run(page, "rename()");
    const renamed = page.getByLabel("Date", { exact: true }).and(page.locator("input"));
    await expect(renamed).toHaveAttribute("id", "b");
    await expect(renamed).toBeFocused();
    await expect(renamed).toHaveValue("tom");
    await renamed.fill("tomorrow");
    await renamed.press("Enter");
    expect(await log(page)).toEqual(["2026-07-09"]);
    await page.getByRole("button", { name: /^Choose date/ }).click();
    await expect(page.getByRole("dialog", { name: "Date" })).toHaveAttribute("id", "b-popup");
    await expect(page.getByRole("button", { name: /^Choose date/ })).toHaveAttribute(
      "aria-controls",
      "b-popup",
    );
  });

  test("a parent that controls the date decides what is submitted", async ({ page }) => {
    const parent = (accept: string) => `
      let props = { id: "d", label: "Day", name: "day", value: "2026-07-01" };
      const picker = core.attachDatePicker(root, props, (_, value) => {
        log.push("change " + value);
        ${accept}
      });`;
    await mount(page, parent("setTimeout(() => picker.update((props = { ...props, value })));"));
    await field(page, "Day").fill("tomorrow");
    await run(page, "document.forms[0].requestSubmit()");
    expect(await log(page)).toEqual(["change 2026-07-09", "2026-07-09"]);
    await expect(field(page, "Day")).toHaveValue("Jul 9, 2026");

    await mount(page, parent(""));
    await field(page, "Day").fill("tomorrow");
    await field(page, "Day").press("Enter");
    await expect(field(page, "Day")).toHaveValue("Jul 1, 2026");
    await expect(submitted(page, "day")).toHaveValue("2026-07-01");
  });

  test("form reset restores a Calendar and a SlotPicker without a name", async ({ page }) => {
    await mount(
      page,
      `core.attachCalendar(root, { defaultValue: "2026-07-06" }, (_, value) => log.push(value));`,
    );
    await cell(page, "2026-07-10").click();
    await page.getByRole("button", { name: "Next month" }).click();
    await run(page, "document.forms[0].reset()");
    await expect(cell(page, "2026-07-06")).toHaveAttribute("aria-selected", "true");
    expect(await log(page)).toEqual(["2026-07-10"]);

    await mount(
      page,
      `core.attachSlotPicker(root, { id: "s", people: [{ id: "a", name: "A", busy: [] }], duration: 60,
        defaultValue: "2026-07-09T14:00Z" }, (_, value) => log.push(value));`,
    );
    const chosen = page.locator(".clay-slot__input:checked");
    await expect(chosen).toHaveValue("2026-07-09T14:00Z");
    await page.locator(".clay-slot").first().click();
    await run(page, "document.forms[0].reset()");
    await expect(chosen).toHaveValue("2026-07-09T14:00Z");
    expect(await log(page)).toHaveLength(1);
    await send(page);
    expect(((await log(page)) as string[]).at(-1)).toBe("");
  });

  test("focus stays on the chosen end when a controlled range spans two months", async ({
    page,
  }) => {
    await mount(
      page,
      `const props = { range: true, value: null, locale: "en-US", min: "2026-01-31" };
       const calendar = core.attachCalendar(root, props, (_, value) => {
         log.push(value);
         setTimeout(() => calendar.update({ ...props, value }));
       });
       window.show = (value) => calendar.update({ ...props, value });
       show("2026-01-31/2026-01-31");`,
    );
    await cell(page, "2026-01-31").focus();
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(page.locator("[data-date][aria-selected=true]")).toHaveCount(2);
    expect(await log(page)).toEqual(["2026-01-31/2026-02-02"]);
    await expect(cell(page, "2026-02-02")).toBeFocused();
    // A value from outside moves the view, and the focus with it.
    await run(page, `show("2026-05-04/2026-05-06")`);
    await expect(cell(page, "2026-05-04")).toBeFocused();
  });
});
