<script lang="ts">
  import { onMount, untrack } from "svelte";
  import CanvasJuego from "./juego/CanvasJuego.svelte";
  import { Vec2D } from "./juego/posiciones";
  import { renderizarSimulacion } from "./juego/render";
  import { ANCHO_MUNDO, DT_MAX_CUADRO, Simulacion, type EstadoSimulacion } from "./juego/simulacion";
  import type { Muestra } from "./juego/types";

  const INTERVALO_MUESTRA = 1 / 30;
  const MAX_MUESTRAS = 1200;
  const VELOCIDAD_LANZAMIENTO_MAX = 28;
  const ESCALA_LANZAMIENTO = 0.18;
  const VELOCIDAD_LANZAMIENTO_MIN = 0.5;

  type Props = { muestras?: Muestra[] };

  let { muestras = $bindable<Muestra[]>([]) }: Props = $props();

  const simulacion = new Simulacion(9.8);

  let canvas = $state<HTMLCanvasElement | null>(null);
  let cssWidth = $state(0);
  let cssHeight = $state(0);

  let g = $state(9.8);
  let multiplicadorTiempo = $state(1);
  let estado = $state<EstadoSimulacion>("aiming");
  let tiempo = $state(0);
  let rapidez = $state(0);
  let apuntando = $state(false);
  let pointerId = $state<number | null>(null);
  let tiroApuntado = $state<Vec2D | null>(null);

  const ctx = $derived(canvas?.getContext("2d") ?? null);
  let animationFrame = 0;
  let lastTimestamp = 0;

  function tomarMuestra(forzar = false) {
    const ultima = muestras[muestras.length - 1];
    if (!forzar && ultima && simulacion.tiempo - ultima.t < INTERVALO_MUESTRA) return;

    const muestra: Muestra = {
      t: simulacion.tiempo,
      posicion: simulacion.proyectil.posicion.clone(),
      velocidad: simulacion.proyectil.velocidad.clone(),
      aceleracion: simulacion.obtenerAceleracion(),
    };

    muestras = [...muestras, muestra];
    if (muestras.length > MAX_MUESTRAS) muestras.shift();
  }

  function sincronizar() {
    estado = simulacion.estado;
    tiempo = simulacion.tiempo;
    rapidez = simulacion.proyectil.velocidad.magnitud();
  }

  function dibujar() {
    if (!ctx || !cssWidth || !cssHeight) return;
    const guia =
      apuntando && tiroApuntado
        ? {
            tiro: tiroApuntado,
            velocidad: calcularVelocidadLanzamiento(simulacion.proyectil.posicion, tiroApuntado).velocidad,
          }
        : undefined;
    renderizarSimulacion(ctx, simulacion, cssWidth, cssHeight, guia);
  }

  function obtenerPuntoMundo(clientX: number, clientY: number) {
    if (!canvas || !cssWidth || !cssHeight) return null;
    const { left, top } = canvas.getBoundingClientRect();

    const x = clientX - left;
    const y = clientY - top;

    const marginPx = cssWidth * 0.04;
    const pxPerMeter = (cssWidth - marginPx * 2) / ANCHO_MUNDO;

    return new Vec2D(x - marginPx, cssHeight - y - marginPx).multiplicar(1 / pxPerMeter);
  }

  function calcularVelocidadLanzamiento(anchor: Vec2D, pull: Vec2D) {
    const delta = anchor.restar(pull).multiplicar(ESCALA_LANZAMIENTO * 20);
    const speed = delta.magnitud();
    if (speed <= VELOCIDAD_LANZAMIENTO_MAX) return { velocidad: delta, speed };
    const velocidad = delta.multiplicar(VELOCIDAD_LANZAMIENTO_MAX / speed);
    return { velocidad, speed: velocidad.magnitud() };
  }

  function reiniciarSimulacion() {
    simulacion.reiniciar();
    muestras = [];
    sincronizar();
    dibujar();
  }

  function alternarPausa() {
    simulacion.alternarPausa();
    sincronizar();
    dibujar();
  }

  $effect(() => {
    simulacion.establecerGravedad(g);
    untrack(() => {
      sincronizar();
      dibujar();
    });
  });

  $effect(() => {
    simulacion.establecerVelocidadTiempo(multiplicadorTiempo);
  });

  function onpointerdown(e: PointerEvent) {
    const world = obtenerPuntoMundo(e.clientX, e.clientY);
    if (!canvas || !world || simulacion.estado !== "aiming") return;
    const grabRadius = Math.max(simulacion.proyectil.r * 3.2, 1.2);
    if (world.distanciaAlCuadrado(simulacion.proyectil.posicion) > grabRadius * grabRadius) return;

    apuntando = true;
    pointerId = e.pointerId;
    tiroApuntado = world.clone();
    canvas.setPointerCapture(e.pointerId);
    muestras = [];
    sincronizar();
    dibujar();
    e.preventDefault();
  }

  function onpointermove(e: PointerEvent) {
    if (!apuntando || pointerId !== e.pointerId) return;
    const world = obtenerPuntoMundo(e.clientX, e.clientY);
    if (!world) return;
    const ancla = simulacion.proyectil.posicion;
    const delta = world.restar(ancla);
    const maxPull = VELOCIDAD_LANZAMIENTO_MAX / (ESCALA_LANZAMIENTO * 20);
    const dist = delta.magnitud();
    const limitado = dist > maxPull ? delta.multiplicar(maxPull / dist) : delta;
    tiroApuntado = ancla.sumar(limitado);
    dibujar();
  }

  function onpointerup(e: PointerEvent) {
    if (!apuntando || pointerId !== e.pointerId || !tiroApuntado) return;
    const ancla = simulacion.proyectil.posicion;
    const { velocidad, speed } = calcularVelocidadLanzamiento(ancla, tiroApuntado);
    apuntando = false;
    pointerId = null;
    if (canvas?.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (speed >= VELOCIDAD_LANZAMIENTO_MIN) {
      simulacion.lanzar(velocidad);
      muestras = [];
      tomarMuestra(true);
    }
    tiroApuntado = null;
    sincronizar();
    dibujar();
  }

  function loop(timestamp: number) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(DT_MAX_CUADRO, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    simulacion.tick(dt);
    if (simulacion.estado === "flying" || simulacion.estado === "hit" || simulacion.estado === "miss") {
      tomarMuestra();
    }
    sincronizar();
    dibujar();
    animationFrame = requestAnimationFrame(loop);
  }

  onMount(() => {
    const alCambiarVisibilidad = () => {
      if (!document.hidden) return;
      lastTimestamp = 0;
      simulacion.sincronizarTiempo();
    };
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    simulacion.reiniciar();
    sincronizar();
    dibujar();
    animationFrame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(animationFrame);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    };
  });
