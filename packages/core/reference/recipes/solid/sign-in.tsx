import { Button, Checkbox, TextField, Typography } from "@claymo/solid";
import { createSignal } from "solid-js";

export default function SignIn() {
  const [join, setJoin] = createSignal(false);
  const [visible, setVisible] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [result, setResult] = createSignal("");
  function toggle() {
    setJoin(!join());
    setResult("");
  }
  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (busy()) return;
    const form = event.currentTarget as HTMLFormElement;
    const email = form.querySelector<HTMLInputElement>("[name=email]")!;
    const password = form.querySelector<HTMLInputElement>("[name=password]")!;
    const message = email.validity.valid ? "" : "Enter a valid email, like sam@example.com.";
    const problem =
      message ||
      (!password.value
        ? "Enter your password."
        : join() && password.value.length < 8
          ? "Use at least 8 characters for your new password."
          : "");
    if (problem) {
      setResult(problem);
      (message ? email : password).focus();
      return;
    }
    setResult("Checking form…");
    setBusy(true); // Preview delay only. Connect your authentication provider here.
    await new Promise((resolve) => setTimeout(resolve, 800));
    password.value = "";
    setBusy(false);
    setResult("Form valid. Demo only — no credentials sent.");
  }
  return (
    <>
      <main class="sign-in">
        <form method="post" class="sign-in-panel" novalidate onSubmit={submit}>
          <header>
            <Typography variant="overline" color="primary">
              Studio access
            </Typography>
            <Typography variant="h4" as="h1">
              {join() ? "Create account" : "Welcome back"}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Use your work email and password.
            </Typography>
          </header>
          <fieldset class="sign-in-stack" disabled={busy()}>
            <TextField
              fullWidth
              name="email"
              label="Work email"
              type="email"
              autocomplete="username"
              required
            />
            <TextField
              fullWidth
              name="password"
              label="Password"
              required
              type={visible() ? "text" : "password"}
              autocomplete={join() ? "new-password" : "current-password"}
            />
            <label class="sign-in-line">
              <Checkbox
                name="reveal"
                onChange={(_, checked) => {
                  setVisible(checked);
                }}
              />
              <Typography as="span" variant="body2">
                Show password
              </Typography>
            </label>
            <Button type="submit" fullWidth loading={busy()}>
              {join() ? "Create account" : "Sign in"}
            </Button>
            <Button
              variant="text"
              onClick={() => {
                toggle();
              }}
            >
              {join() ? "Sign in instead" : "Create an account"}
            </Button>
          </fieldset>
          <div role="status">
            <Typography variant="body2" color="text.secondary">
              {result()}
            </Typography>
          </div>
        </form>
      </main>
      <style>{`.sign-in{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;max-inline-size:440px;margin-inline:auto;color:var(--clay-ink);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}.sign-in-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.sign-in-panel{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;background:color-mix(in srgb,var(--clay-surface) 34%,var(--clay-page));padding:clamp(16px,4vw,32px);border-radius:24px;align-content:start}.sign-in-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.sign-in-stack{margin:0;padding:0;border:none;min-inline-size:0}.sign-in-panel{gap:24px}.sign-in-panel [role=status]:empty{display:none}`}</style>
    </>
  );
}
