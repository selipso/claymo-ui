import { Button, TextField, Typography } from "@claymo/solid";
import { createSignal, createMemo } from "solid-js";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
function money(cents: number) {
  return dollars.format(cents / 100);
}
const people = ["Maya", "Iris", "Theo"];
const initial = [
  { item: "Cabin deposit", paid: 0, cents: 12800 },
  { item: "Groceries", paid: 1, cents: 4599 },
];
function describe(entry: (typeof initial)[number]) {
  return entry.item + " · " + people[entry.paid] + " paid " + money(entry.cents);
}
function settle(entries: typeof initial) {
  const total = entries.reduce((sum, e) => sum + e.cents, 0);
  const share = Math.floor(total / people.length); // Assign each leftover cent to one person in list order.
  const balances = people.map((_, i) => -share - Number(i < total % people.length));
  for (const entry of entries) balances[entry.paid]! += entry.cents;
  const transfers: string[] = [];
  balances.forEach((balance, i) => {
    while (balance < 0) {
      const to = balances.findIndex((amount) => amount > 0);
      const amount = Math.min(-balance, balances[to]!);
      transfers.push(people[i] + " pays " + people[to] + " " + money(amount));
      balance += amount;
      balances[to]! -= amount;
    }
  });
  return { total, transfers: transfers.length ? transfers : ["All settled"] };
}
export default function ExpenseSplit() {
  const [entries, setEntries] = createSignal(initial);
  const summary = createMemo(() => settle(entries()));
  function add(event: SubmitEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const data = new FormData(form);

    const entry = {
      item: String(data.get("item")).trim(),
      paid: Number(data.get("paid")),
      cents: Math.round(Number(data.get("amount")) * 100),
    };
    setEntries([...entries(), entry]);
    form.reset();
  }
  return (
    <>
      <main class="expense-split">
        <header>
          <Typography variant="overline" color="primary">
            Weekend in Big Sur
          </Typography>
          <Typography variant="h4" as="h1">
            Split expenses
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Split equally between {people.join(", ")}.
          </Typography>
        </header>
        <div class="expense-split-split">
          <div class="expense-split-stack">
            <form class="expense-split-stack" onSubmit={add}>
              <TextField
                fullWidth
                name="item"
                label="Expense"
                required
                pattern=".*\S.*"
                placeholder="Dinner"
              />
              <TextField
                fullWidth
                name="amount"
                label="Amount ($)"
                required
                type="number"
                min="0.01"
                max="999999.99"
                step="0.01"
              />
              <TextField
                fullWidth
                name="paid"
                label="Paid by"
                select
                options={people.map((label, value) => ({ label, value }))}
              />
              <Button type="submit">Add expense</Button>
            </form>
            <Typography variant="h6" as="h2">
              Expenses
            </Typography>
            <div class="expense-split-lines">
              <Typography variant="body2" color="text.secondary">
                {entries().map(describe).join("\n")}
              </Typography>
            </div>
          </div>
          <aside class="expense-split-panel" aria-live="polite">
            <Typography variant="overline" color="primary">
              Group total
            </Typography>
            <Typography variant="h3" as="p">
              {money(summary().total)}
            </Typography>
            <Typography variant="h6" as="h2">
              Who pays whom
            </Typography>
            <div class="expense-split-lines">
              <Typography>{summary().transfers.join("\n")}</Typography>
            </div>
          </aside>
        </div>
      </main>
      <style>{`.expense-split{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;max-inline-size:820px;margin-inline:auto;color:var(--clay-ink);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}.expense-split-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.expense-split-panel{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;background:color-mix(in srgb,var(--clay-surface) 34%,var(--clay-page));padding:clamp(16px,4vw,32px);border-radius:24px;align-content:start}.expense-split-line{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.expense-split-split{display:grid;gap:24px;align-items:start;grid-template-columns:minmax(0,1fr)}@media(min-width:720px){.expense-split-split{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr)}}.expense-split-lines{white-space:pre-line;line-height:2}`}</style>
    </>
  );
}
