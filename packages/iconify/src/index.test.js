import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { iconMarkup, setIconResolver, setLocale } from "@claymo/core";
import { searchText } from "@claymo/core/input";
import {
  addIcons,
  defineIconWords,
  enableIcons,
  iconConcept,
  iconConcepts,
  resolveIcon,
  searchIcons,
} from "./index.js";
import { icons } from "./icons.generated.js";
import { concepts, international, nounForms, wholeOnly, withoutIcon } from "./words.js";

afterEach(() => {
  setLocale("en");
  setIconResolver(undefined);
});

/** @param {Record<string, string | undefined>} labels */
function expectConcepts(labels) {
  const actual = Object.fromEntries(
    Object.keys(labels).map((label) => [label, iconConcept(label)]),
  );
  assert.deepEqual(actual, labels);
}

test("English labels resolve by word, leading verb or main noun", () => {
  expectConcepts({
    Save: "save",
    "  SAVE changes… ": "save",
    "Save and close": "save",
    "Delete account": "delete",
    "Delete 3 files": "delete",
    "Move to trash": "delete",
    "Remove filter": "remove",
    Cancel: "close",
    "Log in": "login",
    "Sign in with Google": "login",
    "Sign up": "add-user",
    "Create account": "add-user",
    "Create project": "add",
    "New message": "compose",
    "Add to cart": "add-to-cart",
    "Copy link": "copy",
    "Back to dashboard": "back",
    "Next month": "next",
    "Open settings": "settings",
    "Billing settings": "settings",
    "Payment settings": "settings",
    "Payment method": "payment",
    "Your cart": "cart",
    "Email address": "email",
    "Work email address": "email",
    "Shipping address": "location",
    "Phone number": "phone",
    "Forgot password?": "password",
    "Terms of service": "legal",
    "What's new": "announcement",
    "Team members": "users",
    "add-to-cart": "add-to-cart",
  });
});

test("unknown and ambiguous labels stay without an icon", () => {
  const labels = [
    ..."One|Two|Item 1|Paper|Card|Badge|New|Plus|Standard|Large|Monday|France|Acme".split("|"),
    ..."Go to security|Search is unavailable|Upload failed|Save 20%|Save $5".split("|"),
    ..."Start free trial|Time zone|System requirements|Full name".split("|"),
    ..."Ada Lovelace|Katy Price|Keith Moon|Johnny Cash|Penny Banks|Tim Cook|Will Smith".split("|"),
    ..."Saved. You can close this tab.|Your file is ready to download from the page".split("|"),
    ..."Hell|Pasta|Bericht|42|!|".split("|"),
    "constructor",
    "toString",
  ];
  assert.deepEqual(
    labels.filter((label) => resolveIcon(label)),
    [],
  );
});

test("other languages work before a locale is set, each with its own word order", () => {
  expectConcepts({
    Guardar: "save",
    "Guardar cambios": "save",
    "Eliminar cuenta": "delete",
    "Cerrar sesión": "logout",
    CONFIGURACION: "settings",
    "Configuración de la cuenta": "settings",
    "Correo electrónico": "email",
    "Se connecter": "login",
    "Mot de passe": "password",
    "Paramètres du compte": "settings",
    "Ajouter au panier": "add-to-cart",
    "Änderungen speichern": "save",
    "Konto löschen": "delete",
    "Speichern und schließen": "save",
    "Zurück zur Übersicht": "back",
    Schliessen: "close",
    "Salvar alterações": "save",
    "Finalizar compra": "buy",
    "Salva modifiche": "save",
    "Wijzigingen opslaan": "save",
    保存: "save",
    変更を保存する: "save",
    アカウント設定: "settings",
    保存更改: "save",
    账户设置: "settings",
    前往安全: undefined,
    "변경사항 저장": "save",
    저장하기: "save",
    "계정 삭제": "delete",
    "حفظ التغييرات": "save",
    الإعدادات: "settings",
    "تسجيل الخروج": "logout",
  });
});

test("a locale decides words that languages disagree on, and region is ignored", () => {
  assert.equal(iconConcept("Cerca"), "search");
  setLocale("es-MX");
  assert.equal(iconConcept("Cerca"), undefined);
  assert.equal(iconConcept("Guardar cambios"), "save");
  setLocale("de");
  assert.equal(iconConcept("Bericht"), "analytics");
  assert.equal(iconConcept("Hell"), "light-mode");
  setLocale("nl");
  assert.equal(iconConcept("Bericht"), "message");
});

