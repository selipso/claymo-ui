// Preview frames (PreviewFrame.astro): height, device width, mode and direction. All delegated, so
// one binding covers every page the ClientRouter swaps in.

export interface FrameSettings {
  mode: "light" | "dark" | "";
  dir: "ltr" | "rtl";
}

let bound = false;

export function bindPreviews(): void {
  if (bound) return;
  bound = true;
  window.addEventListener("message", ({ data, origin, source }) => {
    if (origin !== location.origin || typeof data?.claymoFrameHeight !== "number") return;
    const frame = [...document.querySelectorAll<HTMLIFrameElement>("iframe[data-example]")].find(
      ({ contentWindow }) => contentWindow === source,
    );
    if (!frame) return;
    frame.dataset.height = String(data.claymoFrameHeight);
    fit(frame);
    // The first report means the frame has loaded, possibly after a toggle was already set.
    if (data.claymoFrameLoaded) apply(frame);
  });

  document.addEventListener("click", ({ target }) => {
    const button = target instanceof Element ? target.closest<HTMLElement>("button") : null;
    const preview = button?.closest<HTMLElement>("[data-preview]");
    const frame = preview?.querySelector("iframe");
    if (!button || !preview || !frame) return;
    if (button.dataset.previewWidth !== undefined) {
      press(preview, "[data-preview-width]", button);
      preview.dataset.width = button.dataset.previewWidth;
      fit(frame);
    } else if (button.dataset.previewMode) {
      const off = button.getAttribute("aria-pressed") === "true";
      press(preview, "[data-preview-mode]", off ? undefined : button);
      preview.dataset.mode = off ? "" : button.dataset.previewMode;
      apply(frame);
    } else if (button.dataset.previewRtl !== undefined) {
      const on = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", String(on));
      preview.dataset.dir = on ? "rtl" : "ltr";
      apply(frame);
    }
  });

  let scheduled = 0;
  window.addEventListener("resize", () => {
    scheduled ||= requestAnimationFrame(() => {
      scheduled = 0;
      for (const frame of document.querySelectorAll<HTMLIFrameElement>("iframe[data-example]"))
        fit(frame);
    });
  });
}

function press(preview: HTMLElement, selector: string, chosen?: HTMLElement) {
  for (const button of preview.querySelectorAll(selector))
    button.setAttribute("aria-pressed", String(button === chosen));
}

/** Sizes the frame to its content; a device wider than the column is scaled to fit it. */
function fit(frame: HTMLIFrameElement) {
  const stage = frame.parentElement!;
  const device = Number(frame.closest<HTMLElement>("[data-preview]")?.dataset.width) || 0;
  const height = Number(frame.dataset.height) || frame.offsetHeight;
  const scale = device ? Math.min(1, stage.clientWidth / device) : 1;
  stage.toggleAttribute("data-device", device > 0);
  frame.style.width = device ? `${device}px` : "";
  frame.style.height = `${height}px`;
  frame.style.transformOrigin = "0 0";
  frame.style.transform = scale < 1 ? `scale(${scale})` : "";
  stage.style.height = scale < 1 ? `${height * scale}px` : "";
}

function apply(frame: HTMLIFrameElement) {
  const { mode, dir } = frame.closest<HTMLElement>("[data-preview]")!.dataset;
  const settings: FrameSettings = {
    mode: mode === "light" || mode === "dark" ? mode : "",
    dir: dir === "rtl" ? "rtl" : "ltr",
  };
  frame.contentWindow?.postMessage({ claymoFrame: settings }, location.origin);
}
