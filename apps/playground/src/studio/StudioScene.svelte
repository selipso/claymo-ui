<script lang="ts">
  import {
    Alert,
    Button,
    Card,
    CardActions,
    CardContent,
    CardHeader,
    Checkbox,
    Chip,
    FormControlLabel,
    LinearProgress,
    Slider,
    Switch,
    TextField,
  } from "@claymo/svelte";

  const roles = ["primary", "secondary", "success", "error", "warning", "info"] as const;
</script>

<div class="scene">
  <Card as="section" aria-label="Sample card">
    <CardHeader title="Glaze firing" subheader="Kiln 4, cone 10" />
    <CardContent>
      <div class="scene__stack">
        <LinearProgress aria-label="Firing progress" variant="determinate" value={62} />
        <Slider aria-label="Target temperature" defaultValue={70} />
        <TextField label="Potter" size="small" defaultValue="Mara Lind" fullWidth />
      </div>
    </CardContent>
    <CardActions>
      <Button size="small">Start firing</Button>
      <Button size="small" variant="text" icon={false}>Cancel</Button>
    </CardActions>
  </Card>
  <div class="scene__stack">
    <div class="scene__row">
      {#each roles as color}<Button size="small" {color} icon={false}>{color}</Button>{/each}
    </div>
    <div class="scene__row">
      {#each roles as color}
        <Button size="small" {color} variant="outlined" icon={false}>{color}</Button>
      {/each}
    </div>
    <div class="scene__row">
      <Chip label="Stoneware" size="small" icon={false} />
      <Chip label="Food safe" size="small" color="success" icon={false} />
      <FormControlLabel label="Vent open">
        {#snippet control()}<Switch size="small" defaultChecked />{/snippet}
      </FormControlLabel>
      <FormControlLabel label="Notify me">
        {#snippet control()}<Checkbox size="small" defaultChecked color="secondary" />{/snippet}
      </FormControlLabel>
    </div>
    <Alert severity="warning" role="status">The lid is still warm.</Alert>
    <p>Body text on the page. <span>Muted text sits beside it.</span></p>
  </div>
</div>

<style>
  .scene {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 270px), 1fr));
    gap: 24px;
    padding: 24px;
  }
  .scene__stack {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 18px;
    min-width: 0;
  }
  .scene__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
  }
  p {
    margin: 0;
  }
  p span {
    color: var(--clay-ink-muted);
  }
</style>