test("within a language no word means two things, and no icon stands for two concepts", () => {
  const key = (word) => searchText(word).replace(/[^\p{L}\p{N}]+/gu, " ");
  const clashes = [];
  const meanings = new Map();
  const symbols = new Map();
  for (const [name, { icon, words }] of Object.entries(concepts)) {
    if (symbols.has(icon)) clashes.push(`${icon}: ${symbols.get(icon)}, ${name}`);
    symbols.set(icon, name);
    for (const [locale, list] of Object.entries(words))
      for (const word of locale === "en" ? [name, ...list] : list) {
        const id = `${locale} ${key(word)}`;
        if ((meanings.get(id) ?? name) !== name)
          clashes.push(`${id}: ${meanings.get(id)}, ${name}`);
        meanings.set(id, name);
      }
  }
  assert.deepEqual(clashes, []);
  // The exception lists only name words of the table, so a renamed word cannot linger there.
  for (const lists of [wholeOnly, nounForms])
    for (const [locale, list] of Object.entries(lists))
      for (const word of list)
        assert.ok(meanings.has(`${locale} ${key(word)}`), `${locale} ${word}`);
});

test("every word of the table resolves to its own concept", () => {
  const wrong = [];
  for (const [name, { words }] of Object.entries(concepts))
    for (const [locale, list] of Object.entries(words)) {
      setLocale(locale);
      for (const word of list) {
        // Capitalized, as a label: in lower case a concept's name wins over the language.
        const label = word[0].toUpperCase() + word.slice(1);
        const silent = withoutIcon[locale]?.includes(word) ?? false;
        const expected = silent ? undefined : name;
        if (iconConcept(label) !== expected)
          wrong.push(`${locale} ${label}: ${iconConcept(label)}`);
      }
    }
  assert.deepEqual(wrong, []);
});

test("every concept resolves by name to drawable, script-free SVG", () => {
  for (const { name, icon } of iconConcepts()) {
    const data = resolveIcon(icon);
    assert.ok(data, `${name}: ${icon} was not generated`);
    assert.match(data.body, /<(?:path|circle|rect|g)\b/);
    assert.doesNotMatch(data.body, /<script|<foreignObject|\son\w+=|javascript:|href=/i);
  }
  assert.equal(Object.keys(icons).length, iconConcepts().length, "Run npm run generate");
});

test("symbols that follow the reading direction are marked for mirroring, others are not", () => {
  for (const name of ["back", "next", "send", "login"])
    assert.match(resolveIcon(name)?.body ?? "", /class="clay-icon__directional"/);
  for (const name of ["play", "confirm", "search", "numbered-list"])
    assert.doesNotMatch(resolveIcon(name)?.body ?? "", /directional/);
});

test("icon names resolve exactly, including former Lucide names", () => {
  assert.equal(resolveIcon("lucide:trash"), resolveIcon("delete"));
  assert.equal(resolveIcon("lucide:trash-2"), resolveIcon("delete"));
  assert.equal(resolveIcon("lucide:not-an-icon"), undefined);
});

test("enableIcons pairs labels through core and accepts an app's icons and words", () => {
  const logo = { body: '<path d="M0 0h32v32z"/>', width: 32, height: 32 };
  enableIcons({ icons: { "acme:logo": logo }, words: { en: { Acme: "acme:logo" } } });
  assert.match(iconMarkup(undefined, "Acme") ?? "", /viewBox="0 0 32 32"/);
  assert.match(iconMarkup(undefined, "Save") ?? "", /aria-hidden="true"/);
  assert.equal(iconMarkup(false, "Save"), undefined);
  assert.equal(iconMarkup(undefined, "Unheard of"), undefined);
});

test("words can be added, silenced and given to a new language", () => {
  assert.equal(iconConcept("Ship it"), undefined);
  defineIconWords("en", { "Ship it": "publish", News: false });
  assert.equal(iconConcept("Ship it"), "publish");
  assert.equal(iconConcept("News"), undefined);
  defineIconWords("en", { News: "news" });
  assert.equal(iconConcept("News"), "news");
  defineIconWords("sv", { Spara: "save" });
  setLocale("sv");
  assert.equal(iconConcept("Spara"), "save");
  assert.throws(() => defineIconWords("en", { Ship: "shipp" }), /neither a concept nor an icon/);
});

