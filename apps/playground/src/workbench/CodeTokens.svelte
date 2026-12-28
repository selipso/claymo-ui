<script lang="ts">
  import type { Token } from "./codegen";

  let { tokens }: { tokens: readonly Token[] } = $props();
</script>

<!-- prettier-ignore -->
<pre class="code"><code>{#each tokens as [kind, text]}{#if kind}<span class={`tok-${kind}`}>{text}</span>{:else}{text}{/if}{/each}</code></pre>

<style>
  pre {
    margin: 0;
    color: var(--code-ink);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .tok-keyword {
    color: var(--code-keyword);
  }
  .tok-string {
    color: var(--code-string);
  }
  .tok-tag {
    color: var(--code-tag);
  }
  .tok-name {
    color: var(--code-name);
  }
  .tok-value {
    color: var(--code-value);
  }
</style>
