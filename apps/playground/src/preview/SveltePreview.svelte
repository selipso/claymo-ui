<script lang="ts">
  import { onMount, tick } from "svelte";
  import { onTree, tell } from "./frame";
  import SvelteNode from "./SvelteNode.svelte";
  import type { UiNode } from "../workbench/node";

  let tree = $state.raw<UiNode>();

  /** Set while the boundary shows an error; the next tree gets a fresh start. */
  let retry: (() => void) | undefined;

  onMount(() =>
    onTree(async (next) => {
      tree = next;
      const start = retry;
      retry = undefined;
      if (!start) return;
      await tick();
      start();
    }),
  );

  // `default*` props are read once, so changing one starts the component over.
  const key = $derived(tree && JSON.stringify(startValues(tree)));

  function startValues(node: UiNode): unknown[] {
    return [
      node.tag,
      node.props?.multiple,
      node.props?.select,
      ...Object.entries(node.props ?? {}).filter(([name]) => name.startsWith("default")),
      ...[...(node.children ?? []), ...Object.values(node.slots ?? {}).flat()].map((child) =>
        typeof child === "string" ? 0 : startValues(child),
      ),
    ];
  }
</script>

{#if tree}
  {#key key}
    <svelte:boundary onerror={(_error, reset) => (retry = reset)}>
      <SvelteNode node={tree} onclose={() => tell("closed")} />
      {#snippet failed(error)}
        <p role="alert">These props do not work together: {String(error)}</p>
      {/snippet}
    </svelte:boundary>
  {/key}
{/if}
