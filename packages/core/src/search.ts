// Text matching shared by Autocomplete, TextField suggestions, select typeahead, the DataTable
// quick filter and the reference search. Pure: no DOM access.

/** Lower-cased, without diacritics or repeated spaces, so "Sao" finds "São" and "ß" finds "ss". */
export function searchText(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/\s+/g, " ")
    .trim();
}

const wordsOf = (text: string) => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Edits (insert, delete, replace, swap neighbours) from `a` to `b`, or `limit + 1` when over it. */
export function editDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let beforeLast: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1];
      let cost = Math.min(last[j]! + 1, row[j - 1]! + 1, last[j - 1]! + (same ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        cost = Math.min(cost, beforeLast[j - 2]! + 1);
      row.push(cost);
      best = Math.min(best, cost);
    }
    if (best > limit) return limit + 1;
    beforeLast = last;
    last = row;
  }
  return last[b.length]!;
}

/** Match quality of one normalized query term in normalized text; 0 is no match. */
function termScore(term: string, text: string, words: readonly string[]): number {
  if (text === term) return 100;
  if (text.startsWith(term)) return 90;
  if (words.some((word) => word.startsWith(term))) return 75;
  if (text.includes(term)) return 55;
  // Initials: "nyc" finds "New York City".
  if (term.length > 1 && words.length >= term.length) {
    if (
      words
        .map((word) => word[0])
        .join("")
        .startsWith(term)
    )
      return 45;
  }
  return 0;
}

/** One typo in a term of 4-7 letters, two from 8. Shorter terms must match exactly. */
function typoScore(term: string, words: readonly string[]): number {
  const limit = term.length >= 8 ? 2 : term.length >= 4 ? 1 : 0;
  if (!limit) return 0;
  for (const word of words) {
    // Compare against the start of the word, so a typo is forgiven before the word is finished.
    for (const length of [term.length, term.length + 1, term.length - 1]) {
      if (editDistance(term, word.slice(0, length), limit) <= limit) return 20;
    }
  }
  return 0;
}

/** A prepared haystack: normalize once, match on every keystroke. */
export interface SearchEntry {
  text: string;
  words: readonly string[];
  /** Matched at a lower rank than `text`: synonyms, descriptions, ids. */
  keywords: string;
  keywordWords: readonly string[];
}

export function searchEntry(text: string, keywords: readonly string[] = []): SearchEntry {
  const normalized = searchText(text);
  const extra = searchText(keywords.join(" "));
  return {
    text: normalized,
    words: wordsOf(normalized),
    keywords: extra,
    keywordWords: wordsOf(extra),
  };
}

/** Every term of the query must match; the score is that of the weakest term. 0 is no match. */
export function matchScore(query: string, entry: SearchEntry, typos = false): number {
  const whole = searchText(query);
  if (!whole) return 1;
  const direct = termScore(whole, entry.text, entry.words);
  if (direct) return direct;
  let score = 100;
  for (const term of whole.split(" ")) {
    const own = Math.min(termScore(term, entry.text, entry.words), 70);
    const keyword = entry.keywords
      ? Math.min(termScore(term, entry.keywords, entry.keywordWords), 40)
      : 0;
    const best =
      Math.max(own, keyword) ||
      (typos ? typoScore(term, entry.words) || typoScore(term, entry.keywordWords) / 2 : 0);
    if (!best) return 0;
    score = Math.min(score, best);
  }
  return score;
}

/**
 * Items that match, best first; ties keep their order. Misspellings are only considered when
 * nothing matches directly, so a correct query never shows approximate results.
 */
export function rankMatches<Item>(
  items: Iterable<Item>,
  query: string,
  entryOf: (item: Item) => SearchEntry,
): Item[] {
  const list = [...items];
  if (!searchText(query)) return list;
  for (const typos of [false, true]) {
    const scored = list.flatMap((item) => {
      const score = matchScore(query, entryOf(item), typos);
      return score ? [{ item, score }] : [];
    });
    if (scored.length) return scored.sort((a, b) => b.score - a.score).map(({ item }) => item);
  }
  return [];
}

/**
 * Splits `text` into matched and unmatched runs for highlighting. Works on the original string, so
 * accents and case are preserved; text whose length changes when normalized is left unmarked.
 */
export function highlightMatch(text: string, query: string): { text: string; match: boolean }[] {
  const plain = [...text].map((char) => searchText(char) || " ");
  const chars = [...text];
  const terms = searchText(query).split(" ").filter(Boolean);
  if (!terms.length || plain.some((char) => char.length !== 1)) return [{ text, match: false }];
  const haystack = plain.join("");
  const marked = new Array<boolean>(chars.length).fill(false);
  for (const term of terms) {
    let at = haystack.search(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(term)}`, "u"));
    if (at < 0) at = haystack.indexOf(term);
    if (at >= 0) marked.fill(true, at, at + term.length);
  }
  const runs: { text: string; match: boolean }[] = [];
  chars.forEach((char, index) => {
    const match = marked[index]!;
    const last = runs.at(-1);
    if (last?.match === match) last.text += char;
    else runs.push({ text: char, match });
  });
  return runs;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
