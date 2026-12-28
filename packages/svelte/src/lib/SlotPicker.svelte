<script lang="ts">
  import { onMount, untrack } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { attachSlotPicker, type ViewController } from "@claymo/core/behavior/calendar";
  import {
    slotPickerHtml,
    slotPickerOptionNames,
    omitOptions,
    pickOptions,
    type SlotPickerOptions,
    type SlotPickerModel,
  } from "@claymo/core/calendar";

  interface Props
    extends
      Omit<HTMLAttributes<HTMLDivElement>, keyof SlotPickerOptions | "role" | "children">,
      SlotPickerOptions {
    /** Called with the start of the chosen time, e.g. `2026-07-06T14:00Z`. */
    onChange?: (event: Event, value: string) => void;
  }

  let { class: className, onChange, ...props }: Props = $props();

  const uid = $props.id();
  // A snapshot also follows changes inside $state arrays and objects.
  const options = $derived(
    $state.snapshot({
      ...pickOptions(props, slotPickerOptionNames),
      id: `clay-slots-${uid}`,
    }) as SlotPickerModel,
  );
  const rest = $derived(omitOptions(props, slotPickerOptionNames));
  // Rendered once; from then on the controller owns the markup.
  const initial = untrack(() => slotPickerHtml(options));

  let root: HTMLElement;
  let controller: ViewController<SlotPickerModel> | undefined;
  onMount(() => {
    controller = attachSlotPicker(root, options, (event, value) => onChange?.(event, value));
    return controller.destroy;
  });
  $effect(() => controller?.update(options));
</script>

<!-- Date text can differ between server and browser; the controller updates it on mount. -->
<!-- svelte-ignore hydration_html_changed -->
<div {...rest} bind:this={root} class={["clay-slot-picker", className]}>{@html initial}</div>
