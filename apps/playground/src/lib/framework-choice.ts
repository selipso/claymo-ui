import { upgradeTabs, type TabsChangeEvent } from "@claymo/core/behavior/tabs";

const KEY = "clay-framework";
const TABS = "[data-framework-tabs]";
let bound = false;

/** Opens the framework from the URL, or the one chosen last, and remembers the next choice. */
export function bindFrameworkTabs(): void {
  if (bound) return;
  bound = true;
  document.addEventListener("clay-change", (event) => {
    const { target, detail } = event as TabsChangeEvent;
    if (!(target instanceof Element) || !target.matches(TABS)) return;
    const framework = String(detail.value);
    try {
      localStorage.setItem(KEY, framework);
    } catch {
      // Storage unavailable: the choice lasts for this page.
    }
    const url = new URL(location.href);
    if (url.searchParams.get("framework") === framework) return;
    url.searchParams.set("framework", framework);
    history.replaceState(history.state, "", url);
  });
  document.addEventListener("astro:page-load", restore);
}

function restore() {
  const tabs = document.querySelector(TABS);
  if (!tabs) return;
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    // Storage unavailable: start with the first tab.
  }
  const wanted = new URLSearchParams(location.search).get("framework") ?? stored;
  if (!wanted) return;
  // The click below needs the tabs' controller; this script may run before the component's own.
  upgradeTabs();
  tabs.querySelector<HTMLElement>(`[role=tab][data-value="${CSS.escape(wanted)}"]`)?.click();
}
