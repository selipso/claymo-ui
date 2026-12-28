import { getLocale, setIconResolver } from "@claymo/core";
import { rankMatches, searchEntry, searchText } from "@claymo/core/input";
import { aliases, icons as bundled } from "./icons.generated.js";
import {
  concepts,
  connectors,
  creatable,
  fillers,
  idioms,
  international,
  newWords,
  nounFirst,
  nounForms,
  statements,
  verbLast,
  wholeOnly,
  withoutIcon,
} from "./words.js";

/** @typedef {import("@claymo/core").IconData} IconData */
/** @typedef {import("./words.js").Concept} Concept */
/** @typedef {{ target: string, action: boolean }} Meaning `target`: a concept or an icon name. */
/**
 * One language, prepared for lookups: every list of words.js as normalized text.
 * @typedef {object} Language
 * @property {Map<string, Meaning>} words
 * @property {number} longest Tokens in the longest entry.
 * @property {boolean} plurals Whether a plural in -s may stand for a singular entry.
 * @property {Set<string>} fillers
 * @property {Set<string>} connectors
 * @property {Set<string>} statements
 * @property {Set<string>} wholeOnly
 * @property {Set<string>} nounForms
 * @property {Set<string>} withoutIcon
 * @property {Set<string>} idioms
 * @property {Set<string>} newWords
 * @property {Set<string>} creatable
 */

const known = /** @type {Record<string, Concept>} */ (concepts);
/** @type {Map<string, IconData>} */
const icons = new Map(Object.entries(bundled).map(([name, icon]) => [`lucide:${name}`, icon]));

/** Lucide names in lower case are as good as concept names: `icon="trash"`. */
const conceptOfIcon = new Map(Object.entries(known).map(([name, { icon }]) => [icon, name]));

const pluralLanguages = new Set(["en", "es", "fr", "pt"]);
const cjk = /[\u3040-\u30ff\u3400-\u9fff]/;
const kana = /[\u3040-\u30ff]/;
/** Longer text is prose. */
const maxLength = 60;
const maxTokens = 6;
const maxCacheSize = 2000;

/** @type {Map<string, Language> | undefined} */
let languages;
/** The app's languages, when it told `enableIcons`. @type {string[] | undefined} */
let appLanguages;
/** Answers for `cacheLocale`; most labels repeat on every page. @type {Map<string, string | undefined>} */
const cache = new Map();
let cacheLocale = "";

/**
 * Lower-case words without accents or punctuation. Chinese and Japanese don't separate words, so a
 * label in them is one token.
 * @param {string} text
 * @returns {string[]}
 */
