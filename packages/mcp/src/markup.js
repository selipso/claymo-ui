// A small, forgiving reader for the markup of the three frameworks. It finds elements, their
// attributes and their nesting without a compiler, so unfinished snippets can be reviewed too.

/** @typedef {import("@claymo/core/reference").Framework} Framework */
/**
 * `value` is the text between the quotes or braces; `valueStart` is its position in the source.
 * @typedef {{ name: string, kind: "none" | "string" | "expression" | "spread", value: string, start: number, valueStart: number }} Attribute
 */
/**
 * `dynamic`: it renders an expression, so its text is not known. `conditional`: it is not always
 * rendered inside its parent.
 * @typedef {{ name: string, start: number, attributes: Attribute[], parent: Element | undefined, children: Element[], text: string, dynamic: boolean, conditional: boolean }} Element
 */
/** @typedef {{ text: string, start: number }} Block */

const voidElements = new Set(
  "area base br col embed hr img input link meta param source track wbr".split(" "),
);
const expressionWords = new Set(["return", "default", "case", "else", "typeof", "in", "of"]);

class Reader {
  /**
   * @param {string} code
   * @param {Framework} framework
   */
  constructor(code, framework) {
    this.code = code;
    this.framework = framework;
    this.pos = 0;
    /** @type {Element[]} */
    this.elements = [];
    /** @type {Block[]} */
    this.scripts = [];
    /** @type {Block[]} */
    this.styles = [];
    /** Names of the elements being read, outermost first. @type {string[]} */
    this.open = [];
  }

  read() {
    if (this.framework === "solid") {
      this.scripts.push({ text: this.code, start: 0 });
      this.expression(undefined, true, "");
      return this;
    }
    const frontmatter =
      this.framework === "astro" && /^\s*---\r?\n([\s\S]*?)(?:(?<=\n)---|$)/.exec(this.code);
    if (frontmatter) {
      const start = frontmatter[0].indexOf(frontmatter[1]);
      this.scripts.push({ text: frontmatter[1], start });
      this.pos = frontmatter[0].length;
    }
    this.markup(undefined);
    return this;
  }

  /** @param {RegExp} pattern sticky */
  match(pattern) {
    pattern.lastIndex = this.pos;
    const match = pattern.exec(this.code);
    if (match) this.pos = pattern.lastIndex;
    return match;
  }

  /** @param {string} end */
  skipPast(end) {
    const at = this.code.indexOf(end, this.pos);
    this.pos = at < 0 ? this.code.length : at + end.length;
  }

