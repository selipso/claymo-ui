import { dayOf, today } from "../calendar-dates.ts";
import { formatValue, type CalendarOptions } from "../calendar-view.ts";
import {
  datePickerHtml,
  datePickerPopupHtml,
  readTypedDate,
  valueProblem,
  type DatePickerModel,
} from "../date-picker.ts";
import { getLocale, message } from "../locale.ts";
import { attachCalendar, type ViewController } from "./calendar-grid.ts";
import { afterFormReset } from "./form.ts";
import { morph } from "./morph.ts";
import { openPopup } from "./popup.ts";
import { openPopupDialog } from "./popup-dialog.ts";

/** Runs the DatePicker inside `root`, which already holds its server markup. */
export function attachDatePicker(
  root: HTMLElement,
  options: DatePickerModel,
  onChange: (event: Event, value: string | null) => void,
): ViewController<DatePickerModel> {
  let props = options;
  let internal = options.defaultValue ?? null;
  /** Typed text that has not been committed as the value yet. */
  let draft: string | undefined;
  /** A problem is only shown once the field was left or the form refused. */
  let reported = false;
  /** Told to a parent that controls `value` and has not answered yet. */
  let proposed: { value: string | null } | undefined;
  const listeners = new AbortController();
  const { signal } = listeners;

  morph(root, datePickerHtml(options));
  const input = root.querySelector<HTMLInputElement>(".clay-text-field__input")!;
  const button = root.querySelector<HTMLButtonElement>(".clay-date-picker__button")!;
  const control = root.querySelector<HTMLElement>(".clay-text-field__control")!;
  const status = root.querySelector<HTMLElement>("[role=status]")!;
  const preview = root.querySelector<HTMLElement>(".clay-date-picker__preview")!;
  const popup = root.querySelector<HTMLElement>("[role=dialog]")!;

  let closePreview: (() => void) | undefined;
  let closeDialog: (() => void) | undefined;
  let calendar: ReturnType<typeof attachCalendar> | undefined;

  const todayNumber = () => dayOf(today())!;
  const resolved = () => ({ ...props, value: props.value === undefined ? internal : props.value });
  const calendarProps = (): CalendarOptions => {
    const { label: _label, id: _id, ...rest } = resolved();
    return rest;
  };

  function render() {
    const current = resolved();
    const typed = draft === undefined ? undefined : readTypedDate(draft, current, todayNumber());
    const issue = typed ? typed.problem : valueProblem(current);
    if (draft === undefined) {
      const text = formatValue(current.value, current.range, current.locale);
      if (input.value !== text) input.value = text;
    }
    input.required = !!props.required;
    input.setCustomValidity(issue ? message(issue, {}, props.locale ?? getLocale()) : "");
    morph(
      root,
      datePickerHtml(current, {
        problem: reported ? input.validationMessage || undefined : undefined,
        // The form always sends the date the field shows, committed or not.
        submitted: typed ? (typed.value ?? null) : proposed?.value,
      }),
    );
    button.setAttribute("aria-expanded", String(!!closeDialog));
    popup.id = `${props.id}-popup`;
    popup.setAttribute("aria-label", props.label);
    if (closeDialog) {
      morph(popup, datePickerPopupHtml(current, todayNumber()));
      calendar?.update(calendarProps());
    }
  }

  function commit(event: Event, value: string | null) {
    const changed = value !== (resolved().value || null);
    draft = undefined;
    reported = false;
    if (changed && props.value === undefined) internal = value;
    else if (changed) {
      const proposal = (proposed = { value });
      // Not accepted after the parent had its turn: back to the value it holds.
      setTimeout(() => {
        if (proposed !== proposal || signal.aborted) return;
        proposed = undefined;
        render();
      });
    }
    render();
    if (changed) onChange(event, value);
  }

  function hidePreview() {
    closePreview?.();
    closePreview = undefined;
    status.textContent = "";
  }

  /** Takes the typed text as the value, or shows why it cannot be. */
  function commitDraft(event: Event) {
    hidePreview();
    if (draft === undefined) return;
    const typed = readTypedDate(draft, props, todayNumber());
    if (typed.value !== undefined) return commit(event, typed.value);
    reported = true;
    render();
  }

  function open() {
    if (closeDialog || input.disabled) return;
    hidePreview();
    const current = resolved();
    popup.innerHTML = datePickerPopupHtml(current, todayNumber());
    calendar = attachCalendar(
      popup.querySelector<HTMLElement>(".clay-calendar")!,
      calendarProps(),
      () => {},
      (event, value) => {
        close();
        returnFocus();
        commit(event, value);
      },
    );
    closeDialog = openPopupDialog(control, popup, {
      matchWidth: false,
      ignore: [button],
      onEscape: () => input.focus(),
      onClose() {
        closeDialog = undefined;
        calendar?.destroy();
        calendar = undefined;
        button.setAttribute("aria-expanded", "false");
      },
    });
    button.setAttribute("aria-expanded", "true");
    calendar.focus();
  }

  const close = () => closeDialog?.();

  /** To the field; on touch screens to its button, so the keyboard does not cover the page. */
  function returnFocus() {
    (matchMedia("(pointer: coarse)").matches ? button : input).focus();
  }

  input.addEventListener(
    "input",
    () => {
      draft = input.value;
      reported = false;
      render();
      const typed = readTypedDate(draft, props, todayNumber());
      if (!typed.preview) return hidePreview();
      preview.textContent = status.textContent = typed.preview;
      closePreview ??= openPopup(control, preview, { matchWidth: false });
    },
    { signal },
  );
  input.addEventListener("blur", commitDraft, { signal });
  input.addEventListener(
    "keydown",
    (event) => {
      if (event.isComposing || event.defaultPrevented) return;
      if (event.key === "ArrowDown") {
        event.preventDefault();
        commitDraft(event);
        open();
      } else if (event.key === "Enter" && draft !== undefined) {
        // The first Enter shows how the text was read; the next one submits the form.
        event.preventDefault();
        commitDraft(event);
      } else if (event.key === "Escape" && draft !== undefined) {
        event.preventDefault();
        event.stopPropagation();
        hidePreview();
        draft = undefined;
        reported = false;
        render();
      }
    },
    { signal },
  );
  input.addEventListener(
    "invalid",
    () => {
      reported = true;
      render();
    },
    { signal },
  );
  button.addEventListener(
    "click",
    () => {
      if (closeDialog) close();
      else open();
    },
    { signal },
  );
  popup.addEventListener(
    "click",
    (event) => {
      const target = (event.target as Element).closest<HTMLElement>("[data-value], [data-action]");
      if (!target) return;
      const { value, action } = target.dataset;
      close();
      returnFocus();
      commit(event, action === "clear" ? null : action === "today" ? today() : value!);
    },
    { signal },
  );
  // A form can be sent while the field still has focus. Capture runs before the page's own handler.
  root.getRootNode().addEventListener(
    "submit",
    (event) => {
      if (input.form && event.target === input.form) commitDraft(event);
    },
    { capture: true, signal },
  );
  const detachReset = afterFormReset(input, () => {
    hidePreview();
    draft = proposed = undefined;
    reported = false;
    internal = options.defaultValue ?? null;
    render();
  });

  // The field can be typed into before its script runs: keep that text.
  if (input.value !== input.defaultValue) draft = input.value;
  render();
  return {
    update(next) {
      if (next === props) return;
      const before = resolved().value;
      proposed = undefined;
      // Without `value` the component is its own again, starting from what it shows.
      if (props.value !== undefined) internal = props.value;
      props = next;
      if (resolved().value !== before) {
        draft = undefined;
        reported = false;
      }
      if (props.disabled) close();
      render();
    },
    destroy() {
      close();
      hidePreview();
      listeners.abort();
      detachReset();
    },
  };
}
