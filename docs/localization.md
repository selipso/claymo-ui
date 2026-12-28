# Translation

You write the labels your users read. Claymo writes a few strings itself ("Close", "Remove {label}", "No results found.", "Next month"). This guide covers those strings, dates, right-to-left layout, and text that grows when translated.

## Set the language

Call `setLocale` once, in code that runs on both the server and the client:

```js
import { setLocale } from "@claymo/core";
import { de } from "@claymo/core/locales";

setLocale("de", de);
```

In Astro, the integration does both sides: `claymo({ locale: "de" })`. If the project uses Astro's i18n routing, the integration loads the packs for every language in `i18n.locales`, and components follow `Astro.currentLocale` on each page.

Packs: `ar`, `de`, `es`, `fr`, `it`, `ja`, `ko`, `nl`, `pt`, `zh`. English is built in. The translations have not been reviewed by native speakers; check them before a release.

A region falls back to its language and then to English, so `pt-BR` uses `pt`.

## Change or add strings

Pass only the strings you want to change. Missing ones fall back to English:

```js
import { defineMessages, setLocale } from "@claymo/core";

defineMessages("sv", { close: "Stäng", remove: "Ta bort {label}", search: "Sök" });
setLocale("sv");
```

Keep the `{placeholders}`; their order can change. TypeScript lists every key in `ClayMessages`. Component props such as `closeText`, `noOptionsText` and `localeText` still win for a single component.

## One server, several languages

`setLocale` sets one language for the whole process. A server that renders different languages at the same time should pass text per component (`closeText`, `localeText`, `locale` on the calendar components), or use Astro's `currentLocale`.

## Dates

`Calendar`, `DatePicker`, `EventCalendar` and `SlotPicker` read month names, weekday names, the first day of the week and the date format from the browser's `Intl` data for the current locale. Values stay ISO strings (`2026-03-09`) in every language, so nothing you store depends on the reader's language.

## Right-to-left

Set `dir="rtl"` on `<html>`. Layout, dropdowns, tabs, sliders, switches and arrow-key directions follow it. Icons that point along the text, such as back, next and send, are mirrored.

## Icons

With `@claymo/iconify`, common words in the languages above find the same icon as their English equivalent ("Guardar", "Speichern" and "保存" all show the save icon). For other words, set `icon="save"`: the name does not change with the label. See [Icons](./icons.md).

## Text that grows

German and Finnish labels are often a third longer than English. Let containers wrap and avoid fixed widths. Buttons keep their label on one line, so prefer short verbs and use `fullWidth` on phones.
