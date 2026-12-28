// The one popup layer: select, Autocomplete, suggestions, Menu and DatePicker all float through here.
// Popups use the native top layer (`popover`), so dialogs, cards and scrolling tables never clip them.

export interface PopupOptions {
  /** Make the popup at least as wide as its anchor. Default true. */
  matchWidth?: boolean;
  /** Edge that lines up with the anchor, in reading direction. */
  align?: "start" | "end";
}

/** Clears the anchor's focus ring: 3px wide, 3px away. */
const GAP = 8;
const MARGIN = 8;

export interface PopupPlacement {
  side: "top" | "bottom";
  left: number;
  top: number;
  maxHeight: number;
}

/**
 * Where a popup goes: below the anchor, above it when there is more room, and always inside the
 * viewport. Pure so it can be tested without a browser.
 */
export function placePopup(
  anchor: { top: number; bottom: number; left: number; right: number },
  popup: { width: number; height: number },
  viewport: { left: number; top: number; width: number; height: number },
  alignRight: boolean,
): PopupPlacement {
  const below = viewport.top + viewport.height - anchor.bottom - GAP - MARGIN;
  const above = anchor.top - viewport.top - GAP - MARGIN;
  const side = popup.height <= below || below >= above ? "bottom" : "top";
  // With almost no room on either side (zoomed in, keyboard open) the popup may cover its anchor
  // rather than shrink to nothing, but it never leaves the visible area.
  const room = viewport.height - MARGIN * 2;
  const maxHeight = Math.min(room, Math.max(96, side === "bottom" ? below : above));
  const height = Math.min(popup.height, maxHeight);
  const maxTop = viewport.top + viewport.height - MARGIN - height;
  const top = side === "bottom" ? anchor.bottom + GAP : anchor.top - GAP - height;
  const wanted = alignRight ? anchor.right - popup.width : anchor.left;
  const maxLeft = viewport.left + viewport.width - popup.width - MARGIN;
  return {
    side,
    left: Math.max(viewport.left + MARGIN, Math.min(wanted, maxLeft)),
    top: Math.max(viewport.top + MARGIN, Math.min(top, maxTop)),
    maxHeight,
  };
}

/** Shows `popup` beside `anchor` and keeps it there while the page scrolls or resizes. */
export function openPopup(
  anchor: HTMLElement,
  popup: HTMLElement,
  { matchWidth = true, align = "start" }: PopupOptions = {},
): () => void {
  const view = anchor.ownerDocument.defaultView ?? window;
  const controller = new AbortController();
  const { signal } = controller;
  popup.classList.add("clay-popup");
  popup.popover = "manual";
  popup.showPopover();

  let frame = 0;
  const place = () => {
    frame = 0;
    if (!anchor.isConnected) return close();
    const rect = anchor.getBoundingClientRect();
    const visual = view.visualViewport;
    const viewport = {
      left: visual?.offsetLeft ?? 0,
      top: visual?.offsetTop ?? 0,
      width: Math.min(visual?.width ?? Infinity, view.document.documentElement.clientWidth),
      height: visual?.height ?? view.innerHeight,
    };
    popup.style.minWidth = matchWidth
      ? `${Math.min(rect.width, viewport.width - MARGIN * 2)}px`
      : "";
    popup.style.maxWidth = `${viewport.width - MARGIN * 2}px`;
    popup.style.maxHeight = "";
    const rtl = view.getComputedStyle(anchor).direction === "rtl";
    // offsetWidth/Height ignore the entrance animation's transform.
    const next = placePopup(
      rect,
      { width: popup.offsetWidth, height: popup.offsetHeight },
      viewport,
      (align === "end") !== rtl,
    );
    popup.style.maxHeight = `${next.maxHeight}px`;
    popup.style.left = `${next.left}px`;
    popup.style.top = `${next.top}px`;
    popup.dataset.side = next.side;
  };
  const schedule = () => {
    frame ||= view.requestAnimationFrame(place);
  };
  const close = () => {
    if (signal.aborted) return;
    controller.abort();
    resize.disconnect();
    view.cancelAnimationFrame(frame);
    if (popup.isConnected && popup.matches(":popover-open")) popup.hidePopover();
  };
  const resize = new ResizeObserver(schedule);
  resize.observe(anchor);
  resize.observe(popup);
  view.addEventListener(
    "scroll",
    (event) => {
      // Scrolling inside the popup's own list never moves it.
      if (!(event.target instanceof Node) || !popup.contains(event.target)) schedule();
    },
    { capture: true, passive: true, signal },
  );
  view.addEventListener("resize", schedule, { signal });
  view.visualViewport?.addEventListener("resize", schedule, { signal });
  view.visualViewport?.addEventListener("scroll", schedule, { signal });
  place();
  return close;
}

/**
 * Floats a popup its owner shows and hides with the `hidden` attribute, so a framework can keep
 * rendering that attribute from its own state.
 */
export function floatPopup(
  anchor: HTMLElement,
  popup: HTMLElement,
  options?: PopupOptions,
): () => void {
  let close: (() => void) | undefined;
  const sync = () => {
    if (popup.hidden) {
      close?.();
      close = undefined;
    } else if (!close) {
      close = openPopup(anchor, popup, options);
      // The owner may have marked an option before the list had a size to scroll.
      popup.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
    }
  };
  const observer = new MutationObserver(sync);
  observer.observe(popup, { attributeFilter: ["hidden"] });
  sync();
  return () => {
    observer.disconnect();
    close?.();
  };
}

/** Calls `dismiss` when a press lands outside every given element. */
export function onPressOutside(
  elements: readonly HTMLElement[],
  dismiss: (event: PointerEvent) => void,
): () => void {
  const doc = elements[0]!.ownerDocument;
  const listener = (event: PointerEvent) => {
    const path = event.composedPath();
    if (!elements.some((element) => path.includes(element))) dismiss(event);
  };
  doc.addEventListener("pointerdown", listener, true);
  return () => doc.removeEventListener("pointerdown", listener, true);
}
