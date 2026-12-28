<script lang="ts">
  import { Button, DatePicker, Dialog, EventCalendar, TextField, Typography } from "@claymo/svelte";

  import { today, findConflicts, type CalendarEvent } from "@claymo/core/calendar";
  const day = today();
  const initial: CalendarEvent[] = [
    { id: "sync", title: "Studio standup", start: day + "T09:00", end: day + "T09:30" },
    {
      id: "review",
      title: "Design review",
      start: day + "T14:00",
      end: day + "T15:00",
      color: "secondary",
    },
  ];
  let events = $state(initial);
  let selected = $state(day);
  let open = $state(false);
  let id = $state("");
  let date = $state<string | null>(day);
  let title = $state("");
  let start = $state("10:00");
  let end = $state("11:00");
  let warning = $state("");
  let message = $state("");
  function edit(key?: string) {
    const item = events.find((entry) => entry.id === key);
    id = item?.id ?? crypto.randomUUID();
    date = item?.start.slice(0, 10) ?? selected;
    title = item?.title ?? "";
    start = item?.start.slice(11) ?? "10:00";
    end = item?.end?.slice(11) ?? "11:00";
    warning = "";
    open = true;
  }
  function save(event: SubmitEvent) {
    event.preventDefault();
    const data = new FormData(event.currentTarget as HTMLFormElement);
    const on = String(data.get("date"));
    const key = id;
    const item = {
      ...events.find((entry) => entry.id === key),
      id: key,
      title: String(data.get("title")).trim(),
      start: on + "T" + data.get("start"),
      end: on + "T" + data.get("end"),
    };
    if (item.end <= item.start) {
      warning = "End time must be later than start time.";
      return;
    }
    const next = [...events.filter((entry) => entry.id !== key), item];
    const conflict = findConflicts(next).get(key)?.[0];
    if (conflict) {
      warning =
        "Overlaps " + next.find((entry) => entry.id === conflict)!.title + ". Choose another time.";
      return;
    }
    events = next;
    selected = on;
    open = false;
    message = "Saved: " + item.title;
  }
</script>

<main class="event-planner">
  <header class="event-planner-row">
    <div>
      <Typography variant="overline" color="primary">Studio calendar</Typography><Typography
        variant="h4"
        as="h1">Event planner</Typography
      >
    </div>
    <Button
      onclick={() => {
        edit();
      }}>Add event</Button
    >
  </header>
  <Typography variant="body2" color="text.secondary"
    >Choose an event to edit it. Times are local.</Typography
  ><EventCalendar
    aria-label="Studio schedule"
    defaultView="agenda"
    {events}
    date={selected}
    onDateChange={(_, value) => {
      selected = value;
    }}
    onEventClick={(_, key) => edit(key)}
  />
  <div role="status"><Typography variant="body2" color="text.secondary">{message}</Typography></div>
  <Dialog
    title="Event details"
    dismissible
    {open}
    onClose={() => {
      open = false;
    }}
    ><form class="event-planner-stack" onsubmit={save}>
      <TextField
        fullWidth
        name="title"
        label="Title"
        required
        pattern=".*\S.*"
        value={title}
        onChange={(event) => {
          title = (event.currentTarget as HTMLInputElement).value;
        }}
      /><DatePicker
        label="Date"
        name="date"
        fullWidth
        required
        value={date}
        onChange={(_, value) => {
          date = value;
        }}
      />
      <div class="event-planner-times">
        <TextField
          fullWidth
          name="start"
          type="time"
          label="Starts"
          required
          value={start}
          onChange={(event) => {
            start = (event.currentTarget as HTMLInputElement).value;
          }}
        /><TextField
          fullWidth
          name="end"
          type="time"
          label="Ends"
          required
          value={end}
          onChange={(event) => {
            end = (event.currentTarget as HTMLInputElement).value;
          }}
        />
      </div>
      <div role="alert"><Typography variant="body2" color="error">{warning}</Typography></div>
      <Button type="submit">Save event</Button>
    </form></Dialog
  >
</main>

<style>
  .event-planner {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
    max-inline-size: 820px;
    margin-inline: auto;
    color: var(--clay-ink);
    overflow-wrap: anywhere;
    font-variant-numeric: tabular-nums;
  }
  .event-planner-stack {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }
  .event-planner-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .event-planner-times {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(144px, 100%), 1fr));
    gap: 16px;
  }
</style>
