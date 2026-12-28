<script lang="ts">
  import { onMount } from "svelte";
  import { Button, ButtonGroup, TextField } from "@claymo/svelte";
  import { checkTheme, fixContrast, type Check } from "./color";
  import StudioScene from "./StudioScene.svelte";
  import {
    readTheme,
    studioModes,
    themeCss,
    themeLink,
    themePrompt,
    writeTheme,
    type PaletteTokens,
    type StudioMode,
    type StudioTheme,
  } from "./theme-state";

  interface Props {
    palettes: Record<string, PaletteTokens>;
    options: { value: string; label: string }[];
  }
  let { palettes, options }: Props = $props();

  const STORAGE = "clay-studio";
  const roles = ["primary", "secondary", "success", "error", "warning", "info"];
  const groups = [
    { title: "Page and clay", tokens: ["page", "surface", "ink", "ink-muted", "edge", "focus"] },
    ...roles.map((role) => ({
      title: role[0].toUpperCase() + role.slice(1),
      tokens: [role, `${role}-on`, `${role}-ink`],
    })),
  ];
  const meaning: Record<string, string> = {
    page: "Page",
    surface: "Clay surface",
    ink: "Text",
    "ink-muted": "Muted text",
    edge: "Borders",
    focus: "Focus ring",
  };
  const labelOf = (token: string) =>
    meaning[token] ??
    (token.endsWith("-on") ? "Text on fill" : token.endsWith("-ink") ? "As text" : "Fill");

  let theme = $state<StudioTheme>({ palette: "default", edits: { light: {}, dark: {} } });
  let mode = $state<StudioMode>("light");
  let draft = $state<{ token: string; input: string }>();
  let ready = $state(false);

  const base = $derived(palettes[theme.palette]);
  const tokens = $derived({
    light: { ...base.light, ...theme.edits.light },
    dark: { ...base.dark, ...theme.edits.dark },
  });
  const checks = $derived({ light: checkTheme(tokens.light), dark: checkTheme(tokens.dark) });
  const failing = (list: Check[]) => list.filter(({ pass }) => !pass).length;
  // Problems first; the order within each half stays put.
  const shown = $derived([...checks[mode]].sort((a, b) => Number(a.pass) - Number(b.pass)));
  const css = $derived(themeCss(theme, base));
  const paletteLabel = $derived(options.find(({ value }) => value === theme.palette)!.label);
  const prompt = $derived(themePrompt(theme, paletteLabel, css));
  const edited = $derived(css !== "");
  const sceneStyle = $derived(
    Object.entries(tokens[mode])
      .map(([name, hex]) => `--clay-${name}: ${hex}`)
      .join("; "),
  );

  onMount(() => {
    const params = new URLSearchParams(location.search);
    const shared = ["palette", "light", "dark"].some((name) => params.has(name));
    let stored = "";
    try {
      stored = localStorage.getItem(STORAGE) ?? "";
    } catch {
      // Storage unavailable: the URL still carries the theme.
    }
    theme = readTheme(shared ? params : new URLSearchParams(stored), palettes);
    const root = document.documentElement;
    mode = getComputedStyle(root).colorScheme.includes("dark")
      ? root.dataset.theme === "dark" || matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : "light";
    ready = true;
  });

  $effect(() => {
    if (!ready) return;
    const url = new URL(location.href);
    writeTheme(theme, url.searchParams);
    if (url.href !== location.href) history.replaceState(history.state, "", url);
    try {
      localStorage.setItem(STORAGE, url.searchParams.toString());
    } catch {
      // Storage unavailable: the URL still carries the theme.
    }
  });

  function edit(token: string, hex: string) {
    const next = hex.toLowerCase();
    const { [token]: _previous, ...others } = theme.edits[mode];
    const changed = next === base[mode][token] ? others : { ...others, [token]: next };
    theme = { ...theme, edits: { ...theme.edits, [mode]: changed } };
  }

  /** The preview follows every complete color; anything shorter waits in the field. */
  function editText(token: string, event: Event) {
    const input = (event.target as HTMLInputElement).value;
    draft = { token, input };
    const hex = /^#?([0-9a-f]{6})$/i.exec(input.trim())?.[1];
    if (hex) edit(token, `#${hex}`);
  }

  function fix({ pair }: Check) {
    const { token, min } = pair!;
    // The same text sits on the page and on clay: satisfy both at once.
    const backgrounds = checks[mode]
      .filter((check) => check.pair?.token === token)
      .map((check) => tokens[mode][check.pair!.on]);
    edit(token, fixContrast(tokens[mode][token], backgrounds, min));
  }

  function choosePalette(palette: string) {
    theme = { palette, edits: { light: {}, dark: {} } };
  }
