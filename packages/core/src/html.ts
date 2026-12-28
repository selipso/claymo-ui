// Markup for components whose whole view is rendered by core. Text is escaped unless it is already
// Markup, so a title from a database can never become an element. Server-safe: no DOM access.
import type { Attrs } from "./attrs.ts";

/** A string that is safe to insert as HTML. */
export class Markup {
  readonly text: string;
  constructor(text: string) {
    this.text = text;
  }
  toString(): string {
    return this.text;
  }
}

type Part = string | number | Markup | false | null | undefined | readonly Part[];

const entities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => entities[char]!);
}

function partText(part: Part): string {
  if (part === undefined || part === null || part === false) return "";
  if (part instanceof Markup) return part.text;
  if (typeof part === "object") return part.map(partText).join("");
  return typeof part === "number" ? String(part) : escapeHtml(part);
}

/** Template tag: escapes every value except nested Markup; `false` and `undefined` print nothing. */
export function html(strings: TemplateStringsArray, ...parts: readonly Part[]): Markup {
  let text = strings[0]!;
  parts.forEach((part, index) => (text += partText(part) + strings[index + 1]!));
  return new Markup(text);
}

/** `name="value"` pairs. `undefined` and `false` are omitted, `true` is an empty attribute. */
export function attributes(values: Attrs): Markup {
  let text = "";
  for (const [name, value] of Object.entries(values)) {
    if (value === undefined || value === false) continue;
    text += ` ${name}="${value === true ? "" : escapeHtml(String(value))}"`;
  }
  return new Markup(text.slice(1));
}
