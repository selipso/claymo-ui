import type { PreviewEvent, PreviewUpdate, UiNode } from "../workbench/node";

/** Inside a preview frame: receives trees from the workbench page that embeds it. */
export function onTree(update: (tree: UiNode) => void): () => void {
  const listeners = new AbortController();
  const { signal } = listeners;
  window.addEventListener(
    "message",
    ({ data, origin, source }: MessageEvent<Partial<PreviewUpdate>>) => {
      if (origin === location.origin && source === parent && data?.claymoTree)
        update(data.claymoTree);
    },
    { signal },
  );
  // A sample link shows how it looks; following it would replace the preview.
  document.addEventListener(
    "click",
    (event) => {
      if (event.target instanceof Element && event.target.closest("a[href]"))
        event.preventDefault();
    },
    { capture: true, signal },
  );
  tell("ready");
  return () => listeners.abort();
}

export function tell(claymoPreview: PreviewEvent["claymoPreview"]): void {
  parent.postMessage({ claymoPreview } satisfies PreviewEvent, location.origin);
}
