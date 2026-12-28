import { Checkbox, Typography } from "@claymo/solid";
import { createSignal, createEffect } from "solid-js";

const habits = ["Morning walk", "Read 20 pages", "Stretch"];
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const sample = ["1110111", "1101111", "0110011"];
function streak(week: string) {
  return week.length - week.lastIndexOf("0") - 1;
}
export default function HabitTracker() {
  const [weeks, setWeeks] = createSignal(sample);
  const [message, setMessage] = createSignal("Saved on this device");
  const key = "habit-tracker:2026-12-21";
  function restore() {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const saved: unknown = JSON.parse(raw);
      if (
        Array.isArray(saved) &&
        saved.length === habits.length &&
        saved.every((row) => typeof row === "string" && /^[01]{7}$/.test(row))
      ) {
        setWeeks(saved);
      }
    } catch {
      setMessage("Storage unavailable. Changes last for this session.");
    }
  }
  function update(i: number, d: number, checked: boolean) {
    const next = weeks().map((row, index) =>
      index === i ? row.slice(0, d) + (checked ? "1" : "0") + row.slice(d + 1) : row,
    );
    setWeeks(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setMessage("Storage unavailable. Changes last for this session.");
    }
  }
  createEffect(
    () => true,
    () => restore(),
  );
  return (
    <>
      <main class="habit-tracker">
        <header>
          <Typography variant="overline" color="primary">
            21 – 27 December 2026
          </Typography>
          <Typography variant="h4" as="h1">
            Weekly habits
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Check off each day to build your streak.
          </Typography>
        </header>
        {habits.map((habit, i) => (
          <section class="habit-tracker-stack">
            <div class="habit-tracker-row">
              <Typography variant="subtitle1" as="h2">
                {habit}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {streak(weeks()[i]!)}-day streak
              </Typography>
            </div>
            <div class="habit-tracker-week">
              {days.map((day, d) => (
                <label class="habit-tracker-day">
                  <Typography variant="caption">{day}</Typography>
                  <Checkbox
                    size="small"
                    aria-label={habit + " " + day}
                    checked={weeks()[i]![d] === "1"}
                    onChange={(_, checked) => update(i, d, checked)}
                  />
                </label>
              ))}
            </div>
          </section>
        ))}
        <div role="status">
          <Typography variant="body2" color="text.secondary">
            {message()}
          </Typography>
        </div>
      </main>
      <style>{`.habit-tracker{display:grid;grid-template-columns:minmax(0,1fr);gap:24px;max-inline-size:560px;margin-inline:auto;color:var(--clay-ink);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}.habit-tracker-stack{display:grid;grid-template-columns:minmax(0,1fr);gap:16px}.habit-tracker-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.habit-tracker-week{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));background:color-mix(in srgb,var(--clay-surface) 26%,var(--clay-page));border-radius:16px;padding-block:8px}.habit-tracker-day{display:grid;justify-items:center;cursor:pointer}.habit-tracker-stack{gap:8px}`}</style>
    </>
  );
}
