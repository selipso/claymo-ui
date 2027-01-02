import assert from "node:assert/strict";
import { test } from "node:test";
import { accordionRecipe, cardElevation, typographyTag, visuallyHiddenRecipe } from "./surfaces.ts";

test("Accordion is collapsed unless an initial state was requested", () => {
  assert.equal(accordionRecipe({}).open, false);
  assert.equal(accordionRecipe({ defaultExpanded: true }).open, true);
  assert.equal(accordionRecipe({ expanded: true }).open, true);
});

test("Accordion's explicit expanded state wins even when false", () => {
  assert.equal(accordionRecipe({ expanded: false, defaultExpanded: true }).open, false);
  assert.equal(accordionRecipe({ expanded: true, defaultExpanded: false }).open, true);
});

test("disabling Accordion marks its trigger without discarding the open state", () => {
  const recipe = accordionRecipe({ disabled: true, defaultExpanded: true });
  assert.equal(recipe.open, true);
  assert.deepEqual(recipe.summaryAttrs, {
    "aria-disabled": "true",
    "data-disabled": "",
    tabindex: -1,
  });
  assert.deepEqual(accordionRecipe({ disabled: false }).summaryAttrs, {
    "aria-disabled": undefined,
    "data-disabled": undefined,
    tabindex: undefined,
  });
});

test("Typography keeps clay's native tags and resolves as before variantMapping", () => {
  assert.equal(typographyTag("h3"), "h3");
  assert.equal(typographyTag("subtitle1"), "p");
  assert.equal(typographyTag("caption"), "span");
  assert.equal(typographyTag("h3", undefined, { h3: "h2" }), "h2");
  assert.equal(typographyTag("h3", "div", { h3: "h2" }), "div");
  assert.equal(typographyTag("body1", undefined, { h6: "h2" }), "p");
});

test("Card raised increases the default but keeps explicit elevations including zero", () => {
  assert.equal(cardElevation(undefined), 1);
  assert.equal(cardElevation(undefined, true), 2);
  assert.equal(cardElevation(0, true), 0);
  assert.equal(cardElevation(3, false), 3);
});

test("Accordion exposes variant and size attributes with sensible defaults", () => {
  assert.deepEqual(accordionRecipe({}).rootAttrs, {
    "data-variant": "contained",
    "data-size": "medium",
  });
  assert.deepEqual(accordionRecipe({ variant: "plain", size: "small" }).rootAttrs, {
    "data-variant": "plain",
    "data-size": "small",
  });
  assert.deepEqual(accordionRecipe({ variant: "flush", size: "small" }).rootAttrs, {
    "data-variant": "flush",
    "data-size": "small",
  });
});

test("VisuallyHidden maps focusable and native tag options", () => {
  assert.deepEqual(visuallyHiddenRecipe(), {
    tag: "span",
    className: "clay-sr-only",
    attrs: { "data-focusable": undefined },
  });
  assert.deepEqual(visuallyHiddenRecipe({ as: "div", focusable: true }), {
    tag: "div",
    className: "clay-sr-only clay-sr-only--focusable",
    attrs: { "data-focusable": "" },
  });
});
