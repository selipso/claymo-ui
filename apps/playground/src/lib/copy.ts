let bound = false;

/** One listener for every `[data-copy]` button: its value, or the code block it sits with. */
export function bindCopyButtons(): void {
  if (bound) return;
  bound = true;
  const timers = new WeakMap<Element, number>();
  document.addEventListener("click", async ({ target }) => {
    const button = target instanceof Element ? target.closest<HTMLElement>("[data-copy]") : null;
    if (!button) return;
    const label = button.querySelector<HTMLElement>("[data-copy-label]")!;
    const scope = button.closest("[data-copy-scope]");
    const text = button.dataset.copy || scope?.querySelector("pre")?.textContent || "";
    const idle = (label.dataset.idle ??= label.textContent!);
    let result = "Copied";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      result = "Copy blocked";
    }
    label.textContent = result;
    announce(result);
    clearTimeout(timers.get(button));
    timers.set(
      button,
      window.setTimeout(() => (label.textContent = idle), 2000),
    );
  });
}

/** The button text changes too, but only a live region is read out after a click. */
function announce(text: string) {
  let region = document.getElementById("site-announcer");
  if (!region) {
    region = document.createElement("p");
    region.id = "site-announcer";
    region.className = "clay-sr-only";
    region.setAttribute("role", "status");
    document.body.append(region);
  }
  region.textContent = "";
  requestAnimationFrame(() => (region.textContent = text));
}
