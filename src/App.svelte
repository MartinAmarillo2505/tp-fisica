<script lang="ts">
  import Juego from "./lib/Juego.svelte";
  import GraficoTemporal from "./lib/graficos/GraficoTemporal.svelte";
  import type { Muestra } from "./lib/juego/telemetria";

  let muestras = $state<Muestra[]>([]);
  const datosVy = $derived(muestras.map((s) => ({ x: s.t, y: s.velocidad.y })));
  const datosAy = $derived(muestras.map((s) => ({ x: s.t, y: s.aceleracion.y })));
  const datosVx = $derived(muestras.map((s) => ({ x: s.t, y: s.velocidad.x })));
  const datosRapidez = $derived(muestras.map((s) => ({ x: s.t, y: s.velocidad.magnitud() })));
</script>

<main>
  <section class="center">
    <Juego bind:muestras />
  </section>

  <section class="charts">
    <GraficoTemporal title="Vel(x) vs tiempo(s)" unit="vx (m/s)" color="#1971c2" data={datosVx} />
    <GraficoTemporal title="Vel(y) vs tiempo(s)" unit="vy (m/s)" color="#e8590c" data={datosVy} />
    <GraficoTemporal title="Rapidez vs tiempo(s)" unit="|v| (m/s)" color="#c2255c" data={datosRapidez} />
    <GraficoTemporal title="Aceleracion(y) vs tiempo(S)" unit="ay (m/s²)" color="#2f9e44" data={datosAy} />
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
