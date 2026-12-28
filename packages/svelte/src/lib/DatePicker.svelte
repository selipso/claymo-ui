<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { attachDatePicker, type ViewController } from "@claymo/core/behavior/calendar";
  import {
    datePickerHtml,
    datePickerOptionNames,
    omitOptions,
    pickOptions,
    type DatePickerOptions,
    type DatePickerModel,
  } from "@claymo/core/calendar";

  interface Props
    extends
      Omit<HTMLAttributes<HTMLDivElement>, keyof DatePickerOptions | "role" | "children">,
      DatePickerOptions {
    /** Called with the date, `start/end` with `range`, or null when cleared. */
    onChange?: (event: Event, value: string | null) => void;
  }

  let { class: className, onChange, ...props }: Props = $props();

  const uid = $props.id();
  // A snapshot also follows changes inside $state arrays and objects.
  const options = $derived(
    $state.snapshot({
      ...pickOptions(props, datePickerOptionNames),
      id: props.id ?? `clay-date-${uid}`,
    }) as DatePickerModel,
  );
  const rest = $derived(omitOptions(props, datePickerOptionNames));
  // Rendered once; from then on the controller owns the markup.
  const initial = untrack(() => datePickerHtml(options));

  let root: HTMLElement;
  let controller: ViewController<DatePickerModel> | undefined;
  onMount(() => {
    controller = attachDatePicker(root, options, (event, value) => onChange?.(event, value));
    return controller.destroy;
  });
  $effect(() => controller?.update(options));
</script>

<!-- Date text can differ between server and browser; the controller updates it on mount. -->
<!-- svelte-ignore hydration_html_changed -->
<div {...rest} bind:this={root} class={["clay-date-picker", className]}>{@html initial}</div>
