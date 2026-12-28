<script lang="ts">
  import { onMount, type Snippet } from "svelte";
  import type { Framework } from "@claymo/core/reference";
  import { Button, FormControlLabel, Switch, TextField } from "@claymo/svelte";
  import CodeTokens from "./CodeTokens.svelte";
  import { generateCode } from "./codegen";
  import {
    problemOf,
    propsFrom,
    readValues,
    writeValues,
    type Control,
    type ControlValue,
  } from "./controls";
  import type { PreviewEvent, PreviewUpdate } from "./node";
  import { sampleTree } from "./specs";

  interface Props {
    name: string;
    /** Starting text of the component's own content, when it is editable. */
    text?: string;
    controls: Record<Framework, Control[]>;
    others: Record<Framework, string[]>;
    /** The preview frame, server-rendered by PreviewFrame.astro. */
    children: Snippet;
  }
  let { name, text: initialText, controls: allControls, others, children }: Props = $props();

  const initialValues = (list: Control[]) =>
    Object.fromEntries(list.map((control) => [control.name, control.initial]));

  let framework = $state<Framework>("astro");
  // svelte-ignore state_referenced_locally
  let values = $state<Record<string, ControlValue>>(initialValues(allControls.astro));
  // svelte-ignore state_referenced_locally
  let text = $state(initialText);
  /** What is typed in a number field, kept while it is not a number yet: "-", "1.". */
  let draft = $state<{ name: string; input: string }>();
  let ready = $state(false);
  let root: HTMLElement;

  const controls = $derived(allControls[framework]);
  const switches = $derived(controls.filter(({ kind }) => kind === "switch"));
  const fields = $derived(controls.filter(({ kind }) => kind !== "switch"));
  const code = $derived(
    generateCode(framework, sampleTree(name, propsFrom(controls, values, false), text, framework)),
  );
  // Astro has no browser runtime; its preview renders the Svelte build of the same recipe.
  const preview = $derived(sampleTree(name, propsFrom(controls, values, true), text, "svelte"));
  const changed = $derived(
    text !== initialText || controls.some((control) => values[control.name] !== control.initial),
  );

  const frame = () => root.querySelector("iframe")!;

  onMount(() => {
    const params = new URLSearchParams(location.search);
    const tabs = root.closest<HTMLElement>("[data-clay-tabs]");
    const chosen = tabs?.querySelector<HTMLElement>("[role=tab][aria-selected=true]");
    // The tab for a shared link is opened by a page script that may run after this island.
    const wanted = params.get("framework") ?? chosen?.dataset.value ?? "";
    switchTo(Object.hasOwn(allControls, wanted) ? (wanted as Framework) : "astro", params);
    if (initialText !== undefined) text = params.get("text") ?? initialText;

    const listeners = new AbortController();
    const { signal } = listeners;
    tabs?.addEventListener(
      "clay-change",
      ({ detail }) => switchTo(detail.value as Framework, new URLSearchParams(location.search)),
      { signal },
    );
    window.addEventListener(
      "message",
      ({ data, origin, source }: MessageEvent<Partial<PreviewEvent>>) => {
        if (origin !== location.origin || source !== frame().contentWindow) return;
        if (data?.claymoPreview === "ready") send();
        if (data?.claymoPreview === "closed") set("open", false);
      },
      { signal },
    );
    ready = true;
    // The frame may have announced itself before this island hydrated.
    send();
    return () => listeners.abort();
  });

  function switchTo(next: Framework, params: URLSearchParams) {
    framework = next;
    values = readValues(allControls[next], params);
    const src = next === "solid" ? "/preview/solid/" : "/preview/svelte/";
    if (new URL(frame().src).pathname !== src) frame().src = src;
  }

  function send() {
    const update: PreviewUpdate = { claymoTree: $state.snapshot(preview) as typeof preview };
    frame().contentWindow?.postMessage(update, location.origin);
  }

  $effect(() => {
    if (!ready) return;
    send();
    const url = new URL(location.href);
    writeValues(controls, values, url.searchParams);
    if (text === initialText) url.searchParams.delete("text");
    else url.searchParams.set("text", text ?? "");
    // The props belong to one framework's API, so a shared link names it.
    if (url.search) url.searchParams.set("framework", framework);
    if (url.href !== location.href) history.replaceState(history.state, "", url);
  });

  function set(prop: string, value: ControlValue) {
    values = { ...values, [prop]: value };
  }

  function setText({ name: prop, kind }: Control, input: string) {
    if (kind !== "number") return set(prop, input === "" ? undefined : input);
    draft = { name: prop, input };
    if (input === "") set(prop, undefined);
    else if (Number.isFinite(Number(input))) set(prop, Number(input));
  }

  const shownText = ({ name: prop }: Control) =>
    draft?.name === prop ? draft.input : String(values[prop] ?? "");

  function choose(control: Control, choice: string) {
    set(
      control.name,
      control.choices!.find((value) => String(value) === choice),
    );
  }

  const optionsOf = ({ choices, fallback }: Control) => [
    ...(fallback === undefined ? [{ value: "", label: "Not set" }] : []),
    ...choices!.map((choice) => ({ value: String(choice), label: String(choice) })),
  ];

  function reset() {
    values = initialValues(controls);
    text = initialText;
  }

  const inputValue = (event: Event) => (event.target as HTMLInputElement).value;