test("addIcons can replace the symbol of a concept", () => {
  const original = resolveIcon("bookmark");
  const mine = { body: "<path/>" };
  addIcons({ "lucide:bookmark": mine });
  assert.equal(resolveIcon("Bookmark"), mine);
  addIcons({ "lucide:bookmark": /** @type {import("@claymo/core").IconData} */ (original) });
});

test("searchIcons finds concepts by meaning, in any language, despite a typo", () => {
  assert.equal(searchIcons("trash")[0]?.name, "delete");
  assert.equal(searchIcons("guardar")[0]?.name, "save");
  assert.equal(searchIcons("calender")[0]?.name, "calendar");
  assert.equal(searchIcons("a", 3).length, 3);
  assert.deepEqual(searchIcons("zzzzqqqq"), []);
});

test("a set locale is not read as English, except for loanwords and icon names", () => {
  setLocale("es");
  expectConcepts({ Todos: undefined, todos: undefined, Dashboard: "dashboard", Email: "email" });
  setLocale("fr");
  expectConcepts({ Résumé: undefined, Détails: "info" });
  setLocale("nl");
  assert.equal(iconConcept("Map"), "folder");
  // Values of the `icon` prop mean the same in every language.
  assert.equal(iconConcept("map"), "map");
  assert.equal(iconConcept("trash"), "delete");
  setLocale("en");
  expectConcepts({ Résumé: undefined, "Upload résumé": "upload", Resume: undefined });
});

test("a site in several languages names them, and the current one goes first", () => {
  enableIcons({ locales: ["de", "en-GB"] });
  setLocale("de");
  expectConcepts({
    Speichern: "save",
    "Save changes": "save",
    "Billing settings": "settings",
    Bericht: "analytics",
    Guardar: undefined,
  });
  enableIcons();
  expectConcepts({ "Save changes": undefined });
});

test("the 'do' ending counts when it changes the meaning", () => {
  expectConcepts({
    注文: "orders",
    注文する: "buy",
    商品を注文する: "buy",
    주문: "orders",
    주문하기: "buy",
    保存します: "save",
    التنزيل: "download",
  });
});

test("a silenced label stays silent in Japanese and Chinese, for any locale that reads it", () => {
  defineIconWords("ja", { 保存: false });
  for (const locale of ["ja", "en"]) {
    setLocale(locale);
    assert.equal(iconConcept("保存"), undefined, locale);
    assert.equal(iconConcept("保存する"), undefined, locale);
    assert.equal(iconConcept("変更を保存"), "save", locale);
  }
  setLocale("zh");
  assert.equal(iconConcept("保存"), "save");
  defineIconWords("ja", { 保存: "save" });
});

test("New creates one known thing; places and listings are no commands", () => {
  expectConcepts({
    "New project": "add",
    "New folder": "add",
    "New workspace": "add",
    "New message": "compose",
    "New messages": "message",
    "New products": "product",
    New: undefined,
    "New York": undefined,
    "New York City": undefined,
    "New Zealand": undefined,
    "New Delhi": undefined,
    "New Balance": undefined,
    "New this week": undefined,
  });
});

test("German laden loads", () => {
  setLocale("de");
  expectConcepts({ "Mehr laden": "more", "Datei laden": "file", Laden: undefined, Shop: "store" });
});

test("the lists of exceptions only hold words the table knows", () => {
  setLocale("en");
  for (const word of international) assert.ok(iconConcept(word), word);
});

test("everyday labels that open with a word of another meaning", () => {
  setLocale("en");
  expectConcepts({
    "Leave a review": "compose",
    "Leave group": "leave",
    "Sort code": undefined,
    "Apply for this job": undefined,
    "Lock account": "lock",
    "Privacy settings": "settings",
    "Apply filters": "confirm",
    "Save the date": "calendar",
    "Search history": "history",
    "PIN code": "password",
    "Get a quote": undefined,
    "Generate report": undefined,
    "End call": "end-call",
    "Update payment method": "payment",
    Sun: undefined,
    sun: "light-mode",
  });
  setLocale("fr");
  assert.equal(iconConcept("Mot de passe oublié"), "password");
});
