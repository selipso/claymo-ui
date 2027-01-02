<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";
  import { visuallyHiddenRecipe, type VisuallyHiddenOptions } from "@claymo/core/surfaces";

  interface Props extends HTMLAttributes<HTMLElement>, VisuallyHiddenOptions {
    children?: Snippet;
  }

  let { as, focusable = false, class: className = "", children, ...rest }: Props = $props();

  const recipe = $derived(visuallyHiddenRecipe({ as, focusable }));
</script>

<svelte:element this={recipe.tag} {...rest} {...recipe.attrs} class={[recipe.className, className]}>
  {@render children?.()}
</svelte:element>
