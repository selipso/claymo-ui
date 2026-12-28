import type { ComponentReference } from "@claymo/core/reference";
import { HANDLER } from "./node";
import { specs } from "./specs";

export type ControlValue = string | number | boolean | undefined;

export interface Control {
  name: string;
  kind: "switch" | "select" | "text" | "url" | "number" | "date";
  /** Choices of a select, as source text. */
  choices?: (string | number | boolean)[];
  /** The value that needs no code. */
  fallback: ControlValue;
  initial: ControlValue;
  required: boolean;
  /** Lowest and highest number the sample can take. */
  bounds?: [min: number, max: number];
  /** A callback offered as a switch; Astro uses the boolean prop named here. */
  handler?: string;
}

type Schema = Record<string, unknown>;

/** Attributes for forms, links and image loading: they change nothing you can see here. */
const plumbing = new Set(["id", "name", "form", "target", "rel", "srcSet", "sizes", "tabsId"]);

/** Free-form strings where most text is invalid: offer values that work. */
const suggestions: Record<string, string[]> = {
  type: ["text", "email", "password", "search", "tel", "url", "number", "date"],
  locale: ["en", "de", "es", "fr", "pt", "ja", "ar"],
  timeZone: ["America/New_York", "Europe/Berlin", "Asia/Tokyo", "UTC"],
};

/** Controls for every scalar and enum prop, and the names of props that have none. */
export function controlsFor(reference: ComponentReference): {
  controls: Control[];
  others: string[];
} {
  const { framework, name, props } = reference;
  const spec = specs[name] ?? {};
  const controls: Control[] = [];
  const others: string[] = [];
  const handled = new Set(Object.entries(spec.handlers ?? {}).flat());
  for (const [prop, schema] of Object.entries(props.properties)) {
    if (handled.has(prop)) continue;
    const skipped =
      plumbing.has(prop) ||
      spec.omit?.includes(prop) ||
      // A controlled value without a parent to update it would look frozen.
      controlledTwin(prop, props.properties);
    const control = skipped ? undefined : controlFor(prop, schema);
    if (!control) {
      others.push(prop);
      continue;
    }
    control.required = props.required.includes(prop);
    control.bounds = spec.bounds?.[prop];
    control.initial = (spec.initial?.[prop] as ControlValue) ?? control.fallback;
    if (control.required && control.initial === undefined && control.kind === "text")
      control.initial = name;
    controls.push(control);
  }
  for (const [callback, astroProp] of Object.entries(spec.handlers ?? {})) {
    controls.push({
      name: framework === "astro" ? astroProp : callback,
      kind: "switch",
      fallback: false,
      initial: false,
      required: false,
      handler: callback,
    });
  }
  return { controls, others };
}

function controlledTwin(prop: string, all: Record<string, Schema>): boolean {
  if (prop === "checked" || prop === "expanded" || prop === "selected") return true;
  return prop === "value" && "defaultValue" in all;
}

function controlFor(name: string, schema: Schema): Control | undefined {
  const fallback = schema.default as ControlValue;
  const base = { name, fallback, initial: fallback, required: false };
  if (Array.isArray(schema.enum)) {
    const choices = schema.enum.filter((value) => value !== null);
    // `false` alone is an opt-out documented under content, not a choice of states.
    if (choices.length < 2) return undefined;
    if (choices.every((value) => typeof value === "boolean")) return { ...base, kind: "switch" };
    return { ...base, kind: "select", choices };
  }
  if (Object.hasOwn(suggestions, name))
    return { ...base, kind: "select", choices: suggestions[name] };
  if (name === "icon") return { ...base, kind: "text" };
  if (name === "href" || name === "src") return { ...base, kind: "url" };
  if (schema.type === "boolean")
    return { ...base, fallback: fallback ?? false, initial: fallback ?? false, kind: "switch" };
  if (schema.type === "number" || schema.type === "integer") return { ...base, kind: "number" };
  const types = Array.isArray(schema.type) ? schema.type : [schema.type];
  if (types[0] === "number" && !types.includes("array")) return { ...base, kind: "number" };
  if (types.includes("string") && !types.includes("array"))
    return { ...base, kind: /YYYY-MM-DD/.test(String(schema.description)) ? "date" : "text" };
  return undefined;
}

