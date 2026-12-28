import { Button, Snackbar, Switch, TextField, Typography } from "@claymo/solid";
import { createSignal } from "solid-js";

export default function Settings() {
  function snapshot(form: HTMLFormElement) {
    return JSON.stringify(Array.from(new FormData(form)));
  }
  let saved = JSON.stringify([
    ["mentions", "on"],
    ["summary", "Weekly"],
    ["zone", "London"],
  ]);
  const [changed, setChanged] = createSignal(false);
  const [open, setOpen] = createSignal(false);
  function save(event: SubmitEvent) {
    event.preventDefault();
    saved = snapshot(event.currentTarget as HTMLFormElement);
    setChanged(false);
    setOpen(true);
  }
  return (
    <>
      <main class="settings">
        <header>
          <Typography variant="overline" color="primary">
            Northwind studio
          </Typography>
          <Typography variant="h4" as="h1">
            Workspace settings
          </Typography>
        </header>
        <form
          class="settings-stack"
          onChange={(event) => {
            setChanged(snapshot(event.currentTarget as HTMLFormElement) !== saved);
          }}
          onSubmit={save}
        >
          <section class="settings-panel">
            <Typography variant="h6" as="h2">
              Notifications
            </Typography>
            <label class="settings-row">
              <span>
                <Typography as="span" variant="subtitle1">
                  Direct mentions
                </Typography>
                <br />
                <Typography as="span" variant="body2" color="text.secondary">
                  When someone tags you in a thread.
                </Typography>
              </span>
              <Switch name="mentions" defaultChecked />
            </label>
            <label class="settings-row">
              <span>
                <Typography as="span" variant="subtitle1">
                  Project updates
                </Typography>
                <br />
                <Typography as="span" variant="body2" color="text.secondary">
                  When a milestone is completed.
                </Typography>
              </span>
              <Switch name="projects" />
            </label>
            <TextField
              fullWidth
              name="summary"
              label="Email digest"
              select
              options={["Weekly", "Daily", "Never"].map((value) => ({ value, label: value }))}
            />
          </section>
          <section class="settings-stack">
            <Typography variant="h6" as="h2">
              Regional preferences
            </Typography>
            <TextField
              fullWidth
              name="zone"
              label="Time zone"
              select
              options={["London", "New York", "Tokyo"].map((value) => ({ value, label: value }))}
            />
          </section>
          <div data-save hidden={!changed()}>
            <div class="settings-row">
              <Typography variant="body2" color="text.secondary">
                Unsaved changes
              </Typography>
              <Button type="submit">Save changes</Button>
            </div>
          </div>
        </form>
        <Snackbar
          message="Preferences saved for this session"
          open={open()}
          onClose={() => {
            setOpen(false);
          }}
        />
      </main>
      <style>{`.settings{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;max-inline-size:640px;margin-inline:auto;color:var(--clay-ink);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}.settings-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.settings-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.settings-panel{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;background:color-mix(in srgb,var(--clay-surface) 34%,var(--clay-page));padding:clamp(16px,4vw,32px);border-radius:24px;align-content:start}.settings-row span:first-child{flex:1;min-inline-size:0}.settings-stack{gap:24px}.settings-row{flex-wrap:nowrap}.settings-stack [data-save]{position:sticky;inset-block-end:8px;background:var(--clay-page);padding-block:8px}`}</style>
    </>
  );
}
