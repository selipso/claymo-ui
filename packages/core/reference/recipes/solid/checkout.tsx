import { DatePicker, Button, TextField, Typography } from "@claymo/solid";
import { createSignal, createMemo } from "solid-js";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
function money(cents: number) {
  return dollars.format(cents / 100);
}
export default function Checkout() {
  const [pitcher, setPitcher] = createSignal(1);
  const [towel, setTowel] = createSignal(1);
  const [result, setResult] = createSignal("");
  const subtotal = createMemo(() => pitcher() * 4200 + towel() * 1600);
  function review(event: SubmitEvent) {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    setResult(
      "Delivery to " +
        data.get("address") +
        " on " +
        data.get("delivery") +
        ". Preview only — no order placed.",
    );
  }
  return (
    <>
      <main class="checkout">
        <header>
          <Typography variant="overline" color="primary">
            Hearth goods
          </Typography>
          <Typography variant="h4" as="h1">
            Checkout
          </Typography>
        </header>
        <form
          class="checkout-split"
          onSubmit={review}
          onInput={() => {
            setResult("");
          }}
        >
          <div class="checkout-stack">
            <Typography variant="h6" as="h2">
              Your cart
            </Typography>
            <div class="checkout-row">
              <div>
                <Typography variant="subtitle1">Stoneware pitcher</Typography>
                <Typography variant="body2" color="text.secondary">
                  {money(pitcher() * 4200)}
                </Typography>
              </div>
              <div class="checkout-quantity">
                <TextField
                  fullWidth
                  name="pitcher"
                  select
                  size="small"
                  label="Qty"
                  aria-label="Stoneware pitcher quantity"
                  options={[1, 2, 3, 4, 5].map((value) => ({ label: String(value), value }))}
                  onChange={(event) => {
                    setPitcher(Number((event.currentTarget as HTMLSelectElement).value));
                  }}
                />
              </div>
            </div>
            <div class="checkout-row">
              <div>
                <Typography variant="subtitle1">Linen tea towel</Typography>
                <Typography variant="body2" color="text.secondary">
                  {money(towel() * 1600)}
                </Typography>
              </div>
              <div class="checkout-quantity">
                <TextField
                  fullWidth
                  name="towel"
                  select
                  size="small"
                  label="Qty"
                  aria-label="Linen tea towel quantity"
                  options={[1, 2, 3, 4, 5].map((value) => ({ label: String(value), value }))}
                  onChange={(event) => {
                    setTowel(Number((event.currentTarget as HTMLSelectElement).value));
                  }}
                />
              </div>
            </div>
            <Typography variant="h6" as="h2">
              Delivery
            </Typography>
            <TextField
              fullWidth
              name="address"
              label="Street address"
              required
              autocomplete="address-line1"
              suggestions={["22 Harbor Road", "84 Bay Street", "16 Pacific Avenue"]}
            />
            <div class="checkout-address">
              <TextField
                fullWidth
                name="city"
                label="City"
                autocomplete="address-level2"
                required
              />
              <TextField
                fullWidth
                name="zip"
                label="ZIP code"
                autocomplete="postal-code"
                required
              />
            </div>
            <DatePicker
              fullWidth
              name="delivery"
              label="Delivery date"
              required
              onChange={() => setResult("")}
            />
          </div>
          <aside class="checkout-panel">
            <Typography variant="h6" as="h2">
              Order summary
            </Typography>
            <div class="checkout-row">
              <Typography variant="body2" color="text.secondary">
                Subtotal
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {money(subtotal())}
              </Typography>
            </div>
            <div class="checkout-row">
              <Typography variant="body2" color="text.secondary">
                Shipping
              </Typography>
              <Typography variant="body2" color="text.secondary">
                $8.00
              </Typography>
            </div>
            <div class="checkout-row">
              <Typography variant="h6" as="h2">
                Total
              </Typography>
              <Typography variant="h6" as="h2">
                {money(subtotal() + 800)}
              </Typography>
            </div>
            <Button fullWidth type="submit">
              Review order
            </Button>
            <div role="status">
              <Typography variant="body2" color="text.secondary">
                {result()}
              </Typography>
            </div>
          </aside>
        </form>
      </main>
      <style>{`.checkout{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;max-inline-size:860px;margin-inline:auto;color:var(--clay-ink);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}.checkout-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.checkout-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.checkout-panel{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;background:color-mix(in srgb,var(--clay-surface) 34%,var(--clay-page));padding:clamp(16px,4vw,32px);border-radius:24px;align-content:start}.checkout-split{display:grid;gap:24px;align-items:start;grid-template-columns:minmax(0,1fr)}@media(min-width:720px){.checkout-split{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr)}}.checkout-quantity{inline-size:88px}.checkout-address{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}`}</style>
    </>
  );
}
