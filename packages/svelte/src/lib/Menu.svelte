<script lang="ts">
  import { untrack } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { actionIconAttrs } from "@claymo/core/actions";
  import { attachMenu } from "@claymo/core/behavior/menu";
  import {
    menuDefaults,
    menuIcons,
    menuItemValue,
    type MenuItem,
    type MenuOptions,
  } from "@claymo/core/menu";
  import Button from "./Button.svelte";
  import IconButton from "./IconButton.svelte";

  interface Props extends Omit<HTMLAttributes<HTMLDivElement>, keyof MenuOptions>, MenuOptions {
    /** Called with the chosen item's value and the item itself. */
    onSelect?: (event: Event, value: string, item: MenuItem) => void;
  }

  let {
    label,
    items,
    iconOnly = false,
    align = menuDefaults.align,
    variant = menuDefaults.variant,
    color,
    size = menuDefaults.size,
    disabled = false,
    onSelect,
    class: className,
    ...rest
  }: Props = $props();

  let root: HTMLElement;
  $effect(() => {
    void iconOnly; // Renders another button, which needs its own controller.
    return attachMenu(root.querySelector<HTMLElement>(".clay-menu__trigger")!, {
      items: () => untrack(() => items),
      align: () => untrack(() => align),
      select: (event, item) => onSelect?.(event, menuItemValue(item), item),
    });
  });
</script>

<div {...rest} bind:this={root} class={["clay-menu-root", className]}>
  {#if iconOnly}
    <IconButton class="clay-menu__trigger" aria-label={label} {color} {size} {disabled}>
      <svg {...actionIconAttrs} stroke-width="3" width="20" height="20">
        <path d={menuIcons.more} />
      </svg>
    </IconButton>
  {:else}
    <Button
      class="clay-menu__trigger"
      icon={false}
      {variant}
      color={color ?? menuDefaults.color}
      {size}
      {disabled}
    >
      {label}
      {#snippet endIcon()}
        <svg
          class="clay-menu__chevron"
          {...actionIconAttrs}
          stroke-width="3"
          width="16"
          height="16"
        >
          <path d={menuIcons.chevron} />
        </svg>
      {/snippet}
    </Button>
  {/if}
</div>
