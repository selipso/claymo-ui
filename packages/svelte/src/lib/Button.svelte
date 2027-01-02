<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAnchorAttributes, HTMLButtonAttributes } from "svelte/elements";
  import {
    buttonRecipe,
    iconMarkup,
    message,
    type ButtonOptions,
    type IconProp,
  } from "@claymo/core";
  import type { MotionPreset } from "@claymo/core";

  interface Props
    extends
      Omit<HTMLButtonAttributes, keyof ButtonOptions>,
      Pick<
        HTMLAnchorAttributes,
        "download" | "hreflang" | "ping" | "referrerpolicy" | "rel" | "target"
      >,
      ButtonOptions {
    /** Motion preset for this component and its contents; omitted, it inherits the surrounding preset (default subtle). */
    motion?: MotionPreset;
    /** Icon before the label: a word or icon name for the resolver, or icon data. */
    icon?: IconProp;
    startIcon?: Snippet;
    endIcon?: Snippet;
    children?: Snippet;
  }

  let {
    variant,
    color,
    size,
    disabled,
    fullWidth,
    href,
    type,
    loading = false,
    loadingPosition,
    disableElevation,
    inflated,
    wrap,
    motion,
    class: className,
    icon,
    startIcon,
    endIcon,
    children,
    onclick,
    ...rest
  }: Props = $props();

  const recipe = $derived(
    buttonRecipe({
      variant,
      color,
      size,
      disabled,
      fullWidth,
      href,
      type,
      loading,
      loadingPosition,
      disableElevation,
      inflated,
      wrap,
    }),
  );

  const iconHtml = $derived(startIcon ? undefined : iconMarkup(icon));

  function handleClick(event: MouseEvent) {
    if (recipe.inert) {
      event.preventDefault();
      return;
    }
    (onclick as ((e: MouseEvent) => void) | undefined)?.(event);
  }
</script>

<svelte:element
  this={recipe.tag}
  {...rest}
  {...recipe.attrs}
  class={[recipe.className, className]}
  data-motion={motion}
  aria-busy={loading ? "true" : rest["aria-busy"]}
  onclick={handleClick}
>
  {#if loading}
    <span class="clay-button__spinner" role="progressbar" aria-label={message("loading")}></span>
  {/if}
  {#if startIcon}<span class="clay-button__icon">{@render startIcon()}</span>
  {:else if iconHtml}<span class="clay-button__icon">{@html iconHtml}</span>{/if}
  <span class="clay-button__label">{@render children?.()}</span>
  {#if endIcon}<span class="clay-button__icon">{@render endIcon()}</span>{/if}
</svelte:element>