</script>

<div class="studio" data-ready={ready ? "" : undefined}>
  <div class="studio__start">
    <TextField
      select
      label="Start from"
      {options}
      value={theme.palette}
      onchange={(event) => choosePalette((event.target as HTMLSelectElement).value)}
    />
    <ButtonGroup variant="outlined" color="default" aria-label="Mode to edit">
      {#each studioModes as choice}
        <Button icon={false} aria-pressed={mode === choice} onclick={() => (mode = choice)}>
          {choice === "light" ? "Light" : "Dark"}
        </Button>
      {/each}
    </ButtonGroup>
    <Button
      variant="text"
      icon={false}
      disabled={!edited}
      onclick={() => choosePalette(theme.palette)}
    >
      Undo all edits
    </Button>
  </div>

  <div class="studio__body">
    <section
      class="studio__scene"
      aria-label={`Preview, ${mode}`}
      style={sceneStyle}
      style:color-scheme={mode}
    >
      <StudioScene />
    </section>

    <section class="studio__checks" aria-labelledby="checks-title">
      <h2 id="checks-title">Contrast</h2>
      <p role="status">
        {#each studioModes as each, at}
          {@const count = failing(checks[each])}
          {at ? " " : ""}{each === "light" ? "Light" : "Dark"}: {count
            ? `${count} of ${checks[each].length} checks fail.`
            : `all ${checks[each].length} checks pass.`}
        {/each}
      </p>
      <ul>
        {#each shown as check (check.id)}
          <li data-fail={check.pass ? undefined : ""}>
            {#if check.pair && check.pair.min < 4.5}
              <!-- Edges and rings are lines, so the sample is one too. -->
              <span
                class="studio__sample studio__sample--line"
                aria-hidden="true"
                style={`background: ${tokens[mode][check.pair.on]}; border-color: ${tokens[mode][check.pair.token]}`}
              ></span>
            {:else if check.pair}
              <span
                class="studio__sample"
                aria-hidden="true"
                style={`background: ${tokens[mode][check.pair.on]}; color: ${tokens[mode][check.pair.token]}`}
                >Aa</span
              >
            {:else}
              <span
                class="studio__sample"
                aria-hidden="true"
                style={`background: linear-gradient(90deg, ${tokens[mode].page} 50%, ${tokens[mode].surface} 50%)`}
              ></span>
            {/if}
            <span class="studio__pair">{check.label}</span>
            <span class="studio__value">{check.value}<small>{check.rule}</small></span>
            <strong>{check.pass ? "Pass" : "Fail"}</strong>
            {#if !check.pass && check.pair}
              <Button
                size="small"
                variant="outlined"
                color="default"
                icon={false}
                onclick={() => fix(check)}
              >
                Fix<span class="clay-sr-only"> {check.label}</span>
              </Button>
            {/if}
          </li>
        {/each}
      </ul>
    </section>

    <form
      class="studio__tokens"
      aria-label={`Token colors, ${mode}`}
      onsubmit={(event) => event.preventDefault()}
    >
      {#each groups as group}
        <fieldset>
          <legend>{group.title}</legend>
          {#each group.tokens as token (token)}
            <div class="studio__token">
              <input
                type="color"
                value={tokens[mode][token]}
                aria-label={`${labelOf(token)} picker, ${token}`}
                oninput={(event) => edit(token, event.currentTarget.value)}
              />
              <TextField
                label={labelOf(token)}
                size="small"
                icon={false}
                spellcheck="false"
                autocapitalize="off"
                aria-label={`${labelOf(token)}, ${token}, hex color`}
                value={draft?.token === token ? draft.input : tokens[mode][token]}
                oninput={(event) => editText(token, event)}
                onchange={() => (draft = undefined)}
              />
            </div>
          {/each}
        </fieldset>
      {/each}
    </form>
  </div>

  <div class="studio__export">
    <section data-copy-scope aria-labelledby="export-css">
      <div class="studio__export-bar">
        <h2 id="export-css">CSS</h2>
        <Button size="small" variant="outlined" color="default" icon="copy" data-copy="">
          <span data-copy-label>Copy</span><span class="clay-sr-only"> CSS</span>
        </Button>
      </div>
      <!-- prettier-ignore -->
      <pre class="code"><code>{css || `/* No edits yet. For ${paletteLabel}, ${theme.palette === "default" ? "leave data-palette off <html>" : `set <html data-palette="${theme.palette}">`}. */\n`}</code></pre>
    </section>
    <section data-copy-scope aria-labelledby="export-prompt">
      <div class="studio__export-bar">
        <h2 id="export-prompt">Prompt for your agent</h2>
        <Button size="small" variant="outlined" color="default" icon="copy" data-copy="">
          <span data-copy-label>Copy</span><span class="clay-sr-only"> prompt</span>
        </Button>
        <Button
          size="small"
          variant="outlined"
          color="default"
          icon="link"
          data-copy=""
          onclick={(event: MouseEvent) =>
            ((event.currentTarget as HTMLElement).dataset.copy = themeLink(theme, location.href))}
        >
          <span data-copy-label>Copy link</span><span class="clay-sr-only"> to this theme</span>
        </Button>
      </div>
      <pre class="code"><code>{prompt}</code></pre>
    </section>
  </div>
</div>

<style>
  .studio h2 {
    margin: 0;
    font-size: 1.375rem;
    letter-spacing: -0.015em;
  }
  .studio__start {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 16px;
    margin-block-end: 24px;
  }
  .studio__body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 32px;
  }
  .studio__scene {
    border: var(--clay-border-width) solid var(--clay-edge);
    border-radius: 28px;
    background: var(--clay-page);
    color: var(--clay-ink);
  }
  .studio__checks p {
    margin: 4px 0 12px;
    color: var(--clay-ink-muted);
  }
  .studio__checks ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr));
    gap: 0 28px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .studio__checks li {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 52px;
    border-block-end: var(--clay-border-width) solid
      color-mix(in oklab, var(--clay-edge), transparent 70%);
  }
  .studio__sample {
    display: grid;
    flex: none;
    place-items: center;
    width: 36px;
    height: 36px;
    border: var(--clay-border-width) solid var(--clay-edge);
    border-radius: 10px;
    font-weight: 600;
  }
  .studio__sample--line {
    border-width: 4px;
  }
  .studio__pair {
    flex: 1;
    min-width: 0;
    line-height: 1.25;
  }
  .studio__value {
    text-align: end;
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
  }
  .studio__value small {
    display: block;
    color: var(--clay-ink-muted);
    font-size: 0.8125rem;
  }
  .studio__checks strong {
    min-width: 2.4em;
    color: var(--clay-success-ink);
  }
  .studio__checks li[data-fail] strong {
    color: var(--clay-error-ink);
  }
  .studio__tokens {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr));
    align-content: start;
    gap: 28px;
  }
  .studio__tokens fieldset {
    display: grid;
    align-content: start;
    gap: 12px;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .studio__tokens legend {
    padding: 0 0 10px;
    font-size: 1.125rem;
    font-weight: 600;
  }
  .studio__token {
    display: flex;
    align-items: end;
    gap: 12px;
  }
  .studio__token :global(.clay-text-field) {
    flex: 1;
    min-width: 0;
  }
  .studio__token input[type="color"] {
    flex: none;
    box-sizing: border-box;
    width: 44px;
    height: 44px;
    padding: 0;
    border: var(--clay-border-width) solid var(--clay-edge);
    border-radius: 14px;
    background: none;
    cursor: pointer;
    overflow: hidden;
  }
  .studio__token input[type="color"]::-webkit-color-swatch-wrapper {
    padding: 0;
  }
  .studio__token input[type="color"]::-webkit-color-swatch {
    border: 0;
  }
  .studio__token input[type="color"]::-moz-color-swatch {
    border: 0;
  }
  .studio__export {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 400px), 1fr));
    gap: 28px;
    margin-block-start: 48px;
  }
  .studio__export-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  .studio__export-bar h2 {
    margin-inline-end: auto;
  }
  .studio__export section {
    min-width: 0;
  }
  .studio__export pre {
    color: var(--code-ink);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  /* Narrow: preview, colors, results. Wide: the colors run beside both. */
  .studio__checks {
    order: 1;
  }
  @media (min-width: 1240px) {
    .studio__body {
      grid-template-columns: minmax(0, 1fr) 260px;
      grid-template-rows: auto 1fr;
    }
    .studio__checks {
      order: 0;
      grid-column: 1;
    }
    .studio__tokens {
      grid-area: 1 / 2 / span 2;
    }
    .studio__tokens {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
