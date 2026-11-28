<script lang="ts">
  import { onMount } from "svelte";
  import CanvasJuego from "./juego/CanvasJuego.svelte";
  import { Vec2D } from "./juego/posiciones";
  import { renderizarSimulacion } from "./juego/render";
  import { ANCHO_MUNDO, DT_MAX_CUADRO, Simulacion } from "./juego/simulacion";

  const VELOCIDAD_LANZAMIENTO_MAX = 28;
  const ESCALA_LANZAMIENTO = 0.18;
  const VELOCIDAD_LANZAMIENTO_MIN = 0.5;

  const simulacion = new Simulacion(9.8);

  let canvas = $state<HTMLCanvasElement | null>(null);
  let cssWidth = $state(0);
  let cssHeight = $state(0);

  let apuntando = $state(false);
  let pointerId = $state<number | null>(null);
  let tiroApuntado = $state<Vec2D | null>(null);

  const ctx = $derived(canvas?.getContext("2d") ?? null);
  let animationFrame = 0;
  let lastTimestamp = 0;

  function dibujar() {
    if (!ctx || !cssWidth || !cssHeight) return;
    const guia =
      apuntando && tiroApuntado
        ? { tiro: tiroApuntado, velocidad: calcularVelocidadLanzamiento(simulacion.proyectil.posicion, tiroApuntado).velocidad }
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
    dibujar();
  }

  function onpointerdown(e: PointerEvent) {
    const world = obtenerPuntoMundo(e.clientX, e.clientY);
    if (!canvas || !world || simulacion.estado !== "aiming") return;
    const grabRadius = Math.max(simulacion.proyectil.r * 3.2, 1.2);
    if (world.distanciaAlCuadrado(simulacion.proyectil.posicion) > grabRadius * grabRadius) return;

    apuntando = true;
    pointerId = e.pointerId;
    tiroApuntado = world.clone();
    canvas.setPointerCapture(e.pointerId);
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
    if (speed >= VELOCIDAD_LANZAMIENTO_MIN) simulacion.lanzar(velocidad);
    tiroApuntado = null;
    dibujar();
  }

  function loop(timestamp: number) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(DT_MAX_CUADRO, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    simulacion.tick(dt);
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
    <div class="buttons">
      <button type="button" onclick={reiniciarSimulacion}>Reiniciar</button>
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

  .buttons {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
  }
</style>
