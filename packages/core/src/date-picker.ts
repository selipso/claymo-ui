// DatePicker: a text field that understands dates, and the calendar popup behind its button.
// Pure and server-safe; behavior/date-picker.ts drives it in the browser.
import { flag } from "./attrs.ts";
import { formatDay, formatDayRange } from "./calendar-dates.ts";
import { parseDay, parseDayRange } from "./calendar-parse.ts";
import {
  calendarIcon,
  calendarOptionNames,
  currentValue,
  dayRules,
  formatValue,
  readValue,
  writeValue,
  type CalendarOptions,
  type DayRange,
} from "./calendar-view.ts";
import { attributes, html } from "./html.ts";
import { textFieldRecipe } from "./input.ts";
import { getLocale, message } from "./locale.ts";
import type { Size } from "./types.ts";

export interface DatePreset {
  label: string;
  /** A date, or any text the field understands: "tomorrow", "next friday", "today/+6d". */
  value: string;
}

export interface DatePickerOptions extends Omit<CalendarOptions, "aria-label"> {
  /** Visible label of the field. */
  label: string;
  name?: string;
  id?: string;
  form?: string;
  required?: boolean;
  disabled?: boolean;
  error?: boolean;
  helperText?: string;
  placeholder?: string;
  size?: Exclude<Size, "large">;
  fullWidth?: boolean;
  /** Shortcuts shown beside the calendar. */
  presets?: readonly DatePreset[];
}

export const datePickerOptionNames = [
  ...calendarOptionNames.filter((name) => name !== "aria-label"),
  "label",
  "name",
  "id",
  "form",
  "required",
  "disabled",
  "error",
  "helperText",
  "placeholder",
  "size",
  "fullWidth",
  "presets",
] as const satisfies readonly (keyof DatePickerOptions)[];

/** A bridge supplies the id, so the label, messages and field match on server and client. */
export type DatePickerModel = DatePickerOptions & { id: string };

export type DateProblem = "invalidDate" | "dateUnavailable";

export interface TypedDate {
  value?: string | null;
  /** What was understood, written out in full: "Friday, July 10, 2026". */
  preview?: string;
  problem?: DateProblem;
}

/** Reads typed text as this field's value. Empty text is `null`. */
export function readTypedDate(
  text: string,
  options: Pick<
    CalendarOptions,
    "range" | "min" | "max" | "disabledDates" | "disabledWeekdays" | "locale"
  >,
  today: number,
): TypedDate {
  if (!text.trim()) return { value: null };
  const locale = options.locale ?? getLocale();
  let days: DayRange | undefined;
  if (options.range) days = parseDayRange(text, locale, today);
  else {
    const day = parseDay(text, locale, today);
    if (day !== undefined) days = [day, day];
  }
  if (!days) return { problem: "invalidDate" };
  if (!dayRules(options).allows(days)) return { problem: "dateUnavailable" };
  return {
    value: writeValue(days, options.range),
    preview: options.range
      ? formatDayRange(days[0], days[1], locale)
      : formatDay(days[0], "full", locale),
  };
}

/** A date that is set but not allowed, for example since `min` moved past it. */
export function valueProblem(options: CalendarOptions): DateProblem | undefined {
  const days = readValue(currentValue(options), options.range);
  return days && !dayRules(options).allows(days) ? "dateUnavailable" : undefined;
}

export interface DatePickerState {
  /** Set once the typed text has been left or submitted and could not be used. */
  problem?: string;
  /** What the form submits while it differs from `value`: a typed date that is not committed. */
  submitted?: string | null;
}

