import { LinearProgress, TextField, Typography } from "@claymo/solid";
import { createSignal, createMemo } from "solid-js";

const periods = [
  {
    label: "This month",
    revenue: 18400,
    target: 24000,
    invoices: 14,
    hours: 216,
    activity: [
      ["Atlas · Identity", "Paid $3,200"],
      ["Fieldwork · Packaging", "Sent invoice"],
      ["Meadow · Website", "Logged 6 hours"],
    ],
  },
  {
    label: "Last month",
    revenue: 21600,
    target: 22000,
    invoices: 18,
    hours: 248,
    activity: [
      ["Meadow · Website", "Paid $4,800"],
      ["Atlas · Identity", "Logged 4 hours"],
      ["Bento · Launch", "Paid $2,100"],
    ],
  },
];
export default function Dashboard() {
  const [index, setIndex] = createSignal(0);
  const period = createMemo(() => periods[index()]!);
  return (
    <>
      <main class="dashboard">
        <header class="dashboard-row">
          <div>
            <Typography variant="overline" color="primary">
              Northwind studio
            </Typography>
            <Typography variant="h4" as="h1">
              Overview
            </Typography>
          </div>
          <div class="dashboard-control">
            <TextField
              fullWidth
              name="period"
              label="Period"
              select
              options={periods.map(({ label }, i) => ({ value: String(i), label }))}
              onChange={(event) => {
                setIndex(Number((event.currentTarget as HTMLSelectElement).value));
              }}
            />
          </div>
        </header>
        <div class="dashboard-split">
          <section class="dashboard-panel">
            <Typography variant="overline" color="primary">
              Collected revenue
            </Typography>
            <Typography variant="h3" as="h2">
              {"$" + period().revenue.toLocaleString("en-US")}
            </Typography>
            <LinearProgress
              aria-label="Revenue target"
              variant="determinate"
              value={(100 * period().revenue) / period().target}
            />
            <Typography variant="body2" color="text.secondary">
              {Math.round((100 * period().revenue) / period().target)}% of{" "}
              {"$" + period().target.toLocaleString("en-US")} goal
            </Typography>
            <div class="dashboard-row">
              <div>
                <Typography variant="h6" as="h2">
                  {period().invoices}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Invoices
                </Typography>
              </div>
              <div>
                <Typography variant="h6" as="h2">
                  {period().hours}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Billable hours
                </Typography>
              </div>
            </div>
          </section>
          <section class="dashboard-stack">
            <Typography variant="h6" as="h2">
              Recent activity
            </Typography>
            {period().activity.map((entry) => (
              <div class="dashboard-entry">
                <Typography variant="subtitle1">{entry[0]}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {entry[1]}
                </Typography>
              </div>
            ))}
          </section>
        </div>
      </main>
      <style>{`.dashboard{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;max-inline-size:840px;margin-inline:auto;color:var(--clay-ink);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}.dashboard-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.dashboard-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.dashboard-panel{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;background:color-mix(in srgb,var(--clay-surface) 34%,var(--clay-page));padding:clamp(16px,4vw,32px);border-radius:24px;align-content:start}.dashboard-split{display:grid;gap:24px;align-items:start;grid-template-columns:minmax(0,1fr)}@media(min-width:720px){.dashboard-split{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr)}}.dashboard-control{inline-size:192px;max-inline-size:100%}.dashboard-entry{padding-inline-start:16px;border-inline-start:3px solid var(--clay-surface)}`}</style>
    </>
  );
}
