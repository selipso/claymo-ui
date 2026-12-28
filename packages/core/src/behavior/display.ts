import { upgrader } from "./upgrade.js";

/** Also detect failures that completed before hydration or Astro's script loaded. */
export function watchAvatarImage(image: HTMLImageElement, onFailure: () => void) {
  if (image.complete && image.naturalWidth === 0) onFailure();
  else image.addEventListener("error", onFailure, { once: true });
  return { destroy: () => image.removeEventListener("error", onFailure) };
}

export const upgradeAvatars = upgrader<HTMLElement>("[data-clay-avatar]", (avatar) => {
  const image = avatar.querySelector<HTMLImageElement>(":scope > .clay-avatar__image");
  const fallback = avatar.querySelector<HTMLElement>(":scope > .clay-avatar__fallback");
  if (!image || !fallback) return;
  watchAvatarImage(image, () => {
    image.hidden = true;
    fallback.hidden = false;
  });
});

export * from "./data-table.ts";

/**
 * Moves a determinate LinearProgress or CircularProgress that is already on the page, for Astro and
 * other server-rendered markup. In Svelte and Solid, change the `value` prop instead.
 */
export function setProgress(progress: Element, value: number): void {
  const min = Number(progress.getAttribute("aria-valuemin"));
  const max = Number(progress.getAttribute("aria-valuemax"));
  if (!(max > min)) return; // Indeterminate: there is no range to move in.
  const now = Math.min(max, Math.max(min, value));
  const fraction = (now - min) / (max - min);
  progress.setAttribute("aria-valuenow", String(now));
  const bar = progress.querySelector<HTMLElement | SVGElement>(
    ".clay-linear-progress__bar, .clay-circular-progress__arc",
  );
  if (!bar) return;
  bar.toggleAttribute("data-empty", fraction === 0);
  if (bar instanceof HTMLElement)
    bar.style.setProperty("--clay-linear-progress-fraction", String(fraction));
  else {
    const length = Number(bar.getAttribute("stroke-dasharray"));
    bar.setAttribute("stroke-dashoffset", String(length * (1 - fraction)));
  }
}
