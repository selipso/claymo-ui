<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { iconMarkup, type IconProp } from "@claymo/core";

  interface Props extends HTMLAttributes<HTMLSpanElement> {
    primary?: string | Snippet;
    secondary?: string | Snippet;
    /** A word or icon name for the resolver (default: the primary text); `false` for none. */
    icon?: IconProp;
    children?: Snippet;
  }

  let { primary, secondary, icon, children, class: className = "", ...rest }: Props = $props();
  const iconHtml = $derived(iconMarkup(icon, typeof primary === "string" ? primary : undefined));
</script>

{#if iconHtml}
  <span class="clay-list-item-icon clay-list-item-icon--auto" aria-hidden="true"
    >{@html iconHtml}</span
  >
{/if}
<span class={["clay-list-item-text", className]} {...rest}>
  {#if primary || children}
    <span class="clay-list-item-text__primary">
      {#if primary}
        {#if typeof primary === "string"}{primary}{:else}{@render primary()}{/if}
      {:else}
        {@render children?.()}
      {/if}
    </span>
  {/if}
  {#if secondary}
    <span class="clay-list-item-text__secondary">
      {#if typeof secondary === "string"}{secondary}{:else}{@render secondary()}{/if}
    </span>
  {/if}
</span>