const safeProtocols = new Set(["http:", "https:", "mailto:", "tel:"]);
const DAY = 86_400_000;
/** Days a sample offers times for; every one of them costs a pass over all start times. */
const DAY_SPAN = 14;

/**
 * Why a value is not used, or undefined when it is fine. Values arrive from shared links, so this
 * decides what reaches the preview, the generated code and the URL.
 */
export function problemOf(
  { name, kind, bounds }: Control,
  values: Readonly<Record<string, ControlValue>>,
): string | undefined {
  const value = values[name];
  if (value === undefined || value === "") return undefined;
  if (kind === "url") {
    // The URL parser sees through the case, whitespace and control characters a browser ignores.
    const url = URL.canParse(String(value), "https://example.com")
      ? new URL(String(value), "https://example.com")
      : undefined;
    return url && safeProtocols.has(url.protocol) ? undefined : "Use a path or a web address.";
  }
  if (bounds && (Number(value) < bounds[0] || Number(value) > bounds[1]))
    return `Use ${bounds[0]} to ${bounds[1]}.`;
  if (kind === "date" && name === "to") {
    const from = values.from ? Date.parse(String(values.from)) : Date.now();
    const days = (Date.parse(String(value)) - from) / DAY;
    if (days > DAY_SPAN) return `Choose a day within ${DAY_SPAN} days of the first.`;
  }
  return undefined;
}

/** Props to render and print: everything that differs from what the component does anyway. */
export function propsFrom(
  controls: readonly Control[],
  values: Readonly<Record<string, ControlValue>>,
  forPreview: boolean,
): Record<string, unknown> {
  const props: Record<string, unknown> = {};
  for (const control of controls) {
    const { name, kind, fallback, required, handler } = control;
    const value = problemOf(control, values) ? undefined : values[name];
    // Left out, `open` would leave an overlay to its own state instead of closing it.
    if (forPreview && name === "open") props.open = value === true;
    if (value === undefined || value === "") continue;
    if (value === fallback && !required) continue;
    if (kind === "switch" && value === false && fallback !== true) continue;
    if (handler && (forPreview || name === handler)) props[handler] = HANDLER;
    else props[name] = value;
  }
  return props;
}

/** Reads control values from a page URL; anything unknown or invalid keeps its initial value. */
export function readValues(
  controls: readonly Control[],
  params: URLSearchParams,
): Record<string, ControlValue> {
  const values = Object.fromEntries(
    controls.map((control) => [control.name, parse(control, params.get(control.name))]),
  );
  for (const control of controls)
    if (problemOf(control, values)) values[control.name] = control.initial;
  return values;
}

function parse({ kind, choices, initial }: Control, text: string | null): ControlValue {
  if (text === null) return initial;
  if (kind === "switch") return text === "true";
  if (kind === "select") {
    if (text === "") return undefined;
    return choices!.find((choice) => String(choice) === text) ?? initial;
  }
  if (kind === "number") {
    const value = Number(text);
    return text !== "" && Number.isFinite(value) ? value : undefined;
  }
  if (kind === "date") return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : undefined;
  return text;
}

/** Writes only what was changed, so an untouched workbench keeps a clean URL. */
export function writeValues(
  controls: readonly Control[],
  values: Readonly<Record<string, ControlValue>>,
  params: URLSearchParams,
): void {
  for (const control of controls) {
    const { name, initial } = control;
    const value = values[name];
    if (problemOf(control, values)) params.delete(name);
    else if (value === initial || (value === "" && initial === undefined)) params.delete(name);
    else params.set(name, value === undefined ? "" : String(value));
  }
}
