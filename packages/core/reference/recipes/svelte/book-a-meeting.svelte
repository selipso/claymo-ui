<script lang="ts">
  import { Button, SlotPicker, TextField, Typography } from "@claymo/svelte";

  import { today, addDays, type SlotPerson } from "@claymo/core/calendar";
  const from = addDays(today("Europe/London"), 1);
  const people: SlotPerson[] = [
    {
      id: "ana",
      name: "Ana",
      timeZone: "Europe/London",
      busy: [{ start: from + "T13:00", end: from + "T14:00" }],
    },
    {
      id: "max",
      name: "Max",
      timeZone: "Europe/Berlin",
      busy: [{ start: from + "T16:00", end: from + "T16:30" }],
    },
    {
      id: "jo",
      name: "Jo",
      timeZone: "America/New_York",
      busy: [{ start: addDays(from, 1) + "T09:00", end: addDays(from, 1) + "T10:00" }],
    },
  ];
  const durations = [30, 60];
  let duration = $state(30);
  let chosen = $state<Record<number, string>>({});
  const start = $derived(chosen[duration] ?? null);
  let message = $state("");
  function book(event: SubmitEvent) {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    const time = start;
    const result = time
      ? "Meeting booked in this demo: " +
        data.get("title") +
        " · " +
        new Date(time).toLocaleString("en-GB", {
          timeZone: "Europe/London",
          dateStyle: "medium",
          timeStyle: "short",
        }) +
        " London · " +
        duration +
        " min"
      : "Choose an available time first.";
    message = result;
  }
</script>

<main class="book-a-meeting">
  <header>
    <Typography variant="overline" color="primary">Studio calendar</Typography><Typography
      variant="h4"
      as="h1">Book a meeting</Typography
    ><Typography variant="body2" color="text.secondary"
      >Ana in London, Max in Berlin and Jo in New York. Times shown in London time.</Typography
    >
  </header>
  <form
    class="book-a-meeting-split"
    onsubmit={book}
    oninput={() => {
      message = "";
    }}
  >
    <div class="book-a-meeting-stack">
      <TextField
        fullWidth
        name="duration"
        label="Duration"
        select
        options={durations.map((value) => ({ value, label: value + " minutes" }))}
        onChange={(event) => {
          duration = Number((event.currentTarget as HTMLSelectElement).value);

          message = "";
        }}
      /><SlotPicker
        {people}
        label="Shared availability"
        {from}
        to={addDays(from, 6)}
        step={30}
        timeZone="Europe/London"
        {duration}
        value={start}
        onChange={(_, value) => {
          chosen[duration] = value;
          message = "";
        }}
      />
    </div>
    <aside class="book-a-meeting-panel">
      <Typography variant="h6" as="h2">Meeting details</Typography><TextField
        fullWidth
        name="title"
        label="Meeting title"
        placeholder="Project kickoff"
        required
      /><TextField fullWidth name="agenda" label="Agenda" multiline rows={3} /><Button type="submit"
        >Book meeting</Button
      >
      <div role="status">
        <Typography variant="body2" color="text.secondary">{message}</Typography>
      </div>
    </aside>
  </form>
</main>

<style>
  .book-a-meeting {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
    max-inline-size: 920px;
    margin-inline: auto;
    color: var(--clay-ink);
    overflow-wrap: anywhere;
    font-variant-numeric: tabular-nums;
  }
  .book-a-meeting-stack {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
  .book-a-meeting-panel {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
    background: color-mix(in srgb, var(--clay-surface) 34%, var(--clay-page));
    padding: clamp(16px, 4vw, 32px);
    border-radius: 24px;
    align-content: start;
  }
  .book-a-meeting-split {
    display: grid;
    gap: 24px;
    align-items: start;
    grid-template-columns: minmax(0, 1fr);
  }
  @media (min-width: 720px) {
    .book-a-meeting-split {
      grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr);
    }
  }
</style>
