import assert from "node:assert/strict";
import { test } from "node:test";
import {
  autofillToken,
  editDistance,
  filterAutocompleteOptions,
  highlightMatch,
  matchSuggestions,
  normalizeAutocompleteOptions,
  rankMatches,
  searchEntry,
} from "./input.ts";

const rank = (items: string[], query: string) => rankMatches(items, query, (t) => searchEntry(t));

test("matches rank by how they match: whole text, start, word start, inside, initials", () => {
  const cities = ["Newport", "East New York", "New York City", "Renewal", "Boston"];
  assert.deepEqual(rank(cities, "new"), ["Newport", "New York City", "East New York", "Renewal"]);
  assert.deepEqual(rank(cities, "nyc"), ["New York City"]);
  assert.deepEqual(rank(cities, ""), cities);
});

test("accents, case, word order and repeated spaces do not matter", () => {
  assert.deepEqual(rank(["São Paulo", "Santos"], "sao"), ["São Paulo"]);
  assert.deepEqual(rank(["Straße 7"], "STRASSE"), ["Straße 7"]);
  assert.deepEqual(rank(["Ada Lovelace", "Ada Yonath"], "love  ada"), ["Ada Lovelace"]);
  assert.deepEqual(rank(["東京都", "京都府"], "京都"), ["京都府", "東京都"]);
});

test("a typo is forgiven only when nothing matches directly", () => {
  assert.deepEqual(rank(["Accessibility", "Access"], "acess"), ["Accessibility", "Access"]);
  assert.deepEqual(rank(["Berlin", "Bern"], "bern"), ["Bern"]);
  // Too short to guess at.
  assert.deepEqual(rank(["Rome", "Oslo"], "rmo"), []);
  assert.deepEqual(rank(["Rome", "Oslo"], "zzzz"), []);
});

test("edit distance counts a swap as one edit and stops at the limit", () => {
  assert.equal(editDistance("teh", "the", 2), 1);
  assert.equal(editDistance("kitten", "sitting", 3), 3);
  assert.equal(editDistance("a", "abcdef", 2), 3);
});

test("option keywords find an option but rank below visible text", () => {
  const options = normalizeAutocompleteOptions([
    { label: "Germany", value: "de", keywords: ["Deutschland", "deu"] },
    { label: "Deutsch (language)", value: "lang" },
  ]);
  const { items } = filterAutocompleteOptions(options, "deu", []);
  assert.deepEqual(
    items.map(({ value }) => value),
    ["lang", "de"],
  );
});

test("text typed in full commits the option spelled that way, not an accented twin", () => {
  const options = normalizeAutocompleteOptions([
    { label: "résumé", value: "cv" },
    { label: "resume", value: "continue" },
  ]);
  const typed = (input: string) =>
    filterAutocompleteOptions(options, input, [], { freeSolo: true }).typedValue;
  assert.equal(typed("resume"), "continue");
  assert.equal(typed("Résumé"), "cv");
});

test("a suggestion list edited in place is searched as it is now", () => {
  const list = [{ value: "Lisbon", keywords: ["Portugal"] }];
  assert.equal(matchSuggestions(list, "faro").length, 0);
  list.push({ value: "Faro", keywords: [] });
  list[0]!.keywords = ["Lisboa"];
  assert.deepEqual(
    matchSuggestions(list, "faro").map(({ value }) => value),
    ["Faro"],
  );
  assert.equal(matchSuggestions(list, "lisboa").length, 1);
});

test("highlighting marks the typed characters and keeps the original spelling", () => {
  assert.deepEqual(highlightMatch("São Paulo", "sao"), [
    { text: "São", match: true },
    { text: " Paulo", match: false },
  ]);
  assert.deepEqual(highlightMatch("Plain", ""), [{ text: "Plain", match: false }]);
  // Regular expression characters in the query are text.
  assert.deepEqual(highlightMatch("C++ (gcc)", "c++"), [
    { text: "C++", match: true },
    { text: " (gcc)", match: false },
  ]);
  // "ß" folds to two letters, so marks could land on the wrong ones.
  assert.deepEqual(highlightMatch("Straße", "str"), [{ text: "Straße", match: false }]);
});

test("suggestions search descriptions, stop once the value is complete, and are capped", () => {
  const people = [
    { value: "ada@x.io", label: "Ada Lovelace", description: "Engineering" },
    { value: "alan@x.io", label: "Alan Turing", description: "Research" },
  ];
  assert.deepEqual(
    matchSuggestions(people, "resea").map(({ value }) => value),
    ["alan@x.io"],
  );
  assert.deepEqual(matchSuggestions(["Lisbon"], "Lisbon"), []);
  assert.equal(
    matchSuggestions(
      Array.from({ length: 30 }, (_, i) => `Item ${i}`),
      "item",
    ).length,
    8,
  );
});

test("email suggestions complete the domain only after an address has started", () => {
  assert.deepEqual(matchSuggestions("email", "ada"), []);
  assert.deepEqual(matchSuggestions("email", "@g"), []);
  assert.deepEqual(
    matchSuggestions("email", "ada@g").map(({ value }) => value),
    ["ada@gmail.com", "ada@gmx.com"],
  );
  assert.deepEqual(matchSuggestions("email", "ada@gmail.com"), []);
  assert.deepEqual(matchSuggestions("email", "ada@work.example"), []);
});

test("autofill tokens follow the field name, then the type, and never guess", () => {
  assert.equal(autofillToken("firstName"), "given-name");
  assert.equal(autofillToken("postal_code"), "postal-code");
  assert.equal(autofillToken("workMail", "email"), "email");
  assert.equal(autofillToken("nickname", "text"), undefined);
  assert.equal(autofillToken(undefined, "password"), undefined);
});