export function datePickerHtml(options: DatePickerModel, state: DatePickerState = {}): string {
  const locale = options.locale ?? getLocale();
  const value = currentValue(options);
  const { id, helperText } = options;
  const { problem, submitted = value } = state;
  const text = formatValue(value, options.range, locale);
  const problemId = `${id}-problem`;
  const recipe = textFieldRecipe({
    ...options,
    error: options.error || !!problem,
    hasEnd: true,
    describedBy: problem ? problemId : undefined,
  });
  const choose = message(options.range ? "chooseDateRange" : "chooseDate", {}, locale);
  return html`<div class="clay-text-field" ${attributes(recipe.root)}>
    <label class="clay-text-field__label" for="${id}"
      >${options.label}${options.required && html`<span aria-hidden="true"> *</span>`}</label
    >
    <div class="clay-text-field__control" ${attributes(recipe.control)}>
      <input
        ${attributes({
          class: "clay clay-text-field__input",
          type: "text",
          id,
          value: text,
          placeholder: options.placeholder ?? choose,
          autocomplete: "off",
          autocapitalize: "off",
          spellcheck: "false",
          required: options.required,
          disabled: options.disabled,
          form: options.form,
          ...recipe.input,
        })}
      />
      <button
        ${attributes({
          type: "button",
          class: "clay clay-date-picker__button",
          "data-clay-interactive": "",
          disabled: options.disabled,
          "aria-label": text ? `${choose}, ${text}` : choose,
          "aria-haspopup": "dialog",
          "aria-expanded": "false",
          "aria-controls": `${id}-popup`,
        })}
      >
        ${calendarIcon("calendar")}
      </button>
    </div>
    ${
      problem &&
      html`<p
        class="clay-text-field__helper"
        id="${problemId}"
        role="alert"
        data-clay-key="problem"
      >
        <span aria-hidden="true">!&nbsp;</span>${problem}
      </p>`
    }
    ${
      helperText &&
      html`<p
        class="clay-text-field__helper"
        id="${recipe.helperId}"
        data-clay-key="helper"
        ${attributes({ "data-plain": flag(!options.error) })}
      >
        ${options.error && html`<span aria-hidden="true">!&nbsp;</span>`}${helperText}
      </p>`
    }
    ${
      options.name &&
      html`<input
        ${attributes({
          type: "hidden",
          "data-clay-key": "value",
          name: options.name,
          value: readValue(submitted, options.range) ? submitted! : "",
          disabled: options.disabled,
          form: options.form,
        })}
      />`
    }
    <span class="clay-sr-only" role="status" data-clay-keep="status"></span>
    <div
      class="clay clay-popup clay-date-picker__preview"
      aria-hidden="true"
      data-clay-keep="preview"
    ></div>
    <div
      class="clay clay-popup clay-date-picker__popup"
      id="${id}-popup"
      role="dialog"
      aria-label="${options.label}"
      data-clay-keep="popup"
    ></div>
  </div>`.text;
}

/** Shortcuts, the calendar's mount point, and Today and Clear. */
export function datePickerPopupHtml(options: DatePickerModel, today: number): string {
  const locale = options.locale ?? getLocale();
  const rules = dayRules(options);
  const presets = (options.presets ?? []).map(({ label, value }) => {
    const { value: resolved } = readTypedDate(value, options, today);
    return html`<button
      ${attributes({
        type: "button",
        class: "clay clay-date-picker__preset",
        "data-clay-interactive": "",
        "data-value": resolved ?? "",
        disabled: !resolved,
        "aria-pressed": resolved && resolved === options.value ? "true" : "false",
      })}
    >
      ${label}
    </button>`;
  });
  const showToday = !options.range && !rules.disabled(today);
  const showClear = !options.required && readValue(options.value, options.range);
  const action = (name: "today" | "clear") =>
    html`<button
      type="button"
      class="clay clay-button"
      data-variant="text"
      data-size="small"
      data-color="primary"
      data-clay-interactive
      data-action="${name}"
    >
      ${message(name, {}, locale)}
    </button>`;
  return html`${presets.length > 0 && html`<div class="clay-date-picker__presets">${presets}</div>`}
    <div class="clay-date-picker__main">
      <div class="clay-calendar" data-clay-keep="calendar"></div>
      <div class="clay-date-picker__actions">
        ${showToday && action("today")}${showClear && action("clear")}
      </div>
    </div>`.text;
}