</script>

<div class="juego">
  <CanvasJuego
    bind:cssWidth
    bind:cssHeight
    bind:canvas
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onresize={dibujar}
  />

  <div class="panel">
    <div class="status">
      <span>t = {tiempo.toFixed(2)} s</span>
      <span>|v| = {rapidez.toFixed(1)} m/s</span>
    </div>

    <div class="controls">
      <label class="control">
        <span>Gravedad g: {g.toFixed(1)} m/s²</span>
        <input type="range" min="0" max="20" step="0.1" bind:value={g} />
      </label>

      <label class="control">
        <span>Velocidad simulación: {multiplicadorTiempo.toFixed(2)}x</span>
        <input type="range" min="0.25" max="4" step="0.25" bind:value={multiplicadorTiempo} />
      </label>
    </div>

    <div class="buttons">
      <button type="button" onclick={reiniciarSimulacion}>Reiniciar</button>
      <button type="button" onclick={alternarPausa} disabled={estado !== "flying" && estado !== "paused"}>
        {estado === "paused" ? "Reanudar" : "Pausar"}
      </button>
    </div>
  </div>
</div>

<style>
  .juego {
    width: min(100%, 980px);
    margin: 0 auto;
    display: grid;
    gap: 12px;
  }

  .panel {
    display: grid;
    gap: 10px;
    padding: 12px;
    border: 1px solid #cdcdcd;
    border-radius: 5px;
  }

  .status {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .controls {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .control {
    display: flex;
    flex-direction: column;
    gap: 6px;
    text-align: left;
  }

  @media (min-width: 720px) {
    .controls {
      flex-direction: row;
    }

    .control {
      flex: 1;
    }
  }

  .buttons {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }
</style>
