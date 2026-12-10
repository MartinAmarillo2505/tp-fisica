<script lang="ts">
  import type { HTMLInputAttributes } from "svelte/elements";

  type Props = HTMLInputAttributes & {
    etiqueta: string;
    default?: number;
  } & ({ opcional: true; value: number | null } | { opcional?: false; value: number });

  let { etiqueta, value = $bindable(), opcional = false, default: valorPorDefecto = 0, ...resto }: Props = $props();

  const aplicado = $derived(!opcional || value !== null);
  const disabled = $derived(resto.disabled === true || (opcional && !aplicado));

  // svelte-ignore state_referenced_locally
  let valorInterno = $state(value ?? valorPorDefecto);

  $effect(() => {
    if (value !== null && Number.isFinite(value)) valorInterno = value;
  });

  function onInput(e: Event) {
    const v = (e.currentTarget as HTMLInputElement).valueAsNumber;
    if (!Number.isFinite(v)) return;
    valorInterno = v;
    value = v;
  }

  function onToggleAplicar(e: Event) {
    const checked = (e.currentTarget as HTMLInputElement).checked;
    value = checked ? valorInterno : null;
  }
</script>

{#if opcional}
  <div class="control">
    <div class="option-header">
      <span>{etiqueta}</span>
      <label class="checkbox-inline">
        <input type="checkbox" checked={aplicado} onchange={onToggleAplicar} disabled={resto.disabled} />
        <span>Aplicar</span>
      </label>
    </div>
    <div class="input-pair">
      <input {...resto} type="range" value={valorInterno} oninput={onInput} {disabled} />
      <input {...resto} type="number" class="num-input" value={valorInterno} oninput={onInput} {disabled} />
    </div>
  </div>
{:else}
  <label class="control">
    <span>{etiqueta}</span>
    <input {...resto} type="range" value={value ?? valorInterno} oninput={onInput} disabled={resto.disabled} />
  </label>
{/if}

<style>
  .control {
    display: flex;
    flex-direction: column;
    gap: 6px;
    text-align: left;
  }

  .input-pair {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .input-pair input[type="range"] {
    flex: 1;
    min-width: 0;
  }

  .num-input {
    width: 72px;
    padding: 4px 6px;
    border: 1px solid #bbb;
    border-radius: 4px;
    font-size: 0.9em;
  }

  .option-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .checkbox-inline {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: 0.9em;
    cursor: pointer;
  }

  @media (min-width: 720px) {
    .control {
      flex: 1 1 220px;
    }
  }
</style>
