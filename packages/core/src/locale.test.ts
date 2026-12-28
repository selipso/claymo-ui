import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { dataTableLocaleText } from "./data-table.ts";
import { defineMessages, message, messagesEn, setLocale } from "./locale.ts";
import * as packs from "./locales.ts";

afterEach(() => setLocale("en"));

const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

test("every language has every string, with the same placeholders", () => {
  for (const [locale, pack] of Object.entries(packs)) {
    assert.deepEqual(Object.keys(pack).sort(), Object.keys(messagesEn).sort(), locale);
    for (const [key, text] of Object.entries(pack)) {
      const english = messagesEn[key as keyof typeof messagesEn];
      assert.ok(text.trim(), `${locale}.${key} is empty`);
      assert.deepEqual(placeholders(text), placeholders(english), `${locale}.${key}`);
    }
  }
});

test("a region falls back to its language, then to English", () => {
  setLocale("pt-BR", { close: "Fechar já" });
  defineMessages("pt", packs.pt);
  assert.equal(message("close"), "Fechar já");
  assert.equal(message("remove", { label: "Lisboa" }), "Remover Lisboa");
  setLocale("sv");
  assert.equal(message("close"), "Close");
});

test("an explicit locale wins over the current one, so one server can render several", () => {
  defineMessages("de", packs.de);
  defineMessages("fr", packs.fr);
  assert.equal(message("close", {}, "de"), "Schließen");
  assert.equal(message("close", {}, "fr"), "Fermer");
  assert.equal(message("close"), "Close");
});

test("DataTable text follows the locale and keeps per-table overrides", () => {
  setLocale("es", packs.es);
  const text = dataTableLocaleText({ noRowsLabel: "Nada por aquí" });
  assert.equal(text.toolbarQuickFilterLabel, "Buscar");
  assert.equal(text.noRowsLabel, "Nada por aquí");
  assert.equal(text.paginationDisplayedRows, "{from}–{to} de {count}");
});
