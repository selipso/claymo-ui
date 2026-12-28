<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes, HTMLButtonAttributes } from "svelte/elements";
  import {
    actionIconAttrs,
    closeIconPath,
    isChipDeleteKey,
    type ChipSize,
    type ChipVariant,
  } from "@claymo/core/actions";
  import { iconMarkup, message, type Color, type IconProp, type MotionPreset } from "@claymo/core";

  /*
   * A <button> cannot contain another <button>, so the chip root is a <span>
   * holding sibling controls: the main body (a <button> when clickable or when
   * `onclick` is given, else a <span>) and, when `onDelete` is set, a separate
   * remove <button aria-label="Remove {label}">. `onclick` and `aria-pressed` go to the body.
   */
  interface Props extends Omit<HTMLAttributes<HTMLSpanElement>, "color" | "children" | "onclick"> {
    label: string;
    variant?: ChipVariant;
    color?: Color;
    size?: ChipSize;
    /** A snippet, or a word or icon name for the resolver (default: the label); `false` for none. */
    icon?: Snippet | IconProp;
    avatar?: Snippet;
    deleteIcon?: Snippet;
    onclick?: HTMLButtonAttributes["onclick"];
    onDelete?: (event: MouseEvent | KeyboardEvent) => void;
    clickable?: boolean;
    disabled?: boolean;
    /** Motion preset for this component and its contents; omitted, it inherits the surrounding preset (default subtle). */
    motion?: MotionPreset;
  }

  let {
    label,
    variant = "filled",
    color = "default",
    size = "medium",
    icon,
    avatar,
    deleteIcon,
    onDelete,
    clickable = false,
    disabled = false,
    motion,
    class: className = "",
    onclick,
    "aria-pressed": ariaPressed,
    ...rest
  }: Props = $props();

  const iconSnippet = $derived(typeof icon === "function" ? icon : undefined);
  const iconHtml = $derived(
    typeof icon === "function" || avatar ? undefined : iconMarkup(icon, label),
  );
  const interactive = $derived(clickable || !!onclick);

  function onBodyKeydown(event: KeyboardEvent) {
    if (disabled || !onDelete) return;
    if (isChipDeleteKey(event.key)) {
      event.preventDefault();
      onDelete(event);
    }
  }
  function onRemoveClick(event: MouseEvent) {
    if (disabled) return;
    onDelete?.(event);
  }
</script>

{#snippet bodyContent()}
  {#if avatar}<span class="clay-chip__lead clay-chip__avatar">{@render avatar()}</span>{/if}
  {#if iconSnippet}
    <span class="clay-chip__lead clay-chip__icon">{@render iconSnippet()}</span>
  {:else if iconHtml}
    <span class="clay-chip__lead clay-chip__icon">{@html iconHtml}</span>
  {/if}
  <span class="clay-chip__label">{label}</span>
{/snippet}

<span
  {...rest}
  class={["clay clay-chip", className]}
  data-variant={variant}
  data-deletable={onDelete ? "" : undefined}
  data-color={color}
  data-size={size}
  data-clay-interactive={interactive ? "" : undefined}
  data-disabled={disabled ? "" : undefined}
  data-motion={motion}
>
  {#if interactive}
    <button
      type="button"
      class="clay-chip__body"
      {disabled}
      aria-pressed={ariaPressed}
      {onclick}
      onkeydown={onBodyKeydown}
    >
      {@render bodyContent()}
    </button>
  {:else}
    <span class="clay-chip__body">
      {@render bodyContent()}
    </span>
  {/if}
  {#if onDelete}
    <button
      type="button"
      class="clay-chip__remove"
      aria-label={message("remove", { label })}
      {disabled}
      onclick={onRemoveClick}
      onkeydown={onBodyKeydown}
    >
      {#if deleteIcon}
        {@render deleteIcon()}
      {:else}
        <svg {...actionIconAttrs} width="14" height="14" stroke-width="2.5">
          <path d={closeIconPath} />
        </svg>
      {/if}
    </button>
  {/if}
</span>