</script>

<section
  class="workbench"
  aria-labelledby="workbench-title"
  data-ready={ready ? "" : undefined}
  bind:this={root}
>
  <h2 class="clay-sr-only" id="workbench-title">Try {name}</h2>
  <div class="workbench__main">
    {@render children()}
    {#if framework === "astro"}
      <p class="workbench__note">
        Astro components render on the server. This preview runs the Svelte build of the same markup
        and CSS.
      </p>
    {/if}
    <div class="workbench__code" data-copy-scope>
      <div class="workbench__code-bar">
        <h3>Code</h3>
        <Button size="small" variant="outlined" color="default" icon="copy" data-copy="">
          <span data-copy-label>Copy</span><span class="clay-sr-only"> code</span>
        </Button>
        <Button
          size="small"
          variant="outlined"
          color="default"
          icon="link"
          onclick={(event: MouseEvent) =>
            ((event.currentTarget as HTMLElement).dataset.copy = location.href)}
          data-copy=""
        >
          <span data-copy-label>Copy link</span><span class="clay-sr-only"> to this setup</span>
        </Button>
      </div>
      <CodeTokens tokens={code} />
    </div>
  </div>

  <form
    class="workbench__controls"
    aria-label={`${name} props`}
    onsubmit={(event) => event.preventDefault()}
  >
    <div class="workbench__controls-head">
      <h3>Props</h3>
      <Button size="small" variant="text" icon={false} disabled={!changed} onclick={reset}>
        Reset
      </Button>
    </div>
    <div class="workbench__fields">
      {#if initialText !== undefined}
        <TextField
          label="content"
          size="small"
          fullWidth
          value={text}
          oninput={(event) => (text = inputValue(event))}
        />
      {/if}
      {#each fields as control (`${framework}-${control.name}`)}
        {#if control.kind === "select"}
          <TextField
            select
            label={control.name}
            size="small"
            fullWidth
            options={optionsOf(control)}
            value={String(values[control.name] ?? "")}
            onchange={(event) => choose(control, inputValue(event))}
          />
        {:else}
          {@const problem = problemOf(control, values)}
          <TextField
            label={control.name}
            size="small"
            fullWidth
            icon={false}
            error={!!problem}
            helperText={problem}
            type={control.kind === "date" ? "date" : "text"}
            inputmode={control.kind === "number" ? "decimal" : undefined}
            required={control.required}
            value={shownText(control)}
            placeholder={control.name === "icon" ? "save" : undefined}
            oninput={(event) => setText(control, inputValue(event))}
            onchange={() => (draft = undefined)}
          />
        {/if}
      {/each}
    </div>
    {#if switches.length}
      <div class="workbench__switches">
        {#each switches as { name: prop } (`${framework}-${prop}`)}
          <FormControlLabel label={prop}>
            {#snippet control()}
              <Switch
                size="small"
                checked={values[prop] === true}
                onChange={(_event, checked) => set(prop, checked)}
              />
            {/snippet}
          </FormControlLabel>
        {/each}
      </div>
    {/if}
    {#if others[framework].length}
      <p class="workbench__others">
        Set in code: {#each others[framework] as other, at}{at ? ", " : ""}<code>{other}</code
          >{/each}
      </p>
    {/if}
  </form>
</section>

<style>
  .workbench {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
    margin-block: 8px 40px;
  }
  .workbench__main {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 14px;
    min-width: 0;
  }
  .workbench__note,
  .workbench__others {
    margin: 0;
    color: var(--clay-ink-muted);
    font-size: 0.875rem;
  }
  .workbench__code-bar,
  .workbench__controls-head {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-block-end: 10px;
  }
  .workbench h3 {
    margin: 0 auto 0 0;
    font-size: 1.0625rem;
  }
  .workbench__controls {
    align-self: start;
    min-width: 0;
    padding: 16px 18px 20px;
    border-radius: 24px;
    background: color-mix(in oklab, var(--clay-surface) 45%, var(--clay-page));
  }
  .workbench__fields {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 130px), 1fr));
    gap: 14px 12px;
  }
  .workbench__switches {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 190px), 1fr));
    gap: 4px 12px;
    margin-block-start: 18px;
  }
  .workbench__others {
    margin-block-start: 16px;
    overflow-wrap: anywhere;
  }
  @media (min-width: 1240px) {
    .workbench {
      grid-template-columns: minmax(0, 1fr) 328px;
    }
    .workbench__switches {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
