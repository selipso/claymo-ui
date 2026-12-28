import assert from "node:assert/strict";
import { test } from "node:test";
import { placePopup } from "./behavior/popup.ts";
import { iconMarkup, iconMarkups, setIconResolver } from "./icons.ts";

const phone = { left: 0, top: 0, width: 390, height: 800 };
const anchor = (top: number, left = 20, width = 200) => ({
  top,
  bottom: top + 48,
  left,
  right: left + width,
});

test("a popup opens below, and above when only that side has room", () => {
  const popup = { width: 200, height: 300 };
  assert.equal(placePopup(anchor(100), popup, phone, false).side, "bottom");
  const above = placePopup(anchor(700), popup, phone, false);
  assert.equal(above.side, "top");
  assert.equal(above.top + popup.height, 700 - 8);
});

test("a popup never leaves the viewport and scrolls when it is too tall", () => {
  const wide = placePopup(anchor(100, 300, 80), { width: 360, height: 200 }, phone, false);
  assert.ok(wide.left >= 8 && wide.left + 360 <= 390 - 8 + 0.01, String(wide.left));
  const tall = placePopup(anchor(300), { width: 200, height: 2000 }, phone, false);
  assert.equal(tall.side, "bottom");
  assert.equal(tall.maxHeight, 800 - 348 - 8 - 8);
  // Zoomed or with a keyboard open, the visual viewport is offset inside the page.
  const zoomed = { left: 100, top: 200, width: 200, height: 300 };
  const inside = placePopup(anchor(250, 110, 60), { width: 180, height: 100 }, zoomed, false);
  assert.ok(inside.left >= 108 && inside.left + 180 <= 292);
});

test("a popup stays visible when neither side has room", () => {
  const short = { left: 0, top: 0, width: 390, height: 200 };
  const { top, maxHeight } = placePopup(anchor(76), { width: 200, height: 400 }, short, false);
  assert.ok(top >= 8 && top + maxHeight <= 192, `${top} + ${maxHeight}`);
});

test("the end edge lines up for right-aligned and right-to-left popups", () => {
  assert.equal(
    placePopup(anchor(100, 180, 200), { width: 120, height: 80 }, phone, true).left,
    260,
  );
});

test("icons come from the resolver, are decorative, and can be turned off", () => {
  const save = { body: '<path d="M0 0"/>' };
  assert.equal(iconMarkup("save"), undefined);
  assert.match(iconMarkup(save, "Save")!, /aria-hidden="true"/);
  setIconResolver((name) => (name.toLowerCase() === "save" ? save : undefined));
  try {
    assert.match(iconMarkup(undefined, "Save")!, /M0 0/);
    assert.equal(iconMarkup(false, "Save"), undefined);
    assert.equal(iconMarkup(undefined, "Unknown"), undefined);
    // A list where only some rows would have an icon shows none.
    assert.deepEqual(iconMarkups(["Save", "Unknown"]), [undefined, undefined]);
    assert.equal(iconMarkups(["Save", "save"]).filter(Boolean).length, 2);
  } finally {
    setIconResolver(undefined);
  }
});
