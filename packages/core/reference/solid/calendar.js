export default {
  Calendar: {
    props: {
      value: {
        type: ["string", "null"],
        description:
          "Controlled value: a date (YYYY-MM-DD), a range (YYYY-MM-DD/YYYY-MM-DD) or null. Update it in onChange.",
      },
      defaultValue: {
        type: ["string", "null"],
        description: "Value at the start and after a form reset when uncontrolled.",
      },
      onChange: {
        description:
          "Callback (event: Event, value: string) => void with the chosen date, or start/end with range. A range reports once both ends are chosen.",
      },
    },
    required: [],
    content: [],
    events: [
      "onChange(event, value): called with the chosen date, or start/end with range. A range reports once both ends are chosen. Form reset does not call it.",
    ],
    examples: [
      {
        title: "Delivery day with limits",
        source: `import { createSignal } from "solid-js";
import { addDays, today } from "@claymo/core/calendar";
import { Calendar } from "@claymo/solid";

export default function Example() {
  const start = today();
  const [day, setDay] = createSignal<string | null>(null);
  return (
    <>
      <Calendar
        aria-label="Delivery day"
        value={day()}
        onChange={(_, value) => setDay(value)}
        min={start}
        max={addDays(start, 60)}
        disabledWeekdays={[0]}
        marks={[addDays(start, 2), addDays(start, 9)]}
      />
      <p>
        A dot marks free delivery. Chosen: <output>{day() ?? "none"}</output>
      </p>
    </>
  );
}
`,
      },
      {
        title: "Range around booked nights",
        source: `import { addDays, today } from "@claymo/core/calendar";
import { Calendar } from "@claymo/solid";

const start = today();
const booked = [3, 4, 12, 13].map((days) => addDays(start, days));

export default function Example() {
  return (
    <Calendar
      aria-label="Your stay"
      range
      min={start}
      disabledDates={booked}
      defaultValue={\`\${addDays(start, 5)}/\${addDays(start, 9)}\`}
    />
  );
}
`,
      },
    ],
  },
  DatePicker: {
    props: {
      value: {
        type: ["string", "null"],
        description:
          "Controlled value: a date (YYYY-MM-DD), a range (YYYY-MM-DD/YYYY-MM-DD) or null. Update it in onChange.",
      },
      defaultValue: {
        type: ["string", "null"],
        description: "Value at the start and after a form reset when uncontrolled.",
      },
      onChange: {
        description:
          "Callback (event: Event, value: string | null) => void with the date, start/end with range, or null when cleared. Typed text is read on Enter or when the field loses focus.",
      },
    },
    required: ["label"],
    content: [],
    events: [
      "onChange(event, value): called with the date, start/end with range, or null when cleared. Typed text is read on Enter or when the field loses focus. Form reset does not call it.",
    ],
    examples: [
      {
        title: "Date in a form",
        source: `import { createSignal } from "solid-js";
import { Button, DatePicker } from "@claymo/solid";

export default function Example() {
  const [submitted, setSubmitted] = createSignal("nothing yet");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(String(new FormData(event.currentTarget).get("due")));
      }}
    >
      <DatePicker
        label="Due date"
        name="due"
        required
        min="2020-01-01"
        helperText="Type a date, “next friday” or “in 3 days”."
      />
      <p>
        <Button type="submit">Save</Button>
      </p>
      <p>
        Submitted: <output>{submitted()}</output>
      </p>
    </form>
  );
}
`,
      },
      {
        title: "Range with shortcuts",
        source: `import { createSignal } from "solid-js";
import { DatePicker } from "@claymo/solid";

export default function Example() {
  const [period, setPeriod] = createSignal<string | null>(null);
  return (
    <DatePicker
      label="Report period"
      range
      fullWidth
      value={period()}
      onChange={(_, value) => setPeriod(value)}
      presets={[
        { label: "Last 7 days", value: "-6d/today" },
        { label: "Last 30 days", value: "-29d/today" },
        { label: "Next 14 days", value: "today/+13d" },
      ]}
    />
  );
}
`,
      },
    ],
  },
  EventCalendar: {
    props: {
      date: {
        type: "string",
        description:
          "Controlled selected day (YYYY-MM-DD); its month is shown. Update it in onDateChange.",
      },
      defaultDate: {
        type: "string",
        description: "Selected day at the start when uncontrolled; today by default.",
      },
      view: {
        type: "string",
        enum: ["month", "agenda"],
        description: "Controlled view. Update it in onViewChange.",
      },
      defaultView: {
        type: "string",
        enum: ["month", "agenda"],
        default: "month",
        description: "View at the start.",
      },
      onEventClick: {
        description:
          "Callback (event: Event, id: string) => void when an event is chosen. Without it, choosing an event in the month grid opens its day.",
      },
      onDateChange: {
        description:
          "Callback (event: Event, date: string) => void when the selected day changes, also by moving to another month.",
      },
      onViewChange: {
        description:
          'Callback (event: Event, view: "month" | "agenda") => void when the user switches view.',
      },
    },
    required: ["events"],
    content: [],
    events: [
      "onEventClick(event, id): an event was chosen in the grid, a day or the agenda.",
      "onDateChange(event, date): the selected day changed; load that month's events here.",
      "onViewChange(event, view): the user switched between month and agenda.",
    ],
    examples: [
      {
        title: "Team calendar",
        source: `import { createSignal } from "solid-js";
import { addDays, today } from "@claymo/core/calendar";
import { EventCalendar, type CalendarEvent } from "@claymo/solid";

const day = (offset: number) => addDays(today(), offset);
const events: CalendarEvent[] = [
  { id: "standup", title: "Standup", start: \`\${day(0)}T09:30\`, end: \`\${day(0)}T09:45\` },
  { id: "review", title: "Design review", start: \`\${day(0)}T14:00\`, end: \`\${day(0)}T15:00\`, location: "Room 2", color: "secondary" },
  { id: "dentist", title: "Dentist", start: \`\${day(0)}T14:30\`, end: \`\${day(0)}T15:30\`, color: "warning" },
  { id: "planning", title: "Quarter planning", start: \`\${day(0)}T16:00\`, end: \`\${day(0)}T17:00\` },
  { id: "offsite", title: "Team offsite", start: day(2), end: day(4), location: "Lisbon", color: "info" },
  { id: "launch", title: "Launch", start: \`\${day(6)}T10:00\`, end: \`\${day(6)}T11:00\`, color: "success" },
];

export default function Example() {
  const [opened, setOpened] = createSignal("none");
  return (
    <>
      <EventCalendar aria-label="Team calendar" events={events} onEventClick={(_, id) => setOpened(id)} />
      <p>
        Opened event: <output>{opened()}</output>
      </p>
    </>
  );
}
`,
      },
      {
        title: "Travel agenda in the destination's time",
        source: `import { addDays, today } from "@claymo/core/calendar";
import { EventCalendar, type CalendarEvent } from "@claymo/solid";

const day = (offset: number) => addDays(today(), offset);
const events: CalendarEvent[] = [
  { id: "outbound", title: "Flight to Berlin", start: \`\${day(1)}T18:05Z\`, end: \`\${day(1)}T20:10Z\`, location: "Gate B22", color: "info" },
  { id: "hotel", title: "Hotel", start: day(1), end: day(4), color: "default" },
  { id: "return", title: "Flight home", start: \`\${day(4)}T15:40Z\`, end: \`\${day(4)}T17:55Z\`, location: "Gate A9", color: "info" },
];

export default function Example() {
  return (
    <EventCalendar
      aria-label="Trip to Berlin"
      events={events}
      defaultView="agenda"
      defaultDate={day(1)}
      timeZone="Europe/Berlin"
    />
  );
}
`,
      },
    ],
  },
  SlotPicker: {
    props: {
      value: {
        type: ["string", "null"],
        description:
          "Controlled value: the start of the chosen time as an instant (2026-07-06T14:00Z) or null. A time that is not offered shows no choice. Update it in onChange.",
      },
      defaultValue: {
        type: ["string", "null"],
        description: "Value at the start and after a form reset when uncontrolled.",
      },
      onChange: {
        description:
          "Callback (event: Event, value: string) => void with the start of the chosen time as a UTC instant, e.g. 2026-07-06T14:00Z. Add duration to get the end.",
      },
    },
    required: ["people", "duration"],
    content: [],
    events: [
      "onChange(event, value): called with the start of the chosen time as a UTC instant, e.g. 2026-07-06T14:00Z. Add duration to get the end. Form reset does not call it.",
    ],
    examples: [
      {
        title: "Meeting across time zones",
        source: `import { createSignal } from "solid-js";
import { addDays, today } from "@claymo/core/calendar";
import { Button, SlotPicker, type SlotPerson } from "@claymo/solid";

const tomorrow = addDays(today(), 1);
const people: SlotPerson[] = [
  { id: "ana", name: "Ana", timeZone: "America/New_York", busy: [{ start: \`\${tomorrow}T09:00\`, end: \`\${tomorrow}T10:30\` }] },
  { id: "jonas", name: "Jonas", timeZone: "Europe/Berlin", workingHours: { start: "10:00", end: "18:00", days: [1, 2, 3, 4, 5] }, busy: [] },
];

export default function Example() {
  const [booked, setBooked] = createSignal("nothing yet");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setBooked(String(new FormData(event.currentTarget).get("start") ?? "no time chosen"));
      }}
    >
      <SlotPicker
        label="30-minute call with Ana and Jonas"
        name="start"
        people={people}
        duration={30}
        from={tomorrow}
        buffer={15}
      />
      <p>
        <Button type="submit">Book</Button>
      </p>
      <p>
        Booked: <output>{booked()}</output>
      </p>
    </form>
  );
}
`,
      },
      {
        title: "Best times when not everyone can join",
        source: `import { addDays, today } from "@claymo/core/calendar";
import { SlotPicker, type SlotPerson } from "@claymo/solid";

const week = Array.from({ length: 7 }, (_, offset) => addDays(today(), offset));
const people: SlotPerson[] = [
  { id: "mia", name: "Mia", busy: week.map((day) => ({ start: \`\${day}T09:00\`, end: \`\${day}T13:00\` })) },
  { id: "noah", name: "Noah", busy: week.map((day) => ({ start: \`\${day}T13:00\`, end: \`\${day}T15:00\` })) },
  { id: "sam", name: "Sam", busy: [] },
];

export default function Example() {
  return (
    <SlotPicker
      label="Workshop (2 hours)"
      people={people}
      duration={120}
      step={60}
      minimumAttendees={2}
    />
  );
}
`,
      },
      {
        title: "Duration chosen by the visitor",
        source: `import { createSignal } from "solid-js";
import { addDays, today } from "@claymo/core/calendar";
import { SlotPicker, TextField, type SlotPerson } from "@claymo/solid";

const people: SlotPerson[] = [{ id: "lea", name: "Lea", busy: [{ start: \`\${addDays(today(), 1)}T11:00\`, end: \`\${addDays(today(), 1)}T13:00\` }] }];
const durations = [30, 60, 90].map((minutes) => ({ value: minutes, label: \`\${minutes} minutes\` }));

export default function Example() {
  const [duration, setDuration] = createSignal(30);
  return (
    <>
      <TextField
        label="Length"
        select
        options={durations}
        value={duration()}
        onChange={(event) => setDuration(Number(event.currentTarget.value))}
      />
      <SlotPicker label="Advice session with Lea" people={people} duration={duration()} />
    </>
  );
}
`,
      },
    ],
  },
};
