<script lang="ts">
  import * as claymo from "@claymo/svelte";
  import type { Component } from "svelte";
  import SvelteNode from "./SvelteNode.svelte";
  import { HANDLER, isComponent, type Content, type UiNode } from "../workbench/node";

  let { node, onclose }: { node: UiNode; onclose: () => void } = $props();

  const Target = $derived(
    isComponent(node.tag)
      ? (claymo as unknown as Record<string, Component<Record<string, unknown>>>)[node.tag]
      : undefined,
  );
  const attributes = $derived(
    Object.fromEntries(
      Object.entries(node.props ?? {}).map(([name, value]) => [
        name,
        value === HANDLER ? () => {} : value,
      ]),
    ),
  );
  // Astro and Solid read a Button's label to find its icon; for Svelte a preprocessor passes it.
  const label = $derived(
    node.tag === "Button" &&
      !node.slots &&
      node.children?.every((child) => typeof child === "string")
      ? { icon: node.children.join("") }
      : {},
  );
  // Overlays ask their parent to close; the workbench owns `open`, so it has to hear about it.
  const closing = $derived("open" in attributes ? { onClose: onclose } : {});
  // Snippets must be declared by name, so each slot a sample uses is listed here.
  const named = $derived({ summary, control, action, actions, avatar, panels, secondaryAction });
  const slots = $derived(
    Object.fromEntries(
      Object.keys(node.slots ?? {}).map((name) => [name, named[name as keyof typeof named]]),
    ),
  );
</script>

{#snippet content(nodes: Content | undefined)}
  {#each nodes ?? [] as child}
    {#if typeof child === "string"}{child}{:else}<SvelteNode node={child} {onclose} />{/if}
  {/each}
{/snippet}
{#snippet summary()}{@render content(node.slots?.summary)}{/snippet}
{#snippet control()}{@render content(node.slots?.control)}{/snippet}
{#snippet action()}{@render content(node.slots?.action)}{/snippet}
{#snippet actions()}{@render content(node.slots?.actions)}{/snippet}
{#snippet avatar()}{@render content(node.slots?.avatar)}{/snippet}
{#snippet panels()}{@render content(node.slots?.panels)}{/snippet}
{#snippet secondaryAction()}{@render content(node.slots?.secondaryAction)}{/snippet}

{#if Target}
  {#if node.children?.length}
    <Target {...closing} {...label} {...attributes} {...slots}
      >{@render content(node.children)}</Target
    >
  {:else}
    <Target {...closing} {...label} {...attributes} {...slots} />
  {/if}
{:else}
  <svelte:element this={node.tag} {...attributes}>{@render content(node.children)}</svelte:element>
{/if}
