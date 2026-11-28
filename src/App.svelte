<script lang="ts">
  import Juego from "./lib/Juego.svelte";
  import GraficoTemporal from "./lib/graficos/GraficoTemporal.svelte";
  import type { Muestra } from "./lib/juego/types";

  let muestras = $state<Muestra[]>([]);
  const datosVx = $derived(muestras.map((s) => ({ x: s.t, y: s.velocidad.x })));
  const datosVy = $derived(muestras.map((s) => ({ x: s.t, y: s.velocidad.y })));
  const datosAy = $derived(muestras.map((s) => ({ x: s.t, y: s.aceleracion.y })));
</script>

<main>
  <section class="center">
    <Juego bind:muestras />
  </section>

  <section class="charts">
    <GraficoTemporal title="Velocidad en x vs tiempo" unit="vx (m/s)" color="#1971c2" data={datosVx} />
    <GraficoTemporal title="Velocidad en y vs tiempo" unit="vy (m/s)" color="#e8590c" data={datosVy} />
    <GraficoTemporal title="Aceleración en y vs tiempo" unit="ay (m/s²)" color="#2f9e44" data={datosAy} />
  </section>
</main>

<style>
  main {
    max-width: 1100px;
    margin: 0 auto;
    padding: 16px;
    display: grid;
    gap: 16px;
  }

  .center {
    width: min(100%, 980px);
    margin: 0 auto;
  }

  .charts {
    width: min(100%, 980px);
    margin: 0 auto;
    display: grid;
    gap: 12px;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 220px), 1fr));
  }
</style>