function tokensOf(text) {
  const tokens = searchText(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return cjk.test(text) && tokens.length ? [tokens.join("")] : tokens;
}

// searchText splits Hangul into letters, so the ending is normalized the same way.
const koreanDo = new RegExp(`(.)${searchText("하기")}(?= |$)`, "g");

/**
 * A key without the Arabic article or a "do" ending. Looked up after the key itself, because the
 * ending can matter: 注文 is an order, 注文する places one.
 * @param {string} key
 */
const loosen = (key) =>
  key
    .replace(/(?:する|します)$/, "")
    .replace(/(^| )ال(?=..)/g, "$1")
    .replace(koreanDo, "$1");

/** @param {string} text */
const keyOf = (text) => tokensOf(text).join(" ");

/** @param {string} code */
function createLanguage(code) {
  /** @param {Record<string, string[]>} lists */
  const setOf = (lists) => new Set((lists[code] ?? []).map(keyOf));
  /** @type {Language} */
  const language = {
    words: new Map(),
    longest: 1,
    plurals: pluralLanguages.has(code),
    fillers: setOf(fillers),
    connectors: setOf(connectors),
    statements: setOf(statements),
    wholeOnly: setOf(wholeOnly),
    nounForms: setOf(nounForms),
    withoutIcon: setOf(withoutIcon),
    idioms: setOf(idioms),
    newWords: setOf(newWords),
    creatable: setOf(creatable),
  };
  return language;
}

/**
 * @param {Language} language
 * @param {string} word
 * @param {Meaning} meaning
 */
function addWord(language, word, meaning) {
  const tokens = tokensOf(word);
  language.words.set(tokens.join(" "), meaning);
  language.longest = Math.max(language.longest, tokens.length);
}

/** Built on the first lookup, so importing this module costs nothing. */
function getLanguages() {
  if (languages) return languages;
  languages = new Map([["en", createLanguage("en")]]);
  for (const [name, { action = false, words }] of Object.entries(known)) {
    const meaning = { target: name, action };
    for (const [code, list] of Object.entries(words)) {
      let language = languages.get(code);
      if (!language) languages.set(code, (language = createLanguage(code)));
      if (code === "en") addWord(language, name, meaning);
      for (const word of list) addWord(language, word, meaning);
    }
  }
  // Second, so that a loosened word never takes the place of one that is written that way.
  for (const { words } of languages.values())
    for (const [key, meaning] of words)
      if (!words.has(loosen(key))) words.set(loosen(key), meaning);
  return languages;
}

/**
 * @param {Language} language
 * @param {string} key
 * @returns {Meaning | undefined}
 */
function lookUp({ words, plurals }, key) {
  const meaning = words.get(key) ?? words.get(loosen(key));
  if (meaning || !plurals || key.length < 4 || !key.endsWith("s")) return meaning;
  const singular = words.get(key.slice(0, -1));
  return singular?.action ? undefined : singular;
}

/**
 * @param {Language} language
 * @param {string} key
 */
const isSilenced = ({ words, withoutIcon }, key) =>
  withoutIcon.has(key) || (!words.has(key) && withoutIcon.has(loosen(key)));

/**
 * What a run of tokens inside a longer label means.
 * @param {Language} language
 * @param {string[]} tokens
 * @param {number} start
 * @param {number} end
 */
function lookUpPart(language, tokens, start, end) {
  const key = tokens.slice(start, end).join(" ");
  const { wholeOnly } = language;
  if (wholeOnly.has(key) || wholeOnly.has(loosen(key)) || wholeOnly.has(key.replace(/s$/, "")))
    return undefined;
  return lookUp(language, key);
}

/**
 * Reads a label from left to right, taking the longest known phrase each time. Fillers that belong
 * to no phrase are dropped: "mot de passe" keeps its "de".
 * @param {Language} language
 * @param {string[]} tokens
 * @returns {{ key: string, meaning: Meaning | undefined }[]}
 */
function partsOf(language, tokens) {
  const parts = [];
  for (let start = 0; start < tokens.length;) {
    let end = Math.min(tokens.length, start + language.longest);
    let meaning;
    while (end > start && !(meaning = lookUpPart(language, tokens, start, end))) end--;
    end = Math.max(end, start + 1);
    const key = tokens.slice(start, end).join(" ");
    if (meaning || !language.fillers.has(key)) parts.push({ key, meaning });
    start = end;
  }
  return parts;
}

/**
 * Whether "new" asks to create something: "New project" does, "New York" and "New messages" don't.
 * @param {Language} language
 * @param {string[]} tokens The words after it.
 */
function isCreatable(language, tokens) {
  if (!tokens.length || /[^s]s$/.test(/** @type {string} */ (tokens.at(-1)))) return false;
  return partsOf(language, tokens).every(
    ({ key, meaning }) => meaning || language.creatable.has(key),
  );
}

/**
 * The verb that leads (or, in `verbLast` languages, closes) a label.
 * @param {string} code
 * @param {Language} language
 * @param {string[]} tokens
 * @param {Language} [except] Its words don't count: "Downloads the report" is no French command.
 * @returns {Meaning | undefined}
 */
function findVerb(code, language, tokens, except) {
  /** @param {number} start @param {number} end */
  const verbAt = (start, end) => {
    const key = tokens.slice(start, end).join(" ");
    if (language.nounForms.has(key) || except?.words.has(key)) return undefined;
    if (language.newWords.has(key) && !isCreatable(language, tokens.slice(end))) return undefined;
    const meaning = lookUpPart(language, tokens, start, end);
    return meaning?.action ? meaning : undefined;
  };
  if (verbLast.has(code)) {
    // "Speichern und schließen": the first of two verbs is the one that matters.
    const joint = tokens.findIndex((token, index) => index > 0 && language.connectors.has(token));
    const end = joint < 0 ? tokens.length : joint;
    for (let start = Math.max(0, end - language.longest); start < end; start++) {
      const verb = verbAt(start, end);
      if (verb) return verb;
    }
  }
  // "Sort code" and "Apply for a job" start with a verb that is not the command.
  for (let end = 2; end <= tokens.length; end++)
    if (language.idioms.has(tokens.slice(0, end).join(" "))) return undefined;
  for (let end = Math.min(tokens.length, language.longest); end > 0; end--) {
    const verb = verbAt(0, end);
    if (verb) return verb;
  }
  return undefined;
}

/**
 * The main noun of a short label: "Billing settings" is about settings.
 * @param {string} code
 * @param {Language} language
 * @param {string[]} tokens
 * @param {number} unknownAllowed
 * @returns {Meaning | undefined}
 */
function findNoun(code, language, tokens, unknownAllowed) {
  if (tokens.some((token) => language.connectors.has(token))) return undefined;
  const parts = partsOf(language, tokens);
  if (parts.length > 3) return undefined;
  if (parts.filter(({ meaning }) => !meaning).length > unknownAllowed) return undefined;
  // A verb is no subject, except in its noun form: "Notifications, 3 new" is not about adding.
  const matches = parts.flatMap(({ key, meaning }) =>
    meaning && (!meaning.action || language.nounForms.has(key)) ? [meaning] : [],
  );
  return nounFirst.has(code) ? matches[0] : matches.at(-1);
}

/**
 * Chinese and Japanese: a Chinese verb opens the label, everything else closes it.
 * @param {string} token
 * @param {string} locale
 * @returns {Meaning | undefined}
 */
function findCjk(token, locale) {
  if (token.length > 12) return undefined;
  const codes = kana.test(token) ? ["ja"] : locale === "ja" ? ["ja", "zh"] : ["zh", "ja"];
  const choices = codes.map((code) => /** @type {Language} */ (getLanguages().get(code)));
  // With neither language set, silencing the label in one of them is enough.
  const decisive = codes.includes(locale) ? choices.slice(0, 1) : choices;
  if (decisive.some((language) => isSilenced(language, token))) return undefined;
  for (const language of choices) {
    const meaning = lookUp(language, token);
    if (meaning) return meaning;
  }
  for (const [index, language] of choices.entries()) {
    if ([...language.connectors].some((word) => token.includes(word))) continue;
    for (let length = token.length - 1; codes[index] === "zh" && length > 1; length--) {
      const start = token.slice(0, length);
      const meaning = language.words.get(start);
      if (meaning?.action && !language.wholeOnly.has(start) && !language.nounForms.has(start))
        return meaning;
    }
    for (let start = 1; start < token.length - 1; start++) {
      const end = token.slice(start);
      const meaning = lookUp(language, end);
      if (meaning && !language.wholeOnly.has(loosen(end))) return meaning;
    }
  }
  return undefined;
}

/**
 * The meaning that all of the given languages agree on, among those that know the label. "Bericht"
 * is a report in German and a message in Dutch, so it means nothing until a locale is set.
 * @param {Iterable<string>} codes
 * @param {(language: Language, code: string) => Meaning | undefined} find
 */
function findElsewhere(codes, find) {
  /** @type {Meaning | undefined} */
  let found;
  for (const code of codes) {
    const language = getLanguages().get(code);
    const meaning = language && find(language, code);
    if (!meaning) continue;
    if (found && found.target !== meaning.target) return undefined;
    found = meaning;
  }
  return found;
}

/** Stands for a word that cannot be English; no entry matches it. */
const foreignWord = "\u2d63";

/**
 * Lookups ignore accents, but English has none: "Résumé" is not "resume".
 * @param {string} text
 */
const englishTokensOf = (text) =>
  tokensOf(
    text
      .normalize("NFD")
      .replace(/[\p{L}\p{M}]+/gu, (word) => (/[a-z]\p{M}/iu.test(word) ? foreignWord : word)),
  );

/**
 * @param {string} text
 * @param {string} locale A language code without region.
 * @returns {string | undefined} A concept or an icon name.
 */
function findTarget(text, locale) {
  // `icon="map"` and `icon="sun"` name a concept or its drawing in every language.
  if (Object.hasOwn(known, text)) return text;
  const drawn = conceptOfIcon.get(text);
  if (drawn) return drawn;
  if (text.length > maxLength) return undefined;
  const tokens = tokensOf(text);
  if (!tokens.length || tokens.length > maxTokens) return undefined;

  const table = getLanguages();
  const english = /** @type {Language} */ (table.get("en"));
  const ownCode = table.has(locale) ? locale : "en";
  const own = /** @type {Language} */ (table.get(ownCode));
  const key = tokens.join(" ");
  if (isSilenced(own, key)) return undefined;
  if (cjk.test(text)) return findCjk(key, locale)?.target;

  const englishTokens = englishTokensOf(text);
  /** @param {Language} language */
  const wordsIn = (language) => (language === english ? englishTokens : tokens);
  /** @param {Language} language */
  const whole = (language) => {
    const words = wordsIn(language);
    return (
      lookUp(language, words.join(" ")) ??
      lookUp(language, words.filter((word) => !language.fillers.has(word)).join(" "))
    );
  };
  const exact = whole(own);
  if (exact) return exact.target;

  // English is the default, so labels may be in any language until the app sets a locale. After
  // that a word its language lacks is unknown: Spanish "cerca" is "near", not Italian for "search".
  const others = (appLanguages ?? (own === english ? [...table.keys()] : [])).filter(
    (code) => code !== ownCode,
  );
  if (others.includes("en") && isSilenced(english, key)) return undefined;
  const elsewhere = findElsewhere(others, whole);
  if (elsewhere) return elsewhere.target;
  // What remains English everywhere: values of the `icon` prop, and loanwords such as "Dashboard".
  if (own !== english && (/^[a-z0-9]+(?:[ -][a-z0-9]+)*$/.test(text) || international.has(key)))
    return whole(english)?.target;

  // "Save 20%" is an offer and "Saved. Close this tab." a message, not commands.
  if (/[%$€£¥]|[.!?]\s+\S/.test(text)) return undefined;

  /** @param {Language} language @param {string} code */
  const phrase = (language, code) => {
    const words = wordsIn(language);
    if (words.some((word) => language.statements.has(word))) return undefined;
    // Outside the app's own language every word must be known, or names would match.
    const foreign = language !== own;
    return (
      findVerb(code, language, words, foreign ? own : undefined) ??
      findNoun(code, language, words, foreign ? 0 : 1)
    );
  };
  return (phrase(own, ownCode) ?? findElsewhere(others, phrase))?.target;
}

/** @param {string} text */
function cachedTarget(text) {
  const locale = getLocale();
  if (locale !== cacheLocale || cache.size >= maxCacheSize) {
    cache.clear();
    cacheLocale = locale;
  }
  if (cache.has(text)) return cache.get(text);
  const target = findTarget(text, languageOf(locale));
  cache.set(text, target);
  return target;
}

/** @param {string} locale */
const languageOf = (locale) => /** @type {string} */ (locale.toLowerCase().split("-")[0]);

/**
 * @param {string} name `lucide:trash`, a former Lucide name, or a name given to `addIcons`.
 * @returns {IconData | undefined}
 */
function iconByName(name) {
  const icon = icons.get(name);
  if (icon || !name.startsWith("lucide:")) return icon;
  const former = name.slice("lucide:".length);
  return Object.hasOwn(aliases, former) ? icons.get(`lucide:${aliases[former]}`) : undefined;
}

/** @type {typeof import("./index.js").resolveIcon} */
export function resolveIcon(text) {
  const named = iconByName(text);
  if (named) return named;
  const target = cachedTarget(text);
  if (target === undefined) return undefined;
  return iconByName(Object.hasOwn(known, target) ? `lucide:${known[target]?.icon}` : target);
}

/** @type {typeof import("./index.js").iconConcept} */
export function iconConcept(text) {
  return cachedTarget(text);
}

/** @type {typeof import("./index.js").addIcons} */
export function addIcons(added) {
  for (const [name, icon] of Object.entries(added)) icons.set(name, icon);
}

/** @type {typeof import("./index.js").defineIconWords} */
export function defineIconWords(locale, words) {
  const code = languageOf(locale);
  const table = getLanguages();
  let language = table.get(code);
  if (!language) table.set(code, (language = createLanguage(code)));
  for (const [word, target] of Object.entries(words)) {
    const key = keyOf(word);
    if (target === false) {
      language.withoutIcon.add(key);
      continue;
    }
    const concept = Object.hasOwn(known, target) ? known[target] : undefined;
    if (!concept && !iconByName(target))
      throw new RangeError(
        `defineIconWords: "${target}" is neither a concept nor an icon. iconConcepts() lists the concepts; register your own icons with addIcons() first.`,
      );
    language.withoutIcon.delete(key);
    const meaning = { target, action: concept?.action ?? false };
    addWord(language, word, meaning);
    if (!language.words.has(loosen(key))) language.words.set(loosen(key), meaning);
  }
  cache.clear();
}

/** @type {typeof import("./index.js").enableIcons} */
export function enableIcons({ icons: added = {}, words = {}, locales } = {}) {
  appLanguages = locales && [...new Set(locales.map(languageOf))];
  cache.clear();
  addIcons(added);
  for (const [locale, entries] of Object.entries(words)) defineIconWords(locale, entries);
  setIconResolver(resolveIcon);
}

/** @type {import("./index.js").IconConcept[] | undefined} */
let conceptList;

/** @type {typeof import("./index.js").iconConcepts} */
export function iconConcepts() {
  return (conceptList ??= Object.entries(known).map(([name, { icon, words }]) => ({
    name,
    icon: `lucide:${icon}`,
    words: words.en,
  })));
}

/** @type {Map<import("./index.js").IconConcept, import("@claymo/core/input").SearchEntry> | undefined} */
let searchEntries;

/** @type {typeof import("./index.js").searchIcons} */
export function searchIcons(query, limit = 10) {
  searchEntries ??= new Map(
    iconConcepts().map((concept) => [
      concept,
      searchEntry(concept.name.replaceAll("-", " "), [
        concept.icon.slice("lucide:".length),
        ...Object.values(/** @type {Concept} */ (known[concept.name]).words).flat(),
      ]),
    ]),
  );
  const entries = searchEntries;
  return rankMatches(entries.keys(), query, (concept) => {
    return /** @type {import("@claymo/core/input").SearchEntry} */ (entries.get(concept));
  }).slice(0, limit);
}