  /**
   * Reads content up to and including the parent's closing tag.
   * @param {Element | undefined} parent
   */
  markup(parent) {
    const { code } = this;
    /** Open Svelte blocks. @type {string[]} */
    const blocks = [];
    const conditional = () =>
      blocks.some((kind) => kind !== "each" && (kind !== "snippet" || !parent));
    while (this.pos < code.length) {
      const char = code[this.pos];
      if (char === "{") {
        // `{/if}` ends a Svelte block; as an expression it would start a regular expression.
        if (this.framework === "svelte" && this.match(/\{\s*\/\w+\s*\}/y)) {
          blocks.pop();
          continue;
        }
        const start = ++this.pos;
        if (this.framework === "svelte") {
          this.expression(parent, false);
          const inner = code.slice(start, this.pos - 1);
          const block = /^\s*#(\w+)/.exec(inner);
          if (block) blocks.push(block[1]);
          else if (parent && !/^\s*(?:[:@](?!render|html)|\/\*)/.test(inner)) parent.dynamic = true;
        } else {
          this.expression(parent, true);
          const inner = code.slice(start, this.pos - 1);
          if (parent && !/^\s*(?:\/\*[\s\S]*\*\/\s*)?$/.test(inner)) parent.dynamic = true;
        }
      } else if (char !== "<") {
        const text = /** @type {RegExpExecArray} */ (this.match(/[^<{]+/y))[0];
        if (parent) parent.text += text;
      } else if (code.startsWith("<!--", this.pos)) {
        this.skipPast("-->");
      } else if (code[this.pos + 1] === "/") {
        const start = this.pos;
        const name = this.match(/<\/\s*([\w.:-]*)\s*>?/y)?.[1];
        if (parent && name === parent.name) return;
        if (name !== undefined && this.open.includes(name)) {
          this.pos = start; // Closes an ancestor: the parent had no closing tag.
          return;
        }
      } else if (/[A-Za-z>]/.test(code[this.pos + 1] ?? "")) {
        this.element(parent, conditional());
      } else {
        this.pos++;
      }
    }
  }

  /**
   * Reads JavaScript up to the closing character, or to the end of the source for "". Elements in
   * it (JSX) become children of `parent`.
   * @param {Element | undefined} parent
   * @param {boolean} jsx
   */
  expression(parent, jsx, end = "}") {
    const { code } = this;
    let depth = 0;
    let conditional = false;
    /** The last token, to tell JSX from "less than" and a regular expression from a division. */
    let last = "";
    const operand = () => last === "" || expressionWords.has(last) || /^[^\w$)\]"'`]$/.test(last);
    while (this.pos < code.length) {
      const char = code[this.pos];
      if (/\s/.test(char)) {
        this.pos++;
        continue;
      }
      if (char === end && depth === 0) {
        this.pos++;
        return;
      }
      if (code.startsWith("//", this.pos)) {
        this.match(/.*/y);
        continue;
      }
      if (code.startsWith("/*", this.pos)) {
        this.pos += 2;
        this.skipPast("*/");
        continue;
      }
      if (char === '"' || char === "'") {
        this.match(char === '"' ? /"(?:[^"\\\n]|\\[\s\S])*"?/y : /'(?:[^'\\\n]|\\[\s\S])*'?/y);
        last = char;
        continue;
      }
      if (char === "`") {
        this.template(parent, jsx);
        last = char;
        continue;
      }
      const word = this.match(/[\w$]+/y)?.[0];
      if (word) {
        last = word;
        continue;
      }
      if (
        char === "/" &&
        operand() &&
        this.match(/\/(?:[^/\\[\n]|\\.|\[(?:[^\]\\\n]|\\.){0,200}\]){1,500}\/\w*/y)
      ) {
        last = ")";
        continue;
      }
      // `<T,>` and `<T extends …>` start a generic function in TSX, not an element.
      if (
        char === "<" &&
        jsx &&
        operand() &&
        /[A-Za-z>]/.test(code[this.pos + 1] ?? "") &&
        !/^<\w+\s*(?:,|extends\b)/.test(code.slice(this.pos, this.pos + 80))
      ) {
        this.element(parent, conditional);
        last = ">";
        continue;
      }
      if (char === "?" && !/[.:]/.test(code[this.pos + 1] ?? "")) conditional = true;
      if ((char === "&" || char === "|") && code[this.pos + 1] === char) conditional = true;
      if (char === "{") depth++;
      if (char === "}") depth--;
      last = char;
      this.pos++;
    }
  }

  /**
   * @param {Element | undefined} parent
   * @param {boolean} jsx
   */
  template(parent, jsx) {
    this.pos++;
    while (this.pos < this.code.length) {
      const char = this.code[this.pos];
      if (char === "\\") this.pos += 2;
      else if (char === "`") {
        this.pos++;
        return;
      } else if (this.code.startsWith("${", this.pos)) {
        this.pos += 2;
        this.expression(parent, jsx);
      } else this.pos++;
    }
  }

  /**
   * @param {Element | undefined} parent
   * @param {boolean} conditional
   */
  element(parent, conditional) {
    const start = this.pos;
    const name = this.match(/<([\w.:-]*)/y)?.[1] ?? "";
    /** @type {Element} */
    const element = {
      name,
      start,
      attributes: [],
      parent,
      children: [],
      text: "",
      dynamic: false,
      conditional,
    };
    this.elements.push(element);
    parent?.children.push(element);
    if (this.attributes(element)) return;
    if (this.framework !== "solid") {
      if (voidElements.has(name)) return;
      if (name === "script" || name === "style") {
        const from = this.pos;
        this.skipPast(`</${name}`);
        const to = this.code.lastIndexOf(`</${name}`, this.pos);
        const block = { text: this.code.slice(from, to < from ? undefined : to), start: from };
        // In Astro only the frontmatter imports components; scripts run in the browser.
        if (name === "style") this.styles.push(block);
        else if (this.framework === "svelte") this.scripts.push(block);
        this.match(/[^>]*>/y);
        return;
      }
    }
    this.open.push(name);
    this.markup(element);
    this.open.pop();
  }

  /**
   * Reads up to the end of the opening tag.
   * @param {Element} element
   * @returns {boolean} true when the element closed itself
   */
  attributes(element) {
    const { code } = this;
    const jsx = this.framework !== "svelte";
    /** @param {number} start @returns {string} the text between the braces that start here */
    const braces = (start) => {
      this.pos = start + 1;
      this.expression(element, jsx);
      return code.slice(start + 1, this.pos - 1);
    };
    while (this.pos < code.length) {
      if (this.match(/\s+|\/\*[\s\S]*?\*\/|\/\/.*/y)) continue;
      if (this.match(/\/>/y)) return true;
      if (this.match(/>/y)) return false;
      const start = this.pos;
      if (code[start] === "{") {
        const value = braces(start);
        const inner = value.trim();
        if (inner.startsWith("...")) {
          element.attributes.push({
            name: "",
            kind: "spread",
            value,
            start,
            valueStart: start + 1,
          });
        } else if (/^[\w$]+$/.test(inner)) {
          const valueStart = start + 1;
          element.attributes.push({ name: inner, kind: "expression", value, start, valueStart });
        }
        continue;
      }
      const name = this.match(/[^\s=>/{}"'`]+/y)?.[0];
      if (!name) {
        this.pos++;
        continue;
      }
      /** @type {Attribute} */
      const attribute = { name, kind: "none", value: "", start, valueStart: this.pos };
      element.attributes.push(attribute);
      if (!this.match(/\s*=\s*/y)) continue;
      const quote = code[this.pos];
      attribute.valueStart = this.pos + 1;
      attribute.kind = "string";
      if (quote === "{") {
        attribute.kind = "expression";
        attribute.value = braces(this.pos);
      } else if (quote === "`") {
        attribute.kind = "expression";
        attribute.valueStart = this.pos;
        this.template(element, jsx);
        attribute.value = code.slice(attribute.valueStart, this.pos);
      } else if (quote === '"' || quote === "'") {
        this.pos++;
        while (this.pos < code.length && code[this.pos] !== quote) {
          if (code[this.pos] === "{" && this.framework === "svelte") braces(this.pos);
          else this.pos++;
        }
        attribute.value = code.slice(attribute.valueStart, this.pos);
        this.pos++;
      } else {
        attribute.valueStart = this.pos;
        attribute.value = this.match(/(?:[^\s>/]|\/(?!>))+/y)?.[0] ?? "";
      }
    }
    return true;
  }
}

/**
 * @param {string} code
 * @param {Framework} framework
 * @returns {{ elements: Element[], scripts: Block[], styles: Block[] }} elements in source order
 */
export function readMarkup(code, framework) {
  const { elements, scripts, styles } = new Reader(code, framework).read();
  return { elements, scripts, styles };
}

/**
 * One CSS rule. What depends on the rules around it is worked out once, when the rule opens, so
 * nesting costs nothing per declaration. `wide`: it only applies above some width. `passive`: every
 * element it selects keeps its focus ring elsewhere or never takes focus from the Tab key.
 * @typedef {{ wide: boolean, passive: boolean }} Rule
 */
/** @typedef {{ property: string, value: string, index: number, rule: Rule }} Declaration */

/** @returns {Rule} for declarations outside any rule, such as a style attribute */
export const topRule = () => ({ wide: false, passive: false });

/**
 * Splits at the given characters, except inside parentheses, brackets and strings.
 * @param {string} text
 * @param {RegExp} separator a single character
 */
function splitOutside(text, separator) {
  const parts = [];
  let depth = 0;
  let start = 0;
  let quote = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quote) {
      if (char === quote) quote = "";
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "(" || char === "[") depth++;
    else if (char === ")" || char === "]") depth--;
    else if (depth <= 0 && separator.test(char)) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  return [...parts, text.slice(start)].map((part) => part.trim()).filter(Boolean);
}

