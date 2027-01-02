import assert from "node:assert/strict";
import { test } from "node:test";
import { syncControlValue, type TextControl } from "./behavior/input.ts";
import { sliderMarks, sliderPercent, sliderValue, textFieldRecipe } from "./input.ts";

test("text field helper text describes the control before consumer descriptions", () => {
  const field = textFieldRecipe({ id: "email", helperText: "Work address", describedBy: "hint" });
  assert.equal(field.input["aria-describedby"], "email-helper hint");
  assert.equal(textFieldRecipe({ id: "a" }).input["aria-describedby"], undefined);
  assert.equal(textFieldRecipe({ id: "a", describedBy: "hint" }).input["aria-describedby"], "hint");
});

test("a multiline field is never styled as a select", () => {
  const field = textFieldRecipe({ id: "a", select: true, multiline: true });
  assert.equal(field.control["data-select"], undefined);
  assert.equal(field.control["data-has-end"], undefined);
});

test("range values clamp, round ties up, and never land past the last valid step", () => {
  assert.equal(sliderValue(-10, 2, 10, 3), 2);
  assert.equal(sliderValue(3.5, 2, 10, 3), 5);
  assert.equal(sliderValue(10, 2, 10, 3), 8);
  assert.equal(sliderValue(0.25, 0, 0.3, 0.1), 0.3);
  assert.equal(sliderValue(9, 7, 7, 1), 7);
  assert.equal(sliderValue(9, 7, 5, 1), 7);
});

test("marks use their actual step positions and do not invent a tick at max", () => {
  assert.deepEqual(sliderMarks(2, 10, 3), [2, 5, 8]);
  assert.equal(sliderPercent(8, 2, 10), 75);
  assert.deepEqual(sliderMarks(-0.2, 0.1, 0.1), [-0.2, -0.1, 0, 0.1]);
  assert.deepEqual(sliderMarks(0, 3e-7, 1e-7), [0, 1e-7, 2e-7, 3e-7]);
  assert.equal(sliderMarks(0, 20, 1).length, 21);
  assert.deepEqual(sliderMarks(0, 21, 1), []);
  assert.deepEqual(sliderMarks(0, 10, 0), []);
  assert.deepEqual(sliderMarks(0, 0, 1), []);
});

test("text field handles empty-string HTML boolean disabled flag", () => {
  assert.equal(textFieldRecipe({ id: "a", disabled: "" }).root["data-disabled"], "");
  assert.equal(textFieldRecipe({ id: "a", disabled: "false" }).root["data-disabled"], undefined);
  assert.equal(textFieldRecipe({ id: "a", disabled: true }).root["data-disabled"], "");
});

test("percentages handle out-of-range and collapsed inputs", () => {
  assert.equal(sliderPercent(-4, 0, 12), 0);
  assert.equal(sliderPercent(13, 0, 12), 100);
  assert.equal(sliderPercent(2, 2, 2), 0);
});

test("syncControlValue skips identical values and preserves selection and scroll when focused", () => {
  let writes = 0;
  let value = "hello world";
  let selection: [number, number, string | undefined] | undefined;
  const control = {
    get value() {
      return value;
    },
    set value(next: string) {
      writes++;
      value = next;
      // Simulate browsers collapsing selection to the end and resetting scroll on write.
      control.selectionStart = next.length;
      control.selectionEnd = next.length;
      control.scrollTop = 0;
      control.scrollLeft = 0;
    },
    selectionStart: 2,
    selectionEnd: 5,
    selectionDirection: "backward" as const,
    scrollTop: 120,
    scrollLeft: 14,
    ownerDocument: null as unknown as Document,
    setSelectionRange(start: number, end: number, dir?: "forward" | "backward" | "none") {
      selection = [start, end, dir];
      control.selectionStart = start;
      control.selectionEnd = end;
    },
  };
  control.ownerDocument = { activeElement: control } as unknown as Document;

  // Identical value: zero writes, selection untouched.
  syncControlValue(control as unknown as TextControl, "hello world");
  assert.equal(writes, 0);
  assert.equal(selection, undefined);

  // External update while focused: restores selection, direction and scroll.
  syncControlValue(control as unknown as TextControl, "hello brave world");
  assert.equal(writes, 1);
  assert.deepEqual(selection, [2, 5, "backward"]);
  assert.equal(control.scrollTop, 120);
  assert.equal(control.scrollLeft, 14);

  // Shorter replacement text: clamps selection cleanly.
  control.selectionStart = 10;
  control.selectionEnd = 15;
  syncControlValue(control as unknown as TextControl, "hi!");
  assert.deepEqual(selection, [3, 3, "backward"]);

  // Unfocused control: updates value without calling setSelectionRange.
  selection = undefined;
  control.ownerDocument = { activeElement: null } as unknown as Document;
  syncControlValue(control as unknown as TextControl, "updated");
  assert.equal(value, "updated");
  assert.equal(selection, undefined);
});

test("syncControlValue handles selects and non-selectable input types safely", () => {
  const select = {
    value: "a",
    ownerDocument: { activeElement: null },
  };
  syncControlValue(select as unknown as TextControl, "b");
  assert.equal(select.value, "b");

  const email = {
    value: "a@b.co",
    get selectionStart() {
      throw new Error("InvalidStateError");
    },
    get selectionEnd() {
      throw new Error("InvalidStateError");
    },
    setSelectionRange() {
      throw new Error("InvalidStateError");
    },
    ownerDocument: null as unknown as Document,
  };
  email.ownerDocument = { activeElement: email } as unknown as Document;
  syncControlValue(email as unknown as TextControl, "c@d.co");
  assert.equal(email.value, "c@d.co");
});
