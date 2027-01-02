// Static review of one file or snippet that uses Claymo. It reports only what the source proves:
// a value it cannot read (a variable, a spread) is never a problem.
import { editDistance } from "@claymo/core/input";
import { getComponent, listComponents, palettes, searchComponents } from "@claymo/core/reference";
import { readDeclarations, readMarkup, topRule } from "./markup.js";

/** @typedef {import("@claymo/core/reference").Framework} Framework */
/** @typedef {import("@claymo/core/reference").ComponentReference} ComponentReference */
/** @typedef {import("./markup.js").Element} Element */
/** @typedef {import("./markup.js").Attribute} Attribute */
/** @typedef {Record<string, any>} Schema */
/**
 * `error`: it does not work or shuts people out. `warning`: it works, but breaks a design rule.
 * @typedef {{ line: number, severity: "error" | "warning", rule: string, message: string, fix: string }} Finding
 */

/** Native attributes that components forward. `aria-*`, `data-*` and handlers are always allowed. */
const nativeAttributes = new Set(
  `accept accept-charset accesskey action autocapitalize autocomplete autocorrect autofocus capture
  checked class cols command commandfor contenteditable crossorigin decoding dir dirname
  disabled download draggable enctype enterkeyhint exportparts fetchpriority form formaction
  formenctype formmethod formnovalidate formtarget height hidden href hreflang id inert inputmode is
  itemid itemprop itemref itemscope itemtype key lang list loading max maxlength media method min
  minlength multiple name nonce novalidate open part pattern ping popover popovertarget
  popovertargetaction readonly ref referrerpolicy rel required role rows sizes slot spellcheck src
  srcset step style tabindex target title translate type value virtualkeyboardpolicy width wrap`
    .split(/\s+/)
    .concat("innerHTML", "textContent", "classList", "$ServerOnly", "children"),
);

/** Names from other libraries, and what Claymo calls them. @type {Record<string, string>} */
const renamedProps = {
  className: "class",
  htmlFor: "for",
  tabIndex: "tabindex",
  readOnly: "readonly",
  maxLength: "maxlength",
  minLength: "minlength",
  autoComplete: "autocomplete",
  autoFocus: "autofocus",
  isDisabled: "disabled",
  isLoading: "loading",
  isRequired: "required",
  isInvalid: "error",
  isOpen: "open",
  colorScheme: "color",
  sx: "style",
};

/** @type {Record<string, string>} */
const renamedValues = {
  xs: "small",
  sm: "small",
  md: "medium",
  lg: "large",
  xl: "large",
  solid: "contained",
  primary: "contained",
  secondary: "outlined",
  outline: "outlined",
  ghost: "text",
  link: "text",
  plain: "text",
  danger: "error",
  destructive: "error",
  negative: "error",
  positive: "success",
  accent: "secondary",
  neutral: "default",
  gray: "default",
  grey: "default",
  red: "error",
  green: "success",
  yellow: "warning",
  orange: "warning",
  blue: "info",
};

/** @type {Record<string, { component: string, fix: string }>} */
const nativeReplacements = {
  button: {
    component: "Button",
    fix: "Use Button, or IconButton with an aria-label when there is no room for a word.",
  },
  select: { component: "TextField", fix: "Use TextField with select and options." },
  textarea: { component: "TextField", fix: "Use TextField with multiline." },
  progress: { component: "LinearProgress", fix: "Use LinearProgress or CircularProgress." },
  dialog: { component: "Dialog", fix: "Use Dialog, or Drawer for navigation." },
  "input type=date": { component: "DatePicker", fix: "Use DatePicker with a label." },
  "input type=range": { component: "Slider", fix: "Use Slider with an aria-label." },
};

/** Parts of a page that can each have their own primary action. */
const viewComponents = new Set(["Dialog", "Drawer", "Card", "TabPanel", "Accordion", "Snackbar"]);
/** Solid's control flow: what is inside is not always shown. */
const conditionalElements = new Set(["Show", "Match", "Errored", "ErrorBoundary", "Suspense"]);

/** @type {Map<string, ComponentReference>} */
const references = new Map();
/** @param {Framework} framework @param {string} name */
function referenceOf(framework, name) {
  const key = `${framework}/${name}`;
  let reference = references.get(key);
  if (!reference) references.set(key, (reference = getComponent(framework, name)));
  return reference;
}

