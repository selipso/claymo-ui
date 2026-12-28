export interface ResettableControl {
  readonly form?: HTMLFormElement | null;
  /** Matches the resetting form for composite controls (e.g. RadioGroup). */
  ownsForm?(target: EventTarget | null): boolean;
  getRootNode?(): Node;
}

/**
 * Runs `apply` once a native form reset has restored control values. The `reset` event fires
 * before the fields reset (and a microtask still runs too early), so `apply` is deferred one task.
 * Listens on the control's root node in capture phase so dynamic `form` attributes and Shadow DOM
 * work, honors `event.preventDefault()`, and cancels pending callbacks on detach.
 */
export function afterFormReset(control: ResettableControl, apply: () => void): () => void {
  const target: EventTarget | null =
    typeof control.getRootNode === "function" ? control.getRootNode() : (control.form ?? null);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;
  const onReset = (event: Event) => {
    if (event.defaultPrevented) return;
    const matches = control.ownsForm
      ? control.ownsForm(event.target)
      : !!control.form && event.target === control.form;
    if (!matches) return;
    // Let bubble listeners cancel the reset before scheduling, and never let a canceled reset
    // clear an earlier successful one.
    queueMicrotask(() => {
      if (event.defaultPrevented || disposed) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!disposed) apply();
      });
    });
  };
  target?.addEventListener("reset", onReset, true);
  return () => {
    disposed = true;
    clearTimeout(timer);
    target?.removeEventListener("reset", onReset, true);
  };
}
