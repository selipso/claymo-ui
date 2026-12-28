import { Button, Chip, DataTable, Dialog, Menu, TextField, Typography } from "@claymo/solid";
import { createSignal } from "solid-js";

const rows = [
  { id: 1, name: "Ada Park", email: "ada@example.com", role: "Design lead", status: "Active" },
  { id: 2, name: "Eli Ng", email: "eli@example.com", role: "Illustrator", status: "Away" },
  { id: 3, name: "Mira Shah", email: "mira@example.com", role: "Engineer", status: "Active" },
  { id: 4, name: "Leo Cruz", email: "leo@example.com", role: "Editor", status: "Away" },
];
export default function TeamDirectory() {
  const [open, setOpen] = createSignal(false);
  const [message, setMessage] = createSignal("");
  const queue = new Set<string>();
  function invite(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const email = String(new FormData(form).get("email")).trim().toLowerCase();
    queue.add(email);
    setMessage("Invitation queue (" + queue.size + "): " + Array.from(queue).join(", "));
    form.reset();
    setOpen(false);
  }
  return (
    <>
      <main class="team-directory">
        <header class="team-directory-row">
          <div>
            <Typography variant="overline" color="primary">
              Northwind studio
            </Typography>
            <Typography variant="h4" as="h1">
              Team directory
            </Typography>
          </div>
          <Button
            onClick={() => {
              setOpen(true);
            }}
          >
            Invite member
          </Button>
        </header>
        <DataTable
          label="Team members"
          localeText={{ noResultsOverlayLabel: "No matches. Try another name or status." }}
          noRows={
            <Typography variant="body2" color="text.secondary">
              No matches. Try another name or status.
            </Typography>
          }
          size="small"
          quickFilter
          rows={rows}
          columns={[
            { field: "name", headerName: "Member" },
            {
              field: "status",
              headerName: "Status",
              renderCell: ({ row }) => (
                <Chip
                  size="small"
                  label={row.status}
                  color={row.status === "Active" ? "success" : "default"}
                />
              ),
            },
            {
              field: "actions",
              type: "actions",
              headerName: "More",
              renderCell: ({ row }) => (
                <Menu
                  iconOnly
                  align="end"
                  size="small"
                  label={row.name + " actions"}
                  items={[
                    { label: "View email", value: row.email },
                    { label: "View role", value: row.role },
                  ]}
                  onSelect={(_, value) => {
                    setMessage(value);
                  }}
                />
              ),
            },
          ]}
        ></DataTable>
        <div role="status">
          <Typography variant="body2" color="text.secondary">
            {message()}
          </Typography>
        </div>
        <Dialog
          title="Invite a member"
          dismissible
          open={open()}
          onClose={() => {
            setOpen(false);
          }}
        >
          <form class="team-directory-stack" onSubmit={invite}>
            <Typography variant="body2" color="text.secondary">
              Prepare an invitation for this session. No email will be sent.
            </Typography>
            <TextField fullWidth name="email" type="email" label="Work email" required />
            <Button type="submit">Queue invitation</Button>
          </form>
        </Dialog>
      </main>
      <style>{`.team-directory{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;max-inline-size:720px;margin-inline:auto;color:var(--clay-ink);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}.team-directory-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.team-directory-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}`}</style>
    </>
  );
}