/**
 * The values an attribute can have, when the source shows them: literals and `a ? "x" : "y"`.
 * @param {Attribute} attribute
 * @param {Framework} framework
 * @returns {(string | number | boolean)[]}
 */
function literalValues({ kind, value }, framework) {
  if (kind === "none") return [true];
  if (kind === "string") return framework === "svelte" && value.includes("{") ? [] : [value];
  if (kind === "spread") return [];
  const source = value.trim();
  const literal = /^(?:(["'`])((?:(?!\1)[^\\$])*)\1|(-?\d+(?:\.\d+)?)|(true|false))$/;
  const choice = /\?\s*(["'][^"'\\]*["'])\s*:\s*(["'][^"'\\]*["'])$/.exec(source);
  return (choice ? choice.slice(1) : [source]).flatMap((text) => {
    /** @type {(string | number | boolean)[]} */
    const none = [];
    const match = literal.exec(text);
    if (!match) return none;
    if (match[2] !== undefined) return [match[2]];
    return [match[3] !== undefined ? Number(match[3]) : match[4] === "true"];
  });
}

/** @param {Schema} schema @param {string | number | boolean} value @returns {boolean} */
function accepts(schema, value) {
  if ("const" in schema) return schema.const === value;
  if (schema.enum) return schema.enum.includes(value);
  const variants = schema.oneOf ?? schema.anyOf;
  if (variants) return variants.some((/** @type {Schema} */ variant) => accepts(variant, value));
  if (!schema.type) return typeof value !== "number" && typeof value !== "boolean";
  return [schema.type]
    .flat()
    .some((type) => (type === "integer" ? "number" : type) === typeof value);
}

/** @param {Schema} schema @returns {string[]} */
const choicesOf = (schema) => (schema.enum ?? []).filter((/** @type {unknown} */ v) => v !== null);

/** @param {string} name @param {Iterable<string>} candidates */
function nearest(name, candidates) {
  let best;
  let distance = 3;
  for (const candidate of candidates) {
    const next = editDistance(name.toLowerCase(), candidate.toLowerCase(), 2);
    if (next < distance && next < name.length / 2) [best, distance] = [candidate, next];
  }
  return best;
}

/** @param {string} text */
const isCssColor = (text) =>
  /^(?:#|rgb|hsl|hwb|lab|lch|oklab|oklch|color\(|var\()|^(?:red|green|blue|yellow|orange|purple|pink|teal|cyan|brown|black|white|gray|grey|indigo|violet|navy|gold)$/i.test(
    text,
  );

/** @param {string} name `startIcon` → `start-icon`, the name of Astro's slot */
const kebab = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** @param {string[]} lines @param {string} word */
const mentions = (lines, word) =>
  /^[\w:-]+$/.test(word) &&
  lines.some((line) => new RegExp(`(?<![\\w-])${word}(?![\\w-])`).test(line));

/**
 * Slots (Astro) or props that take a snippet or JSX, by name. The reference describes them in
 * prose: "startIcon: …", "avatar and icon: …", "Named slots: title, action.", "control snippet".
 * @param {Pick<ComponentReference, "content">} reference
 */
export function contentNames({ content }) {
  const names = "[a-z][\\w-]*(?:(?:, | and )[a-z][\\w-]*)*";
  const kind = "(?:named )?(?:slots?|snippets?)";
  const heading = new RegExp(`(?:^|; )(${names})(?: ${kind}(?: \\([^)]*\\))?)?:`, "g");
  const phrase = new RegExp(
    `^Named slots: (${names})|(?<![\\w-])(${names}) (?:${kind}\\b|(?:may|can) be|also accept)`,
    "g",
  );
  return new Set(
    content
      .filter((line) => !line.startsWith("No "))
      .flatMap((line) => {
        const headings = [...line.matchAll(heading)];
        return headings.length ? headings : [...line.matchAll(phrase)];
      })
      .flatMap(([, first, second]) => (first ?? second).split(/, | and /))
      // Words of the sentence itself: "a snippet", "one named slot", "No content slots".
      .filter((name) => !/^(?:an?|as|one|optional)$/.test(name)),
  );
}

/** Packages of helpers; the other @claymo packages are component bridges. */
const helperPackages = new Set(["core", "iconify", "mcp"]);

/**
 * What each imported or declared name refers to. Undefined: something that is not Claymo.
 * @param {import("./markup.js").Block[]} scripts
 */
function readNames(scripts) {
  /** `name` is "*" for a namespace. @type {Map<string, { framework: string, name: string, start: number } | undefined>} */
  const names = new Map();
  let imports = 0;
  for (const { text, start } of scripts) {
    for (const [, name] of text.matchAll(/\b(?:function|const|let|class)\s+([A-Z][\w$]*)/g))
      names.set(name, undefined);
    for (const match of text.matchAll(
      /\bimport\s+(type\s+)?([\w$*{][^;"'()]{0,3000}?)\s*\bfrom\s*["']([^"']+)["']/g,
    )) {
      imports++;
      const [statement, type, clause, source] = match;
      const framework = /^@claymo\/([\w-]+)$/.exec(source)?.[1];
      const named = /\{([^}]*)\}/.exec(clause)?.[1] ?? "";
      const offset = start + match.index + statement.indexOf(named);
      for (const part of named.matchAll(/(type\s+)?([\w$]+)(?:\s+as\s+([\w$]+))?/g)) {
        const [, partType, name, alias = name] = part;
        const claymo = framework && !helperPackages.has(framework) && !type && !partType;
        names.set(
          alias,
          claymo
            ? { framework, name, start: offset + part.index + (partType?.length ?? 0) }
            : undefined,
        );
      }
      const namespace = /\*\s*as\s+([\w$]+)/.exec(clause)?.[1];
      for (const [, name] of clause.replace(/\{[^}]*\}/, "").matchAll(/([A-Za-z$][\w$]*)/g))
        if (name !== "as") names.set(name, undefined);
      if (namespace && framework && !helperPackages.has(framework) && !type)
        names.set(namespace, { framework, name: "*", start: start + match.index });
    }
  }
  return { names, imports };
}

/**
 * @param {Framework} framework
 * @param {string} code
 * @returns {{ components: string[], findings: Finding[] }} findings in source order
 */
export function reviewUsage(framework, code) {
  const { elements, scripts, styles } = readMarkup(code, framework);
  const { names, imports } = readNames(scripts);
  const catalog = new Set(listComponents(framework));

  /** @type {(Finding & { start: number })[]} */
  const findings = [];
  const lineAt = makeLineAt(code);
  const ignored = ignoredRulesByLine(code);
  /**
   * @param {number} start
   * @param {Finding["severity"]} severity
   * @param {string} rule
   * @param {string} message
   * @param {string} fix
   */
  const report = (start, severity, rule, message, fix) => {
    const line = lineAt(start);
    if (isIgnored(ignored, line, rule)) return;
    findings.push({ start, line, severity, rule, message, fix });
  };

  /** @param {string} source an import's package, without the scope */
  const works = (source) =>
    // An Astro page can hold Svelte islands; the other bridges only run in their own framework.
    source === framework || (framework === "astro" && source === "svelte");
  /** @param {number} start @param {Framework} source @param {string} name */
  const reportUnknown = (start, source, name) => {
    // "Modal" and "Toast" are keywords of the components that do that job here.
    const words = name.replace(/([a-z])([A-Z])/g, "$1 $2");
    const near = nearest(name, catalog) ?? searchComponents(source, words, 1)[0]?.name;
    report(
      start,
      "error",
      "unknown-component",
      `@claymo/${source} has no ${name}.`,
      near
        ? `Did you mean ${near}? Otherwise call find_components with what you need.`
        : "Call find_components with what you need.",
    );
  };

  for (const imported of names.values()) {
    if (!imported) continue;
    const { framework: source, name, start } = imported;
    if (!works(source)) {
      report(
        start,
        "error",
        "wrong-package",
        `@claymo/${source} does not work in a ${framework} file.`,
        `Import ${name === "*" ? "its components" : name} from "@claymo/${framework}".`,
      );
    } else if (
      /^[A-Z]/.test(name) &&
      !listComponents(/** @type {Framework} */ (source)).includes(name)
    ) {
      reportUnknown(start, /** @type {Framework} */ (source), name);
    }
  }

  /** The Claymo component behind each element. @type {Map<Element, ComponentReference>} */
  const claymo = new Map();
  const missingImports = new Set();
  for (const element of elements) {
    const { name } = element;
    const [scope, member] = name.split(".");
    let source = framework;
    let component = name;
    if (names.has(scope)) {
      const imported = names.get(scope);
      // `<Clay.Button>` needs a namespace, `<Button>` a component.
      if (!imported || !works(imported.framework) || (imported.name === "*") !== !!member) continue;
      source = /** @type {Framework} */ (imported.framework);
      component = member ?? imported.name;
      if (member && !listComponents(source).includes(member)) {
        reportUnknown(element.start, source, member);
        continue;
      }
    } else if (!catalog.has(name)) {
      continue;
    } else if (element.children.some((child) => child.name === "Match")) {
      continue; // Solid's own Switch.
    } else if (imports > 0 && !missingImports.has(name)) {
      missingImports.add(name);
      report(
        element.start,
        "error",
        "missing-import",
        `${name} is used but not imported.`,
        `Add ${name} to the import from "@claymo/${framework}".`,
      );
    }
    if (listComponents(source).includes(component))
      claymo.set(element, referenceOf(source, component));
  }

  /** @param {Element} element @param {...string} wanted */
  const attributeOf = (element, ...wanted) =>
    element.attributes.find(({ name }) =>
      wanted.includes(name.replace(/^(?:bind|attr|prop):/, "")),
    );
  /** @param {Element} element */
  const hasSpread = (element) => element.attributes.some(({ kind }) => kind === "spread");
  /** @param {Element} element @param {string} name */
  const literalOf = (element, name) => {
    const attribute = attributeOf(element, name);
    return attribute && literalValues(attribute, framework)[0];
  };
  /** @param {Element} element @param {string} name */
  const isEmpty = (element, name) => {
    const value = literalOf(element, name);
    return typeof value === "string" && !value.trim();
  };
  /** @param {Element} element */
  const isLabelled = (element) => {
    if (hasSpread(element)) return true;
    for (const name of ["aria-label", "aria-labelledby"])
      if (attributeOf(element, name) && !isEmpty(element, name)) return true;
    for (let up = element.parent; up; up = up.parent)
      if (up.name === "label" || claymo.get(up)?.name === "FormControlLabel") return true;
    const id = literalOf(element, "id");
    return (
      typeof id === "string" && new RegExp(`\\bfor=["']${id.replace(/\W/g, "\\$&")}["']`).test(code)
    );
  };

  for (const element of elements) {
    const reference = claymo.get(element);
    if (reference) {
      checkProps(element, reference);
      checkNames(element, reference);
      if (reference.name === "Chip") checkChip(element, reference);
    } else {
      checkNative(element);
    }
  }
  checkPrimaryActions();
  checkStyles();

  /** @param {Element} element @param {ComponentReference} reference */
  function checkProps(element, reference) {
    const { name, props, events } = reference;
    const own = reference.framework;
    const content = contentNames(reference);
    for (const attribute of element.attributes) {
      if (attribute.kind === "spread") continue;
      const prop = attribute.name.replace(/^(?:bind|prop):/, "");
      const schema = Object.hasOwn(props.properties, prop) ? props.properties[prop] : undefined;
      if (attribute.name.startsWith("bind:")) {
        if (prop === "this" || mentions(documented(reference), attribute.name)) continue;
        if (schema || nativeAttributes.has(prop)) {
          reportBinding(attribute, prop, reference);
          continue;
        }
      }
      if (schema) {
        checkValue(attribute, prop, schema, name);
        continue;
      }
      const callback = /^on[A-Z]/.test(prop);
      if (
        prop.includes(":") ||
        /^(?:aria|data)-/.test(prop) ||
        nativeAttributes.has(prop) ||
        (own !== "astro" && content.has(prop)) ||
        (/^on/.test(prop) && !(callback && own !== "solid"))
      )
        continue;
      if (own === "astro" && content.has(kebab(prop))) {
        report(
          attribute.start,
          "error",
          "unknown-prop",
          `${name} takes ${prop} as a slot in Astro, not as a prop.`,
          `Put the content inside ${name} on an element with slot="${kebab(prop)}".`,
        );
      } else if (callback && own === "astro") {
        report(
          attribute.start,
          "error",
          "unknown-prop",
          `${name} has no ${prop} prop: Astro components render on the server and take no callbacks.`,
          `Listen in a <script>. ${events[0] ?? "Native events bubble from the element."}`,
        );
      } else {
        const near =
          (Object.hasOwn(renamedProps, prop) && renamedProps[prop]) ||
          (callback && mentions(events, prop.toLowerCase()) && prop.toLowerCase()) ||
          nearest(prop, Object.keys(props.properties));
        report(
          attribute.start,
          "error",
          "unknown-prop",
          `${name} has no prop ${prop}.`,
          /^(?:label|text|title|children|content)$/.test(prop) && takesContent(reference)
            ? `Put it between <${name}> and </${name}>.`
            : near
              ? `Use ${near}.`
              : `Call get_components for ${name} and use only the props it lists.`,
        );
      }
    }
    if (hasSpread(element)) return;
    for (const prop of props.required) {
      const empty = /^(?:aria-)?label$/.test(prop) && isEmpty(element, prop);
      if (attributeOf(element, prop) && !empty) continue;
      if (prop === "aria-label" && !empty && attributeOf(element, "aria-labelledby")) {
        report(
          element.start,
          "error",
          "missing-prop",
          `${name} needs aria-label; aria-labelledby does not replace it.`,
          "Write the name in aria-label. The types require it and the matching icon is found by it.",
        );
      } else if (prop === "aria-label") {
        report(
          element.start,
          "error",
          "missing-name",
          `${name} has ${empty ? "an empty" : "no"} aria-label, so screen readers cannot name it.`,
          name === "IconButton"
            ? 'Add aria-label with the action and its object, e.g. aria-label="Delete invoice".'
            : `Add aria-label, e.g. aria-label="${name === "Tabs" ? "Account settings" : "What this is"}".`,
        );
      } else {
        report(
          element.start,
          "error",
          "missing-prop",
          `${name} needs ${prop}${empty ? ", not an empty string" : ""}.`,
          String(props.properties[prop].description ?? `Add ${prop}.`),
        );
      }
    }
  }

  /** Svelte throws when a binding is used that the component does not declare.
   * @param {Attribute} attribute
   * @param {string} prop
   * @param {ComponentReference} reference
   */
  function reportBinding(attribute, prop, { name, props }) {
    const value = attribute.kind === "none" ? prop : attribute.value.trim();
    const pass = value === prop ? `{${prop}}` : `${prop}={${value}}`;
    const callbacks = Object.keys(props.properties).filter((key) => /^on[A-Z]/.test(key));
    const own = `on${prop[0].toUpperCase()}${prop.slice(1)}Change`;
    const callback = [own, prop === "open" ? "onClose" : "onChange"].find((key) =>
      callbacks.includes(key),
    );
    report(
      attribute.start,
      "error",
      "not-bindable",
      `${prop} of ${name} cannot be bound.`,
      callback
        ? `Pass ${pass} and update it in ${callback}.`
        : `Pass ${pass}; ${name} does not change it.`,
    );
  }

  /**
   * @param {Attribute} attribute
   * @param {string} prop
   * @param {Schema} schema
   * @param {string} component
   */
  function checkValue(attribute, prop, schema, component) {
    for (const value of literalValues(attribute, framework)) {
      if (accepts(schema, value) || (value === "" && schema.type === "boolean")) continue;
      const text = String(value);
      const choices = choicesOf(schema);
      if (prop === "color" && (palettes.includes(text) || isCssColor(text))) {
        const role = choices.includes(renamedValues[text]) ? renamedValues[text] : undefined;
        report(
          attribute.start,
          "error",
          "color-role",
          palettes.includes(text)
            ? `"${text}" is a palette, not a color of ${component}.`
            : `color takes a role, not the CSS color "${text}".`,
          palettes.includes(text)
            ? `Set data-palette="${text}" once on <html>, and use one of ${choices.join(", ")} here.`
            : `Use ${role ? `color="${role}", or another role` : "a role"}: ${choices.join(", ")}.`,
        );
      } else if (choices.length) {
        const alias = renamedValues[text];
        const near = choices.includes(alias) ? alias : nearest(text, choices.map(String));
        report(
          attribute.start,
          "error",
          "invalid-value",
          `${component} does not accept ${prop}="${text}".`,
          `${near ? `Use "${near}". ` : ""}Allowed: ${choices.join(", ")}.`,
        );
      } else {
        const wanted = [schema.type ?? "function"].flat().join(" or ");
        report(
          attribute.start,
          "error",
          "invalid-value",
          `${prop} of ${component} is a ${wanted}, not ${typeof value === "string" ? "a string" : `a ${typeof value}`}.`,
          /number|integer|boolean/.test(wanted) && typeof value === "string" && text
            ? `Write ${prop}={${text}}.`
            : `Pass a ${wanted}.`,
        );
      }
    }
  }

  /** Visible names: fields and buttons. @param {Element} element @param {ComponentReference} reference */
  function checkNames(element, { name }) {
    if (
      name === "TextField" &&
      (!attributeOf(element, "label") || isEmpty(element, "label")) &&
      !isLabelled(element)
    ) {
      const placeholder = attributeOf(element, "placeholder");
      report(
        (placeholder ?? element).start,
        "error",
        "missing-label",
        placeholder
          ? "The placeholder is the only label. It disappears while typing."
          : "TextField has no label.",
        "Add label with the name of the field; keep placeholder for an example value, if any.",
      );
    }
    const wordless =
      name === "Button" &&
      !element.dynamic &&
      !attributeOf(element, "children", "innerHTML", "textContent", "set:html", "set:text") &&
      [element, ...descendants(element)].every(({ text, dynamic }) => !text.trim() && !dynamic) &&
      descendants(element).every((child) => /^[a-z]/.test(child.name) && child.name !== "img");
    if (wordless && !isLabelled(element)) {
      report(
        element.start,
        "error",
        "missing-name",
        element.children.length || attributeOf(element, "icon")
          ? "Button shows only an icon and has no name."
          : "Button has no text and no name.",
        "Add a word next to the icon, or use IconButton with an aria-label.",
      );
    }
  }

  /** @param {Element} element @param {ComponentReference} reference */
  function checkChip(element, { framework: own }) {
    if (hasSpread(element)) return;
    const wrapper =
      element.parent &&
      (["a", "button"].includes(element.parent.name) ||
        claymo.get(element.parent)?.name === "Button");
    const handled = attributeOf(element, "onclick", "onClick");
    const clickable = attributeOf(element, "clickable");
    const pretends =
      attributeOf(
        element,
        "role",
        "tabindex",
        "aria-pressed",
        "href",
        "on:click",
        "onkeydown",
        "onKeyDown",
      ) ??
      element.attributes.find(
        ({ name, value }) => name === "style" && /cursor["']?\s*:\s*["']?pointer/.test(value),
      );
    if (wrapper || (!handled && !clickable && pretends)) {
      report(
        (wrapper ? element : /** @type {Attribute} */ (pretends)).start,
        "error",
        "chip-as-button",
        "This Chip is a flat label but is used as something to press.",
        own === "astro"
          ? "Use Button for an action or link. For a filter, set clickable on the Chip and listen for click."
          : `Use Button for an action or link. For a filter, give the Chip its own ${own === "solid" ? "onClick" : "onclick"}.`,
      );
    } else if (
      clickable &&
      !handled &&
      own !== "astro" &&
      literalValues(clickable, framework)[0] !== false
    ) {
      report(
        clickable.start,
        "error",
        "chip-as-button",
        "clickable raises the Chip, but nothing happens when it is pressed.",
        `Add ${own === "solid" ? "onClick" : "onclick"}, or remove clickable to show a flat label.`,
      );
    }
  }

  /** @param {Element} element */
  function checkNative(element) {
    const { name } = element;
    const type = name === "input" ? literalOf(element, "type") : undefined;
    const replacement = nativeReplacements[type ? `input type=${type}` : name];
    if (replacement && catalog.has(replacement.component)) {
      report(
        element.start,
        "warning",
        "native-control",
        `A native <${name}${type ? ` type="${type}"` : ""}> does not match the other controls.`,
        replacement.fix,
      );
    }
    const placeholder =
      name === "input" || name === "textarea" ? attributeOf(element, "placeholder") : undefined;
    if (placeholder && !isLabelled(element)) {
      report(
        placeholder.start,
        "error",
        "missing-label",
        "The placeholder is the only label. It disappears while typing.",
        "Use TextField with label; keep placeholder for an example value, if any.",
      );
    }
  }

  function checkPrimaryActions() {
    /** First primary Button of each view. @type {Map<Element | undefined, Element>} */
    const first = new Map();
    for (const element of elements) {
      if (claymo.get(element)?.name !== "Button" || hasSpread(element)) continue;
      const variant = attributeOf(element, "variant");
      const color = attributeOf(element, "color");
      if (variant && literalOf(element, "variant") !== "contained") continue;
      if (color && literalOf(element, "color") !== "primary") continue;
      if (attributeOf(element, "hidden", "aria-pressed")) continue;
      let always = !element.conditional;
      let view = element.parent;
      let root = element;
      for (; view; view = view.parent) {
        const name = claymo.get(view)?.name;
        if (name === "ButtonGroup" || (!name && conditionalElements.has(view.name))) always = false;
        if (view.name === "form" || (name && viewComponents.has(name))) break;
        if (view.conditional) always = false;
        root = view;
      }
      if (!always) continue;
      // In Solid every separate piece of JSX is its own view.
      const scope = view ?? (framework === "solid" ? root : undefined);
      const other = first.get(scope);
      if (!other) {
        first.set(scope, element);
        continue;
      }
      report(
        element.start,
        "warning",
        "one-primary-action",
        `This is a second contained primary Button in the same view (the first is on line ${lineAt(other.start)}).`,
        'Keep the most important one; set variant="outlined" or "text" on the others.',
      );
    }
  }

  function checkStyles() {
    for (const { text, start } of styles) {
      checkCssDeclarations(readDeclarations(text), start, report);
      checkCssSelectors(text, start, report, false);
    }
    for (const element of elements) {
      for (const { name, kind, value, valueStart } of element.attributes) {
        const directive = /^style:([\w-]+)$/.exec(name)?.[1];
        if (directive) {
          const literal = literalValues({ name, kind, value, start: 0, valueStart }, framework)[0];
          if (typeof literal === "string")
            checkCssDeclarations(
              [{ property: directive, value: literal, index: 0, rule: topRule() }],
              valueStart,
              report,
            );
        } else if (name === "style" && kind === "string") {
          checkCssDeclarations(readDeclarations(value), valueStart, report);
        } else if (name === "style" && kind === "expression") {
          const rule = topRule();
          const pairs = value.matchAll(/["']?([\w-]+)["']?\s*:\s*(["'`])((?:(?!\2)[\s\S])*)\2/g);
          checkCssDeclarations(
            [...pairs].map((pair) => ({
              property: kebab(pair[1]),
              value: pair[3],
              index: pair.index,
              rule,
            })),
            valueStart,
            report,
          );
        }
      }
    }
  }

  return {
    components: [...new Set([...claymo.values()].map(({ name }) => name))].sort(),
    findings: findings
      .sort((a, b) => a.start - b.start)
      .map(({ start: _start, ...finding }) => finding),
  };
}

/**
 * Static review of a standalone CSS stylesheet used alongside Claymo.
 * @param {string} source
 * @returns {{ components: string[], findings: Finding[] }}
 */
export function reviewCss(source) {
  const lineAt = makeLineAt(source);
  const ignored = ignoredRulesByLine(source);
  /** @type {(Finding & { start: number })[]} */
  const findings = [];
  /** @param {number} start @param {Finding["severity"]} severity @param {string} rule @param {string} message @param {string} fix */
  const report = (start, severity, rule, message, fix) => {
    const line = lineAt(start);
    if (isIgnored(ignored, line, rule)) return;
    findings.push({ start, line, severity, rule, message, fix });
  };
  checkCssDeclarations(readDeclarations(source), 0, report);
  checkCssSelectors(source, 0, report, true);
  return {
    components: [],
    findings: findings
      .sort((a, b) => a.start - b.start)
      .map(({ start: _start, ...finding }) => finding),
  };
}

/** @param {string} source */
function makeLineAt(source) {
  const lineStarts = [0];
  for (const { index } of source.matchAll(/\n/g)) lineStarts.push(index + 1);
  /** @param {number} position */
  return (position) => lineStarts.findLastIndex((start) => start <= position) + 1;
}

/**
 * Extracts `claymo-ignore: <rule[, rule2]>` suppression directives per 1-indexed line.
 * @param {string} source
 * @returns {Map<number, Set<string>>}
 */
function ignoredRulesByLine(source) {
  /** @type {Map<number, Set<string>>} */
  const map = new Map();
  const lines = source.split("\n");
  const pattern =
    /(?:<!--|\/\*|\/\/)\s*claymo-ignore(?:\s*:\s*|\s+)([a-z0-9-]+(?:\s*,\s*[a-z0-9-]+)*)/gi;
  for (let i = 0; i < lines.length; i++) {
    for (const match of lines[i].matchAll(pattern)) {
      const set = map.get(i + 1) ?? new Set();
      for (const rule of match[1].split(",")) {
        const trimmed = rule.trim().toLowerCase();
        if (trimmed) set.add(trimmed);
      }
      map.set(i + 1, set);
    }
  }
  return map;
}

/** @param {Map<number, Set<string>>} ignored @param {number} line @param {string} rule */
function isIgnored(ignored, line, rule) {
  return Boolean(ignored.get(line)?.has(rule) || ignored.get(line - 1)?.has(rule));
}

/** Replaces CSS comments and strings with spaces (keeping newlines) so character offsets stay exact.
 * @param {string} text
 */
function maskCssTrivia(text) {
  return text.replace(/\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, (match) =>
    match.replace(/[^\n]/g, " "),
  );
}

/**
 * @param {string} text
 * @param {number} offset
 * @param {(start: number, severity: Finding["severity"], rule: string, message: string, fix: string) => void} report
 * @param {boolean} standalone
 */
function checkCssSelectors(text, offset, report, standalone) {
  const masked = maskCssTrivia(text);
  for (const match of masked.matchAll(/\.clay-[a-z0-9-]+__[a-z0-9-]+/g)) {
    report(
      offset + match.index,
      "warning",
      "internal-css-override",
      `Targeting internal selector ${match[0]} couples styles to Claymo's internal markup.`,
      "Style the public root class or override --clay-* custom properties instead of internal __* elements.",
    );
  }
  if (standalone) {
    for (const match of masked.matchAll(
      /(?:^|[\s,}>+~])\.(sr-only|visually-hidden)(?=[\s,{:.])/g,
    )) {
      const dot = match.index + match[0].indexOf(".");
      report(
        offset + dot,
        "warning",
        "duplicate-sr-only",
        `Custom .${match[1]} duplicates Claymo's public screen-reader utility.`,
        "Use .clay-sr-only, .clay-sr-only--focusable, or the VisuallyHidden component instead.",
      );
    }
  }
}

/**
 * @param {ReturnType<typeof readDeclarations>} declarations
 * @param {number} offset
 * @param {(start: number, severity: Finding["severity"], rule: string, message: string, fix: string) => void} report
 */
function checkCssDeclarations(declarations, offset, report) {
  const limited = new Set(
    declarations.flatMap(({ property, rule }) =>
      /^max-(?:width|inline-size)$/.test(property) ? [rule] : [],
    ),
  );
  for (const { property, value, index, rule } of declarations) {
    const at = offset + index;
    const hex = /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b/i.exec(
      value.replace(/(?:var|url)\([^)]*\)/g, ""),
    );
    if (hex && !property.startsWith("--")) {
      report(
        at,
        "warning",
        "hard-coded-color",
        `${hex[0]} stays the same in dark mode and in every palette.`,
        "Use a token: var(--clay-ink), var(--clay-surface), var(--clay-page), var(--clay-edge) or var(--clay-primary-ink).",
      );
    }
    const wide =
      !rule.wide &&
      (fixedWidth(property, value, limited.has(rule)) ||
        /(?<!min\()minmax\(\s*(\d+(?:\.\d+)?)(px|rem)\s*,/.exec(value));
    if (wide && Number(wide[1]) * (wide[2] === "rem" ? 16 : 1) > 320) {
      report(
        at,
        "warning",
        "fixed-width",
        `${wide[1]}${wide[2]} does not fit a 320px wide screen.`,
        wide[0].startsWith("minmax")
          ? `Use minmax(min(100%, ${wide[1]}${wide[2]}), 1fr).`
          : `Use width: 100% with max-width: ${wide[1]}${wide[2]}.`,
      );
    }
    if (
      /^outline(?:-style|-width)?$/.test(property) &&
      /^(?:none|0(?:px)?)(?:\s*!important)?$/.test(value) &&
      !rule.passive
    ) {
      report(
        at,
        "error",
        "focus-ring",
        "Removing the outline hides keyboard focus.",
        "Delete this line. Claymo draws a 3px focus ring on :focus-visible.",
      );
    }
  }
}

/** Every text of the reference that can document a `bind:`. @param {ComponentReference} reference */
const documented = ({ content, events, props }) => [
  ...content,
  ...events,
  ...Object.values(props.properties).map(({ description }) => String(description ?? "")),
];

/** @param {ComponentReference} reference */
const takesContent = ({ content }) =>
  content.some((line) => /^(?:default slot|children)\b/i.test(line));

/** @param {string} property @param {string} value @param {boolean} limited by a max-width */
function fixedWidth(property, value, limited) {
  const fixed = limited ? /^min-(?:width|inline-size)$/ : /^(?:min-)?(?:width|inline-size)$/;
  return fixed.test(property) ? /^(\d+(?:\.\d+)?)(px|rem)$/.exec(value) : null;
}

/** @param {Element} element @returns {Element[]} */
const descendants = (element) =>
  element.children.flatMap((child) => [child, ...descendants(child)]);