/** @param {string} prelude @param {Rule} parent @returns {Rule} */
function openRule(prelude, parent) {
  if (prelude.startsWith("@"))
    return {
      wide:
        parent.wide ||
        /^@(?:media|container)\b.*(?:min-width|min-inline-size|width\s*>)/s.test(prelude),
      passive: parent.passive,
    };
  const selectors = splitOutside(prelude, /,/);
  return {
    wide: parent.wide,
    passive:
      selectors.length > 0 &&
      selectors.every((selector) => {
        // The last compound is the element itself: `button` in `main button:focus`.
        const subject = (splitOutside(selector, /[\s>+~]/).at(-1) ?? "").replace(
          /:global\(([^()]*)\)/g,
          "$1",
        );
        return (
          // Headings and main regions take focus from scripts and skip links only.
          /:not\(:focus-visible\)|^(?:main|h[1-6])(?![\w-])|\[tabindex=["']?-1["']?\]/.test(
            subject,
          ) ||
          (subject.startsWith("&") && parent.passive)
        );
      }),
  };
}

/**
 * CSS declarations with their position. Declarations of one rule share its `rule` object.
 * @param {string} source
 * @returns {Declaration[]}
 */
export function readDeclarations(source) {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, (comment) => " ".repeat(comment.length));
  /** @type {Declaration[]} */
  const found = [];
  const rules = [topRule()];
  let start = 0;
  let parens = 0;
  for (let i = 0; i <= css.length; i++) {
    const char = css[i];
    const rule = /** @type {Rule} */ (rules.at(-1));
    if (char === "(") parens++;
    else if (char === ")") parens--;
    else if (parens > 0 && i < css.length) continue;
    else if (char === "{") {
      rules.push(openRule(css.slice(start, i).trim(), rule));
      start = i + 1;
    } else if (char === ";" || char === "}" || i === css.length) {
      const declaration = /^(\s*)([\w-]+)\s*:([\s\S]+)$/.exec(css.slice(start, i));
      if (declaration)
        found.push({
          property: declaration[2].toLowerCase(),
          value: declaration[3].trim(),
          index: start + declaration[1].length,
          rule,
        });
      if (char === "}" && rules.length > 1) rules.pop();
      start = i + 1;
    }
  }
  return found;
}
