<script lang="ts">
  import { onMount, untrack } from "svelte";
  import CanvasJuego from "./juego/CanvasJuego.svelte";
  import Control from "./juego/Control.svelte";
  import { obtenerDimensionesCss } from "./juego/coordinates";
  import { renderizarSimulacion } from "./juego/render";
  import { agregarMuestra, type Muestra } from "./juego/telemetria";
  import { Vec2D } from "./simulador/ecuaciones";
  import {
    TIEMPO_MAX,
    TIEMPO_MIN,
    VELOCIDAD_LANZAMIENTO_MAX,
    resolverCombinacionParametros,
    type ParametrosDisparo,
    type ResultadoResolucion,
  } from "./simulador/disparo";
  import { ANCHO_MUNDO, DT_MAX_CUADRO, Simulacion, type EstadoSimulacion } from "./simulador/simulacion";
  import { calcularImpacto, calcularTope } from "./simulador/trayectoria";

  const VELOCIDAD_LANZAMIENTO_MIN = 0.5;
  const VELOCIDAD_LANZAMIENTO_POR_METRO = 3.6;

  type Props = { muestras?: Muestra[] };

  let { muestras = $bindable<Muestra[]>([]) }: Props = $props();

  const simulacion = new Simulacion(9.8);

  let canvas = $state<HTMLCanvasElement | null>(null);

  let g = $state(9.8);
  let multiplicadorTiempo = $state(1);

  // Controles con slider + entrada manual + casilla "Aplicar"
  let velocidadInicialSlider = $state<number | null>(null);
  let anguloGrados = $state<number | null>(null);
  let distanciaLlegada = $state<number | null>(null);
  let alturaSlider = $state<number | null>(null);
  let tiempoSlider = $state<number | null>(null);

  let velocidadInicial = $state<Vec2D | null>(null);
  let posicionInicial = $state<Vec2D | null>(null);
  let distanciaCalculada = $state<number | null>(null);

  let estado = $state<EstadoSimulacion>("aiming");
  let tiempo = $state(0);
  let rapidez = $state(0);
  let apuntando = $state(false);
  let pointerId = $state<number | null>(null);
  let tiroApuntado = $state<Vec2D | null>(null);

  const ctx = $derived(canvas?.getContext("2d") ?? null);
  let animationFrame = 0;
  let lastTimestamp = 0;

  function clamp(val: number, min: number, max: number) {
    if (!Number.isFinite(val)) return min;
    return Math.min(max, Math.max(min, val));
  }

  const velocidadAplicada = $derived(distanciaLlegada === null ? velocidadInicialSlider : null);

  const cantidadAplicados = $derived(
    (velocidadAplicada !== null ? 1 : 0) +
      (anguloGrados !== null ? 1 : 0) +
      (distanciaLlegada !== null ? 1 : 0) +
      (alturaSlider !== null ? 1 : 0) +
      (tiempoSlider !== null ? 1 : 0),
  );

  const combinacionValidaParaDisparo = $derived(cantidadAplicados >= 1);

  const parametrosDisparo = $derived<ParametrosDisparo>({
    gravedad: g,
    velocidad: velocidadAplicada,
    angulo: anguloGrados,
    distancia: distanciaLlegada,
    altura: alturaSlider,
    tiempo: tiempoSlider,
  });

  type ResolucionDisparo = { exito: true; resultado: ResultadoResolucion } | { exito: false; motivo: string };

  const resolucionDisparo = $derived.by((): ResolucionDisparo | null => {
    if (!combinacionValidaParaDisparo || !posicionInicial) return null;
    try {
      return {
        exito: true,
        resultado: resolverCombinacionParametros(parametrosDisparo, posicionInicial),
      };
    } catch (error) {
      return { exito: false, motivo: error instanceof Error ? error.message : "No se pudo resolver el disparo" };
    }
  });

  const resolucionActual = $derived(resolucionDisparo?.exito ? resolucionDisparo.resultado : null);
  const motivoResolucion = $derived(resolucionDisparo && !resolucionDisparo.exito ? resolucionDisparo.motivo : null);

  const puedeDisparar = $derived.by(() => {
    if (!combinacionValidaParaDisparo) return false;
    if (estado !== "aiming") return false;
    return resolucionActual !== null;
  });

  function dispararPorCombinacion() {
    if (!combinacionValidaParaDisparo) return;

    if (alturaSlider !== null) {
      const yClamp = Math.max(0, alturaSlider);
      simulacion.proyectil.posicion = new Vec2D(simulacion.proyectil.posicion.x, yClamp);
    }

    const ancla = simulacion.proyectil.posicion;
    let res: ResultadoResolucion;
    try {
      res = resolverCombinacionParametros(parametrosDisparo, ancla);
    } catch {
      return;
    }

    if (anguloGrados !== null && distanciaLlegada !== null && velocidadAplicada === null) {
      velocidadInicialSlider = Math.min(VELOCIDAD_LANZAMIENTO_MAX, res.v0);
    } else if (anguloGrados !== null && velocidadAplicada !== null) {
      distanciaLlegada = res.xLlegada;
    } else if (velocidadAplicada !== null && distanciaLlegada !== null && anguloGrados === null) {
      anguloGrados = res.anguloDeg;
    }

    distanciaCalculada = res.xLlegada;
    if (tiempoSlider === null && res.tVuelo > 0) {
      tiempoSlider = clamp(res.tVuelo, TIEMPO_MIN, TIEMPO_MAX);
    }

    apuntando = false;
    pointerId = null;
    tiroApuntado = null;

    velocidadInicial = res.velocidad.clone();
    posicionInicial = ancla.clone();
    simulacion.lanzar(res.velocidad);
    muestras = agregarMuestra([], simulacion, true);
    sincronizar();
    dibujar();
  }

  function calcularVelocidadConRestricciones(ancla: Vec2D, baseVelocidad: Vec2D) {
    let vel = baseVelocidad.clone();

    if (velocidadAplicada !== null) {
      const magDeseada = Math.max(0, Math.min(VELOCIDAD_LANZAMIENTO_MAX, velocidadAplicada));
      const magActual = vel.magnitud();
      if (magActual > 0) {
        vel = vel.multiplicar(magDeseada / magActual);
      } else {
        const rad = ((anguloGrados ?? 45) * Math.PI) / 180;
        vel = Vec2D.desdePolar(magDeseada, rad);
      }
    }

    if (anguloGrados !== null) {
      const mag = vel.magnitud();
      const rad = (anguloGrados * Math.PI) / 180;
      vel = Vec2D.desdePolar(mag, rad);
    }

    if (distanciaLlegada !== null) {
      const dx = Math.max(0.5, distanciaLlegada - ancla.x);
      const y0 = ancla.y;
      const vy = vel.y;

      if (g > 0) {
        const discriminante = vy * vy + 2 * g * y0;
        const tVuelo =
          tiempoSlider !== null
            ? Math.max(0.1, tiempoSlider)
            : Math.max(0.15, (vy + Math.sqrt(Math.max(0, discriminante))) / g);
        const vxNecesaria = dx / tVuelo;
        vel = new Vec2D(vxNecesaria, vy);
      } else {
        const tRef = tiempoSlider !== null ? Math.max(0.1, tiempoSlider) : Math.max(1, Math.abs(vy));
        vel = new Vec2D(dx / tRef, vy);
      }
    }

    const speed = vel.magnitud();
    if (speed > VELOCIDAD_LANZAMIENTO_MAX) {
      vel = vel.multiplicar(VELOCIDAD_LANZAMIENTO_MAX / speed);
    }

    return { velocidad: vel, speed: vel.magnitud() };
  }

  const velocidadGuia = $derived.by(() => {
    if (!apuntando || !tiroApuntado) return null;
    const base = calcularVelocidadLanzamiento(simulacion.proyectil.posicion, tiroApuntado);
    return calcularVelocidadConRestricciones(simulacion.proyectil.posicion, base.velocidad);
  });

  const anguloSalidaActual = $derived.by(() => {
    if (velocidadGuia) {
      return velocidadGuia.velocidad.anguloGrados();
    }
    if (velocidadInicial && (velocidadInicial.x !== 0 || velocidadInicial.y !== 0)) {
      return velocidadInicial.anguloGrados();
    }
    return anguloGrados;
  });

  const alturaMaxima = $derived.by(() => {
    const yActualMax = muestras.reduce((max, m) => Math.max(max, m.posicion.y), simulacion.proyectil.posicion.y);

    if (resolucionActual && estado === "aiming") {
      return resolucionActual.yMax;
    }

    if (velocidadGuia) {
      return simulacion.calcularTrayectoria(velocidadGuia.velocidad).tope.y;
    }

    if (velocidadInicial && posicionInicial && g > 0 && velocidadInicial.y > 0) {
      const tope = calcularTope(simulacion, velocidadInicial, posicionInicial);
      return Math.max(tope.y, yActualMax);
    }

    return yActualMax;
  });

  const distanciaLlegadaEstimada = $derived.by(() => {
    if (resolucionActual && estado === "aiming") {
      return resolucionActual.xLlegada;
    }
    if (distanciaCalculada !== null && estado !== "aiming") {
      return distanciaCalculada;
    }
    if (distanciaLlegada !== null) return distanciaLlegada;

    if (velocidadGuia) {
      return simulacion.calcularTrayectoria(velocidadGuia.velocidad).impacto?.x ?? null;
    }

    const v0 = velocidadInicial;
    if (!v0) return null;

    const origen = posicionInicial ?? simulacion.proyectil.posicion;
    return calcularImpacto(simulacion, v0, origen)?.x ?? null;
  });

  function sincronizar() {
    estado = simulacion.estado;
    tiempo = simulacion.tiempo;
    rapidez = simulacion.proyectil.velocidad.magnitud();
  }

  function dibujar() {
    if (!canvas || !ctx) return;
    const { cssWidth, cssHeight } = obtenerDimensionesCss(canvas);
    const guia =
      apuntando && tiroApuntado && velocidadGuia
        ? {
            tiro: tiroApuntado,
            velocidad: velocidadGuia.velocidad,
          }
        : undefined;
    renderizarSimulacion(ctx, simulacion, cssWidth, cssHeight, guia);
  }

  function obtenerPuntoMundo(clientX: number, clientY: number) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cssWidth = Math.max(1, rect.width);
    const cssHeight = Math.max(1, rect.height);

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    const marginPx = cssWidth * 0.04;
    const pxPerMeter = (cssWidth - marginPx * 2) / ANCHO_MUNDO;

    return new Vec2D(x - marginPx, cssHeight - y - marginPx).multiplicar(1 / pxPerMeter);
  }

  function calcularVelocidadLanzamiento(anchor: Vec2D, pull: Vec2D) {
    const delta = anchor.restar(pull).multiplicar(VELOCIDAD_LANZAMIENTO_POR_METRO);
    const speed = delta.magnitud();
    if (speed <= VELOCIDAD_LANZAMIENTO_MAX) return { velocidad: delta, speed };
    const velocidad = delta.multiplicar(VELOCIDAD_LANZAMIENTO_MAX / speed);
    return { velocidad, speed: velocidad.magnitud() };
  }

  function reiniciarSimulacion() {
    simulacion.reiniciar();
    if (alturaSlider !== null) {
      simulacion.proyectil.posicion = new Vec2D(simulacion.proyectil.posicion.x, Math.max(0, alturaSlider));
    }
    muestras = [];
    velocidadInicial = null;
    distanciaCalculada = null;
    posicionInicial = simulacion.proyectil.posicion.clone();
    sincronizar();
    dibujar();
  }

  function alternarPausa() {
    simulacion.alternarPausa();
    sincronizar();
    dibujar();
  }

  function onKeyDown(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
      return;
    }
    if ((e.code === "Space" || e.key === "Enter") && puedeDisparar) {
      e.preventDefault();
      dispararPorCombinacion();
    }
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

  $effect(() => {
    if (alturaSlider !== null && simulacion.estado === "aiming") {
      const yLim = Math.max(0, alturaSlider);
      simulacion.proyectil.posicion = new Vec2D(simulacion.proyectil.posicion.x, yLim);
      posicionInicial = simulacion.proyectil.posicion.clone();
      untrack(() => dibujar());
    }
  });

  $effect(() => {
    if (tiempoSlider !== null && (simulacion.estado === "flying" || simulacion.estado === "paused")) {
      if (simulacion.tiempo >= tiempoSlider) {
        simulacion.tiempo = tiempoSlider;
        simulacion.pausar();
        untrack(() => {
          muestras = agregarMuestra(muestras, simulacion, true);
          sincronizar();
          dibujar();
        });
      }
    }
  });

  $effect(() => {
    if (velocidadGuia) untrack(() => dibujar());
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
    const maxPull = VELOCIDAD_LANZAMIENTO_MAX / VELOCIDAD_LANZAMIENTO_POR_METRO;
    const dist = delta.magnitud();
    const limitado = dist > maxPull ? delta.multiplicar(maxPull / dist) : delta;
    tiroApuntado = ancla.sumar(limitado);
    dibujar();
  }

  function onpointerup(e: PointerEvent) {
    if (!apuntando || pointerId !== e.pointerId || !tiroApuntado) return;
    const ancla = simulacion.proyectil.posicion;
    const base = calcularVelocidadLanzamiento(ancla, tiroApuntado);
    const { velocidad, speed } = calcularVelocidadConRestricciones(ancla, base.velocidad);

    apuntando = false;
    pointerId = null;
    if (canvas?.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    if (speed >= VELOCIDAD_LANZAMIENTO_MIN) {
      velocidadInicial = velocidad.clone();
      distanciaCalculada = null;
      posicionInicial = ancla.clone();
      simulacion.lanzar(velocidad);
      muestras = agregarMuestra([], simulacion, true);
    }
    tiroApuntado = null;
    sincronizar();
    dibujar();
  }

  function loop(timestamp: number) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const dt = Math.min(DT_MAX_CUADRO, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;

    if (simulacion.estado === "flying") {
      if (tiempoSlider !== null) {
        if (simulacion.tiempo >= tiempoSlider) {
          simulacion.tiempo = tiempoSlider;
          simulacion.pausar();
          muestras = agregarMuestra(muestras, simulacion, true);
        } else {
          const dtEfectivo = dt * simulacion.velocidadTiempo;
          if (simulacion.tiempo + dtEfectivo >= tiempoSlider) {
            const dtRestanteReal = Math.max(
              0,
              (tiempoSlider - simulacion.tiempo) / Math.max(1e-6, simulacion.velocidadTiempo),
            );
            simulacion.tick(dtRestanteReal);
            simulacion.tiempo = tiempoSlider;
            simulacion.pausar();
            muestras = agregarMuestra(muestras, simulacion, true);
          } else {
            simulacion.tick(dt);
            muestras = agregarMuestra(muestras, simulacion);
          }
        }
      } else {
        simulacion.tick(dt);
        if (simulacion.estado === "flying" || simulacion.estado === "hit" || simulacion.estado === "miss") {
          muestras = agregarMuestra(muestras, simulacion);
        }
      }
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
    window.addEventListener("keydown", onKeyDown);
    simulacion.reiniciar();
    posicionInicial = simulacion.proyectil.posicion.clone();
    sincronizar();
    dibujar();
    animationFrame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(animationFrame);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      window.removeEventListener("keydown", onKeyDown);
    };
  });
</script>

<div class="juego">
  <CanvasJuego bind:canvas {onpointerdown} {onpointermove} {onpointerup} />

  <div class="panel">
    <div class="status">
      <span>t = {tiempo.toFixed(2)} s{tiempoSlider !== null ? ` / ${tiempoSlider.toFixed(2)} s` : ""}</span>
      <span>|v| = {rapidez.toFixed(1)} m/s</span>
      <span>θ = {anguloSalidaActual !== null ? `${anguloSalidaActual.toFixed(1)}°` : "—"}</span>
      <span>y_máx = {alturaMaxima.toFixed(2)} m</span>
      <span>
        x_llegada = {distanciaLlegadaEstimada !== null ? `${distanciaLlegadaEstimada.toFixed(2)} m` : "—"}
      </span>
    </div>

    <div class="controls">
      <Control etiqueta={`Gravedad g: ${g.toFixed(1)} m/s²`} bind:value={g} min={0} max={20} step={0.1} />

      <Control
        etiqueta={`Velocidad simulación: ${multiplicadorTiempo.toFixed(2)}x`}
        bind:value={multiplicadorTiempo}
        min={0.25}
        max={4}
        step={0.25}
        default={12}
      />

      <Control
        etiqueta="Velocidad inicial (m/s)"
        opcional
        bind:value={velocidadInicialSlider}
        disabled={distanciaLlegada !== null}
        min={0.5}
        max={VELOCIDAD_LANZAMIENTO_MAX}
        step={0.5}
        default={12}
      />

      <Control
        etiqueta="Ángulo de salida (°)"
        opcional
        bind:value={anguloGrados}
        min={-85}
        max={85}
        step={1}
        default={45}
      />

      <Control
        etiqueta="Distancia llegada (m)"
        opcional
        bind:value={distanciaLlegada}
        min={0.5}
        max={Math.max(100, distanciaLlegada ?? 0)}
        step={0.5}
        default={24}
      />

      <Control etiqueta="Altura y0 (m)" opcional bind:value={alturaSlider} min={0} max={50} step={0.1} default={0.1} />

      <Control
        etiqueta="Tiempo t (s)"
        opcional
        bind:value={tiempoSlider}
        min={TIEMPO_MIN}
        max={TIEMPO_MAX}
        step={0.05}
        default={1.5}
      />
    </div>

    <div class="buttons">
      <button type="button" onclick={dispararPorCombinacion} disabled={!puedeDisparar}> Disparar (Espacio) </button>
      <button type="button" onclick={reiniciarSimulacion}>Reiniciar</button>
      <button type="button" onclick={alternarPausa} disabled={estado !== "flying" && estado !== "paused"}>
        {estado === "paused" ? "Reanudar" : "Pausar"}
      </button>
      {#if motivoResolucion}
        <span class="aviso">{motivoResolucion}</span>
      {/if}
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
    gap: 14px;
  }

  .controls {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  @media (min-width: 720px) {
    .controls {
      flex-direction: row;
      flex-wrap: wrap;
    }
  }

  .buttons {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .aviso {
    font-size: 0.9em;
    color: #c92a2a;
  }
</style>
