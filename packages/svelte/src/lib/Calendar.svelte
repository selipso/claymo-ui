<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { attachCalendar, type ViewController } from "@claymo/core/behavior/calendar";
  import {
    calendarHtml,
    calendarOptionNames,
    omitOptions,
    pickOptions,
    type CalendarOptions,
  } from "@claymo/core/calendar";

  interface Props
    extends
      Omit<HTMLAttributes<HTMLDivElement>, keyof CalendarOptions | "role" | "children">,
      CalendarOptions {
    /** Called with the chosen date, or `start/end` with `range`. */
    onChange?: (event: Event, value: string) => void;
  }

  let { class: className, onChange, ...props }: Props = $props();

  // A snapshot also follows changes inside $state arrays and objects.
  const options = $derived(
    $state.snapshot(pickOptions(props, calendarOptionNames)) as CalendarOptions,
  );
  const rest = $derived(omitOptions(props, calendarOptionNames));
  // Rendered once; from then on the controller owns the markup.
  const initial = untrack(() => calendarHtml(options));

  let root: HTMLElement;
  let controller: ViewController<CalendarOptions> | undefined;
  onMount(() => {
    controller = attachCalendar(root, options, (event, value) => onChange?.(event, value));
    return controller.destroy;
  });
  $effect(() => controller?.update(options));
</script>

<!-- Date text can differ between server and browser; the controller updates it on mount. -->
<!-- svelte-ignore hydration_html_changed -->
<div {...rest} bind:this={root} class={["clay-calendar", className]}>{@html initial}</div>
