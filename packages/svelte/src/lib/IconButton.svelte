<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAnchorAttributes, HTMLButtonAttributes } from "svelte/elements";
  import {
    iconMarkup,
    message,
    type Color,
    type IconProp,
    type MotionPreset,
    type Size,
  } from "@claymo/core";
  import { nativeAction, type IconButtonEdge } from "@claymo/core/actions";

  interface Props
    extends
      Omit<HTMLButtonAttributes, "color" | "size" | "aria-label">,
      Pick<
        HTMLAnchorAttributes,
        "download" | "hreflang" | "ping" | "referrerpolicy" | "rel" | "target"
      > {
    /** Required: an icon-only control has no visible text label. */
    "aria-label": string;
    /** MUI default is "default". */
    color?: Color;
    size?: Size;
    disabled?: boolean;
    href?: string;
    loading?: boolean | null;
    loadingIndicator?: Snippet;
    edge?: IconButtonEdge;
    inflated?: boolean;
    /** Motion preset for this component and its contents; omitted, it inherits the surrounding preset (default subtle). */
    motion?: MotionPreset;
    /** Used without children: a word or icon name for the resolver (default: the aria-label). */
    icon?: IconProp;
    /** The icon. */
    children?: Snippet;
  }

  let {
    color = "default",
    size = "medium",
    disabled = false,
    href,
    loading = false,
    loadingIndicator,
    edge = false,
    inflated = false,
    motion,
    type = "button",
    class: className = "",
    icon,
    children,
    onclick,
    ...rest
  }: Props = $props();

  const isDisabled = $derived(disabled || loading);
  const action = $derived(nativeAction({ href, type, disabled: isDisabled }));

  const iconHtml = $derived(children ? undefined : iconMarkup(icon, rest["aria-label"]));

  function handleClick(event: MouseEvent) {
    if (isDisabled) {
      event.preventDefault();
      return;
    }
    (onclick as ((e: MouseEvent) => void) | undefined)?.(event);
  }
</script>

<svelte:element
  this={action.tag}
  {...rest}
  {...action.attrs}
  class={["clay clay-icon-button", className]}
  data-loading={loading ? "" : undefined}
  data-edge={edge || undefined}
  data-color={color}
  data-size={size}
  data-clay-interactive
  data-inflated={inflated ? "" : undefined}
  data-motion={motion}
  aria-busy={loading ? "true" : rest["aria-busy"]}
  onclick={handleClick}
>
  {#if loading}
    {#if loadingIndicator}
      {@render loadingIndicator()}
    {:else}
      <span class="clay-icon-button__spinner" role="progressbar" aria-label={message("loading")}
      ></span>
    {/if}
  {:else}
    <span class="clay-icon-button__icon">
      {#if children}{@render children()}{:else if iconHtml}{@html iconHtml}{/if}
    </span>
  {/if}
</svelte:element>
