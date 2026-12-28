// Suggestions for free-text fields: any value is allowed, matches are offered while typing.
import { rankMatches, searchEntry, type SearchEntry } from "./search.ts";

export interface Suggestion {
  /** Inserted into the field; also the visible text unless `label` is set. */
  value: string;
  label?: string;
  /** Second line, e.g. an address under a name. Also searched. */
  description?: string;
  /** Extra words that find this suggestion but are not shown. */
  keywords?: readonly string[];
}

/** A list to filter, or `"email"` to complete common mail domains after the @. */
export type Suggestions = readonly (string | Suggestion)[] | "email";

const mailDomains = [
  "gmail.com",
  "outlook.com",
  "icloud.com",
  "yahoo.com",
  "hotmail.com",
  "proton.me",
  "aol.com",
  "live.com",
  "me.com",
  "gmx.com",
];

export const MAX_SUGGESTIONS = 8;

interface Prepared {
  item: Suggestion;
  entry: SearchEntry;
  source: string;
}
const prepared = new WeakMap<object, Prepared[]>();

/** Normalizes each suggestion once. Lists edited in place are noticed by comparing their text. */
function prepare(suggestions: readonly (string | Suggestion)[]): Prepared[] {
  const before = prepared.get(suggestions);
  const entries = suggestions.map((suggestion, index) => {
    const item = typeof suggestion === "string" ? { value: suggestion } : suggestion;
    const { value, label = value, description = "", keywords = [] } = item;
    const extra = [value, description, ...keywords];
    const source = [label, ...extra].join("\n");
    const known = before?.[index];
    if (known?.source === source) return { ...known, item };
    return { item, source, entry: searchEntry(label, extra) };
  });
  prepared.set(suggestions, entries);
  return entries;
}

/** The best matches for what is typed. A value that is already complete suggests nothing. */
export function matchSuggestions(
  suggestions: Suggestions,
  input: string,
  limit = MAX_SUGGESTIONS,
): Suggestion[] {
  if (suggestions === "email") {
    const at = input.indexOf("@");
    if (at < 1) return [];
    const typed = input.slice(at + 1).toLowerCase();
    return mailDomains
      .filter((domain) => domain.startsWith(typed) && domain !== typed)
      .slice(0, limit)
      .map((domain) => ({ value: input.slice(0, at + 1) + domain }));
  }
  const matches = rankMatches(prepare(suggestions), input, ({ entry }) => entry);
  if (matches.length === 1 && matches[0]!.item.value === input) return [];
  return matches.slice(0, limit).map(({ item }) => item);
}

/** HTML autofill tokens for the field names people actually use, so browsers can fill the form. */
const autofillNames: Record<string, string> = {
  name: "name",
  fullname: "name",
  firstname: "given-name",
  givenname: "given-name",
  lastname: "family-name",
  surname: "family-name",
  familyname: "family-name",
  email: "email",
  emailaddress: "email",
  username: "username",
  phone: "tel",
  phonenumber: "tel",
  tel: "tel",
  mobile: "tel",
  company: "organization",
  organization: "organization",
  jobtitle: "organization-title",
  address: "street-address",
  streetaddress: "street-address",
  address1: "address-line1",
  addressline1: "address-line1",
  address2: "address-line2",
  addressline2: "address-line2",
  city: "address-level2",
  state: "address-level1",
  province: "address-level1",
  region: "address-level1",
  zip: "postal-code",
  zipcode: "postal-code",
  postcode: "postal-code",
  postalcode: "postal-code",
  country: "country-name",
  cardnumber: "cc-number",
  cardname: "cc-name",
  cardexpiry: "cc-exp",
  cvc: "cc-csc",
  cvv: "cc-csc",
  otp: "one-time-code",
  verificationcode: "one-time-code",
  newpassword: "new-password",
  currentpassword: "current-password",
  birthday: "bday",
  dateofbirth: "bday",
};

/**
 * The `autocomplete` token for a field that did not set one: WCAG 1.3.5 asks for it, and browsers
 * use it to fill the form. Undefined when the name is not a well-known one.
 */
export function autofillToken(
  name: string | null | undefined,
  type?: string | null | false,
): string | undefined {
  const known = name && autofillNames[name.toLowerCase().replace(/[^a-z0-9]/g, "")];
  if (known) return known;
  return type === "email" || type === "tel" ? type : undefined;
}
