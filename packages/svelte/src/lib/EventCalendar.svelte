<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { attachEventCalendar, type ViewController } from "@claymo/core/behavior/calendar";
  import {
    eventCalendarHtml,
    eventCalendarOptionNames,
    omitOptions,
    pickOptions,
    type EventCalendarOptions,
    type EventCalendarModel,
    type EventCalendarView,
  } from "@claymo/core/calendar";

  interface Props
    extends
      Omit<HTMLAttributes<HTMLDivElement>, keyof EventCalendarOptions | "role" | "children">,
      EventCalendarOptions {
    /** Called with the event's id. Without it, choosing an event in the month grid opens its day. */
    onEventClick?: (event: Event, id: string) => void;
    /** Called when the selected day changes, also when moving to another month. */
    onDateChange?: (event: Event, date: string) => void;
    onViewChange?: (event: Event, view: EventCalendarView) => void;
  }

  let { class: className, onEventClick, onDateChange, onViewChange, ...props }: Props = $props();

  // A snapshot also follows changes inside $state arrays and objects.
  const options = $derived(
    $state.snapshot({
      ...pickOptions(props, eventCalendarOptionNames),
      interactive: !!onEventClick,
    }) as EventCalendarModel,
  );
  const rest = $derived(omitOptions(props, eventCalendarOptionNames));
  // Rendered once; from then on the controller owns the markup.
  const initial = untrack(() => eventCalendarHtml(options));

  let root: HTMLElement;
  let controller: ViewController<EventCalendarModel> | undefined;
  onMount(() => {
    controller = attachEventCalendar(root, options, {
      eventClick: (event, id) => onEventClick?.(event, id),
      dateChange: (event, date) => onDateChange?.(event, date),
      viewChange: (event, view) => onViewChange?.(event, view),
    });
    return controller.destroy;
  });
  $effect(() => controller?.update(options));
</script>

<!-- Date text can differ between server and browser; the controller updates it on mount. -->
<!-- svelte-ignore hydration_html_changed -->
<div {...rest} bind:this={root} class={["clay-event-calendar", className]}>{@html initial}</div>
