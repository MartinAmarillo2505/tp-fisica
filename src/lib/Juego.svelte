<script lang="ts">
  import { onMount, untrack } from "svelte";
  import CanvasJuego from "./juego/CanvasJuego.svelte";
  import { obtenerDimensionesCss } from "./juego/coordinates";
  import { Vec2D } from "./simulador/ecuaciones";
  import { renderizarSimulacion } from "./juego/render";
  import { ANCHO_MUNDO, DT_MAX_CUADRO, Simulacion, type EstadoSimulacion } from "./simulador/simulacion";
  import type { Muestra } from "./simulador/types";

  const INTERVALO_MUESTRA = 1 / 30;
  const MAX_MUESTRAS = 1200;
  const VELOCIDAD_LANZAMIENTO_MAX = 28;
  const ESCALA_LANZAMIENTO = 0.18;
  const VELOCIDAD_LANZAMIENTO_MIN = 0.5;
  const DISTANCIA_MAXIMA_PERMITIDA = ANCHO_MUNDO; // 30 m
  const ALTURA_MAXIMA_PERMITIDA = 15; // 15 m
  const TIEMPO_MIN = 0.1;
  const TIEMPO_MAX = 6.0;

  type Props = { muestras?: Muestra[] };

  let { muestras = $bindable<Muestra[]>([]) }: Props = $props();

  const simulacion = new Simulacion(9.8);

  let canvas = $state<HTMLCanvasElement | null>(null);

  let g = $state(9.8);
  let multiplicadorTiempo = $state(1);

  // Controles con slider + entrada manual + casilla "Aplicar"
  let velocidadInicialSlider = $state(12);
  let usarVelocidadSlider = $state(false);

  let anguloGrados = $state(45);
  let usarAnguloSlider = $state(false);

  let distanciaLlegada = $state(24);
  let usarDistanciaSlider = $state(false);

  let alturaSlider = $state(1.2);
  let usarAlturaSlider = $state(false);

  let tiempoSlider = $state(1.5);
  let usarTiempoSlider = $state(false);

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

  function actualizarAlturaManual(raw: number) {
    alturaSlider = Number(clamp(raw, 0, ALTURA_MAXIMA_PERMITIDA).toFixed(2));
    if (usarAlturaSlider && simulacion.estado === "aiming") {
      simulacion.proyectil.posicion = new Vec2D(simulacion.proyectil.posicion.x, alturaSlider);
      posicionInicial = simulacion.proyectil.posicion.clone();
      dibujar();
    }
  }

  function actualizarTiempoManual(raw: number) {
    tiempoSlider = Number(clamp(raw, TIEMPO_MIN, TIEMPO_MAX).toFixed(2));
  }

  function actualizarVelocidadManual(raw: number) {
    velocidadInicialSlider = Number(clamp(raw, 0.5, VELOCIDAD_LANZAMIENTO_MAX).toFixed(1));
  }

  function actualizarAnguloManual(raw: number) {
    anguloGrados = Number(clamp(raw, -85, 85).toFixed(1));
  }

  function actualizarDistanciaManual(raw: number) {
    distanciaLlegada = Number(clamp(raw, 0.5, DISTANCIA_MAXIMA_PERMITIDA).toFixed(2));
  }

  const cantidadAplicados = $derived(
    (usarVelocidadSlider ? 1 : 0) +
      (usarAnguloSlider ? 1 : 0) +
      (usarDistanciaSlider ? 1 : 0) +
      (usarAlturaSlider ? 1 : 0) +
      (usarTiempoSlider ? 1 : 0),
  );

  const combinacionValidaParaDisparo = $derived(cantidadAplicados >= 1);

  type ResultadoResolucion =
    | { ok: true; velocidad: Vec2D; v0: number; anguloDeg: number; xLlegada: number; yMax: number; tVuelo: number }
    | { ok: false; motivo: string };

  function calcularYMaxTeorica(y0: number, vy: number, gravedad: number) {
    if (gravedad <= 0 || vy <= 0) return Math.max(0, y0);
    return y0 + (vy * vy) / (2 * gravedad);
  }

  function resolverCombinacionParametros(ancla: Vec2D): ResultadoResolucion {
    if (cantidadAplicados < 1) {
      return { ok: false, motivo: "Marcá al menos 1 casilla 'Aplicar'" };
    }
    if (g <= 0) {
      return { ok: false, motivo: "Se requiere gravedad g > 0" };
    }

    const x0 = ancla.x;
    const y0 = usarAlturaSlider ? clamp(alturaSlider, 0, ALTURA_MAXIMA_PERMITIDA) : Math.max(0, ancla.y);

    // Caso A: Velocidad inicial + Distancia de llegada (sin ángulo fijo) -> calcula ángulo
    if (usarVelocidadSlider && usarDistanciaSlider && !usarAnguloSlider) {
      if (distanciaLlegada > DISTANCIA_MAXIMA_PERMITIDA) {
        return { ok: false, motivo: `Distancia no puede superar ${DISTANCIA_MAXIMA_PERMITIDA} m` };
      }
      const v0 = Math.max(0.1, velocidadInicialSlider);
      const dx = distanciaLlegada - x0;
      if (dx <= 0.1) {
        return { ok: false, motivo: "Distancia debe ser mayor a x₀" };
      }

      const k = (g * dx * dx) / (2 * v0 * v0);
      const disc = dx * dx - 4 * k * (k - y0);
      if (disc < 0) {
        return { ok: false, motivo: "Velocidad insuficiente para esa distancia" };
      }

      const sqrtDisc = Math.sqrt(disc);
      const u1 = (dx + sqrtDisc) / (2 * k);
      const u2 = (dx - sqrtDisc) / (2 * k);
      const candidatos = [u1, u2].filter((u) => Number.isFinite(u));
      if (candidatos.length === 0) {
        return { ok: false, motivo: "Ángulo no calculable" };
      }

      const uActual = Math.tan((anguloGrados * Math.PI) / 180);
      const candidatosOrdenados = [...candidatos].sort((a, b) => Math.abs(a - uActual) - Math.abs(b - uActual));

      for (const uElegido of candidatosOrdenados) {
        const radElegido = Math.atan(uElegido);
        const anguloDeg = (radElegido * 180) / Math.PI;
        const vx = v0 * Math.cos(radElegido);
        const vy = v0 * Math.sin(radElegido);
        const yMax = calcularYMaxTeorica(y0, vy, g);
        if (yMax <= ALTURA_MAXIMA_PERMITIDA) {
          const tVuelo = usarTiempoSlider ? tiempoSlider : vx !== 0 ? dx / vx : 0;
          return { ok: true, velocidad: new Vec2D(vx, vy), v0, anguloDeg, xLlegada: distanciaLlegada, yMax, tVuelo };
        }
      }

      return { ok: false, motivo: `Altura máxima supera ${ALTURA_MAXIMA_PERMITIDA} m` };
    }

    // Caso B: Ángulo + Distancia de llegada (sin velocidad fija) -> calcula v0
    if (usarAnguloSlider && usarDistanciaSlider && !usarVelocidadSlider) {
      if (distanciaLlegada > DISTANCIA_MAXIMA_PERMITIDA) {
        return { ok: false, motivo: `Distancia no puede superar ${DISTANCIA_MAXIMA_PERMITIDA} m` };
      }
      const dx = distanciaLlegada - x0;
      if (dx <= 0.1) {
        return { ok: false, motivo: "Distancia debe ser mayor a x₀" };
      }
      const rad = (anguloGrados * Math.PI) / 180;
      const cosT = Math.cos(rad);
      const tanT = Math.tan(rad);
      if (Math.abs(cosT) < 1e-4) {
        return { ok: false, motivo: "Ángulo inválido para alcance horizontal" };
      }
      const denom = 2 * cosT * cosT * (dx * tanT + y0);
      if (denom <= 1e-6) {
        return { ok: false, motivo: "No alcanza el suelo con ese ángulo y distancia" };
      }
      const v0 = Math.sqrt((g * dx * dx) / denom);
      if (!Number.isFinite(v0) || v0 <= 0) {
        return { ok: false, motivo: "Sin solución física real" };
      }
      const vx = v0 * cosT;
      const vy = v0 * Math.sin(rad);
      const yMax = calcularYMaxTeorica(y0, vy, g);
      if (yMax > ALTURA_MAXIMA_PERMITIDA) {
        return { ok: false, motivo: `Altura máxima (${yMax.toFixed(1)} m) supera ${ALTURA_MAXIMA_PERMITIDA} m` };
      }
      const tVuelo = usarTiempoSlider ? tiempoSlider : dx / vx;
      return {
        ok: true,
        velocidad: new Vec2D(vx, vy),
        v0,
        anguloDeg: anguloGrados,
        xLlegada: distanciaLlegada,
        yMax,
        tVuelo,
      };
    }

    // Caso C: 1 o más parámetros activos (incluye Ángulo + Velocidad, solo Velocidad, solo Ángulo, solo Altura, solo Tiempo, solo Distancia)
    const v0 = Math.max(0.1, velocidadInicialSlider);
    const rad = (anguloGrados * Math.PI) / 180;
    let vx = v0 * Math.cos(rad);
    let vy = v0 * Math.sin(rad);

    if (usarDistanciaSlider) {
      if (distanciaLlegada > DISTANCIA_MAXIMA_PERMITIDA) {
        return { ok: false, motivo: `Distancia no puede superar ${DISTANCIA_MAXIMA_PERMITIDA} m` };
      }
      const dx = distanciaLlegada - x0;
      if (dx <= 0.1) {
        return { ok: false, motivo: "Distancia debe ser mayor a x₀" };
      }
      const disc = vy * vy + 2 * g * y0;
      if (disc < 0) {
        return { ok: false, motivo: "Sin solución real" };
      }
      const tRef = usarTiempoSlider ? Math.max(0.1, tiempoSlider) : Math.max(0.15, (vy + Math.sqrt(disc)) / g);
      vx = dx / tRef;
    }

    const velocidadMag = Math.hypot(vx, vy);
    const anguloDeg = (Math.atan2(vy, vx) * 180) / Math.PI;
    const yMax = calcularYMaxTeorica(y0, vy, g);
    if (yMax > ALTURA_MAXIMA_PERMITIDA) {
      return { ok: false, motivo: `Altura máxima (${yMax.toFixed(1)} m) supera ${ALTURA_MAXIMA_PERMITIDA} m` };
    }

    const discSuelo = vy * vy + 2 * g * y0;
    if (discSuelo < 0) {
      return { ok: false, motivo: "Sin solución real" };
    }
    const tVuelo = usarTiempoSlider ? tiempoSlider : (vy + Math.sqrt(discSuelo)) / g;
    if (tVuelo <= 0) {
      return { ok: false, motivo: "Tiempo de vuelo no positivo" };
    }

    const xLlegada = usarDistanciaSlider ? distanciaLlegada : x0 + vx * tVuelo;
    if (xLlegada > DISTANCIA_MAXIMA_PERMITIDA) {
      return {
        ok: false,
        motivo: `Distancia (${xLlegada.toFixed(1)} m) supera ${DISTANCIA_MAXIMA_PERMITIDA} m`,
      };
    }

    return { ok: true, velocidad: new Vec2D(vx, vy), v0: velocidadMag, anguloDeg, xLlegada, yMax, tVuelo };
  }

  const resolucionActual = $derived.by(() => {
    if (!combinacionValidaParaDisparo) return null;
    return resolverCombinacionParametros(simulacion.proyectil.posicion);
  });

  const puedeDisparar = $derived.by(() => {
    if (!combinacionValidaParaDisparo) return false;
    if (estado !== "aiming") return false;
    return Boolean(resolucionActual && resolucionActual.ok);
  });

  function dispararPorCombinacion() {
    if (!combinacionValidaParaDisparo) return;

    if (usarAlturaSlider) {
      const yClamp = clamp(alturaSlider, 0, ALTURA_MAXIMA_PERMITIDA);
      simulacion.proyectil.posicion = new Vec2D(simulacion.proyectil.posicion.x, yClamp);
    }

    const ancla = simulacion.proyectil.posicion;
    const res = resolverCombinacionParametros(ancla);
    if (!res.ok) return;

    if (usarAnguloSlider && usarDistanciaSlider && !usarVelocidadSlider) {
      velocidadInicialSlider = Number(Math.min(VELOCIDAD_LANZAMIENTO_MAX, res.v0).toFixed(1));
      distanciaCalculada = res.xLlegada;
      if (!usarTiempoSlider && res.tVuelo > 0) {
        tiempoSlider = Number(clamp(res.tVuelo, TIEMPO_MIN, TIEMPO_MAX).toFixed(2));
      }
    } else if (usarAnguloSlider && usarVelocidadSlider) {
      distanciaLlegada = Number(Math.min(DISTANCIA_MAXIMA_PERMITIDA, res.xLlegada).toFixed(2));
      distanciaCalculada = res.xLlegada;
      if (!usarTiempoSlider && res.tVuelo > 0) {
        tiempoSlider = Number(clamp(res.tVuelo, TIEMPO_MIN, TIEMPO_MAX).toFixed(2));
      }
    } else if (usarVelocidadSlider && usarDistanciaSlider && !usarAnguloSlider) {
      anguloGrados = Number(res.anguloDeg.toFixed(1));
      distanciaCalculada = res.xLlegada;
      if (!usarTiempoSlider && res.tVuelo > 0) {
        tiempoSlider = Number(clamp(res.tVuelo, TIEMPO_MIN, TIEMPO_MAX).toFixed(2));
      }
    } else {
      distanciaCalculada = res.xLlegada;
      if (!usarTiempoSlider && res.tVuelo > 0) {
        tiempoSlider = Number(clamp(res.tVuelo, TIEMPO_MIN, TIEMPO_MAX).toFixed(2));
      }
    }

    apuntando = false;
    pointerId = null;
    tiroApuntado = null;

    velocidadInicial = res.velocidad.clone();
    posicionInicial = ancla.clone();
    simulacion.lanzar(res.velocidad);
    muestras = [];
    tomarMuestra(true);
    sincronizar();
    dibujar();
  }

  function calcularVelocidadConRestricciones(ancla: Vec2D, baseVelocidad: Vec2D) {
    let vel = baseVelocidad.clone();

    if (usarVelocidadSlider) {
      const magDeseada = Math.max(0, Math.min(VELOCIDAD_LANZAMIENTO_MAX, velocidadInicialSlider));
      const magActual = vel.magnitud();
      if (magActual > 0) {
        vel = vel.multiplicar(magDeseada / magActual);
      } else {
        const rad = ((usarAnguloSlider ? anguloGrados : 45) * Math.PI) / 180;
        vel = new Vec2D(Math.cos(rad) * magDeseada, Math.sin(rad) * magDeseada);
      }
    }

    if (usarAnguloSlider) {
      const mag = vel.magnitud();
      const rad = (anguloGrados * Math.PI) / 180;
      vel = new Vec2D(Math.cos(rad) * mag, Math.sin(rad) * mag);
    }

    if (usarDistanciaSlider) {
      const xLim = Math.min(DISTANCIA_MAXIMA_PERMITIDA, distanciaLlegada);
      const dx = Math.max(0.5, xLim - ancla.x);
      const y0 = ancla.y;
      const vy = vel.y;

      if (g > 0) {
        const discriminante = vy * vy + 2 * g * y0;
        const tVuelo = usarTiempoSlider
          ? Math.max(0.1, tiempoSlider)
          : Math.max(0.15, (vy + Math.sqrt(Math.max(0, discriminante))) / g);
        const vxNecesaria = dx / tVuelo;
        vel = new Vec2D(vxNecesaria, vy);
      } else {
        const tRef = usarTiempoSlider ? Math.max(0.1, tiempoSlider) : Math.max(1, Math.abs(vy));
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
      return (Math.atan2(velocidadGuia.velocidad.y, velocidadGuia.velocidad.x) * 180) / Math.PI;
    }
    if (velocidadInicial && (velocidadInicial.x !== 0 || velocidadInicial.y !== 0)) {
      return (Math.atan2(velocidadInicial.y, velocidadInicial.x) * 180) / Math.PI;
    }
    return usarAnguloSlider ? anguloGrados : null;
  });

  const alturaMaxima = $derived.by(() => {
    const yActualMax = muestras.reduce((max, m) => Math.max(max, m.posicion.y), simulacion.proyectil.posicion.y);

    if (resolucionActual && resolucionActual.ok && estado === "aiming") {
      return resolucionActual.yMax;
    }

    if (velocidadGuia) {
      const v0y = velocidadGuia.velocidad.y;
      const y0 = simulacion.proyectil.posicion.y;
      if (g > 0 && v0y > 0) {
        return y0 + (v0y * v0y) / (2 * g);
      }
      return y0;
    }

    if (velocidadInicial && posicionInicial && g > 0 && velocidadInicial.y > 0) {
      const yMaxTeorica = posicionInicial.y + (velocidadInicial.y * velocidadInicial.y) / (2 * g);
      return Math.max(yMaxTeorica, yActualMax);
    }

    return yActualMax;
  });

  const distanciaLlegadaEstimada = $derived.by(() => {
    if (resolucionActual && resolucionActual.ok && estado === "aiming") {
      return resolucionActual.xLlegada;
    }
    if (distanciaCalculada !== null && estado !== "aiming") {
      return distanciaCalculada;
    }
    if (usarDistanciaSlider) return distanciaLlegada;

    const r0 = posicionInicial ?? simulacion.proyectil.posicion;
    const v0 = velocidadGuia?.velocidad ?? velocidadInicial;
    if (!v0 || g <= 0) return null;

    const discriminante = v0.y * v0.y + 2 * g * r0.y;
    if (discriminante < 0) return null;
    const tVuelo = (v0.y + Math.sqrt(discriminante)) / g;
    if (tVuelo <= 0) return null;
    return r0.x + v0.x * tVuelo;
  });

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
    const delta = anchor.restar(pull).multiplicar(ESCALA_LANZAMIENTO * 20);
    const speed = delta.magnitud();
    if (speed <= VELOCIDAD_LANZAMIENTO_MAX) return { velocidad: delta, speed };
    const velocidad = delta.multiplicar(VELOCIDAD_LANZAMIENTO_MAX / speed);
    return { velocidad, speed: velocidad.magnitud() };
  }

  function reiniciarSimulacion() {
    simulacion.reiniciar();
    if (usarAlturaSlider) {
      simulacion.proyectil.posicion = new Vec2D(
        simulacion.proyectil.posicion.x,
        clamp(alturaSlider, 0, ALTURA_MAXIMA_PERMITIDA),
      );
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
    if (usarAlturaSlider && simulacion.estado === "aiming") {
      const yLim = clamp(alturaSlider, 0, ALTURA_MAXIMA_PERMITIDA);
      simulacion.proyectil.posicion = new Vec2D(simulacion.proyectil.posicion.x, yLim);
      posicionInicial = simulacion.proyectil.posicion.clone();
      untrack(() => dibujar());
    }
  });

  $effect(() => {
    if (usarTiempoSlider && (simulacion.estado === "flying" || simulacion.estado === "paused")) {
      if (simulacion.tiempo >= tiempoSlider) {
        simulacion.tiempo = tiempoSlider;
        simulacion.pausar();
        untrack(() => {
          tomarMuestra(true);
          sincronizar();
          dibujar();
        });
      }
    }
  });

  $effect(() => {
    if (
      (usarVelocidadSlider || usarAnguloSlider || usarDistanciaSlider || usarTiempoSlider) &&
      apuntando &&
      tiroApuntado
    ) {
      velocidadInicialSlider;
      anguloGrados;
      distanciaLlegada;
      tiempoSlider;
      untrack(() => dibujar());
    }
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

    if (simulacion.estado === "flying") {
      if (usarTiempoSlider) {
        if (simulacion.tiempo >= tiempoSlider) {
          simulacion.tiempo = tiempoSlider;
          simulacion.pausar();
          tomarMuestra(true);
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
            tomarMuestra(true);
          } else {
            simulacion.tick(dt);
            tomarMuestra();
          }
        }
      } else {
        simulacion.tick(dt);
        if (simulacion.estado === "flying" || simulacion.estado === "hit" || simulacion.estado === "miss") {
          tomarMuestra();
        }
      }
    } else if (simulacion.estado === "hit" || simulacion.estado === "miss") {
      tomarMuestra(true);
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
    alturaSlider = Number(clamp(simulacion.proyectil.posicion.y, 0, ALTURA_MAXIMA_PERMITIDA).toFixed(2));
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
      <span>t = {tiempo.toFixed(2)} s{usarTiempoSlider ? ` / ${tiempoSlider.toFixed(2)} s` : ""}</span>
      <span>|v| = {rapidez.toFixed(1)} m/s</span>
      <span>θ = {anguloSalidaActual !== null ? `${anguloSalidaActual.toFixed(1)}°` : "—"}</span>
      <span>y_máx = {alturaMaxima.toFixed(2)} m (máx {ALTURA_MAXIMA_PERMITIDA} m)</span>
      <span>
        x_llegada = {distanciaLlegadaEstimada !== null ? `${distanciaLlegadaEstimada.toFixed(2)} m` : "—"}
      </span>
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

      <div class="control">
        <div class="option-header">
          <span>Velocidad inicial (m/s)</span>
          <label class="checkbox-inline">
            <input type="checkbox" bind:checked={usarVelocidadSlider} />
            <span>Aplicar</span>
          </label>
        </div>
        <div class="input-pair">
          <input
            type="range"
            min="0.5"
            max={VELOCIDAD_LANZAMIENTO_MAX}
            step="0.5"
            bind:value={velocidadInicialSlider}
            disabled={!usarVelocidadSlider}
          />
          <input
            type="number"
            class="num-input"
            min="0.5"
            max={VELOCIDAD_LANZAMIENTO_MAX}
            step="0.1"
            value={velocidadInicialSlider}
            disabled={!usarVelocidadSlider}
            onchange={(e) => actualizarVelocidadManual((e.currentTarget as HTMLInputElement).valueAsNumber)}
          />
        </div>
      </div>

      <div class="control">
        <div class="option-header">
          <span>Ángulo de salida (°)</span>
          <label class="checkbox-inline">
            <input type="checkbox" bind:checked={usarAnguloSlider} />
            <span>Aplicar</span>
          </label>
        </div>
        <div class="input-pair">
          <input type="range" min="-85" max="85" step="1" bind:value={anguloGrados} disabled={!usarAnguloSlider} />
          <input
            type="number"
            class="num-input"
            min="-85"
            max="85"
            step="0.5"
            value={anguloGrados}
            disabled={!usarAnguloSlider}
            onchange={(e) => actualizarAnguloManual((e.currentTarget as HTMLInputElement).valueAsNumber)}
          />
        </div>
      </div>

      <div class="control">
        <div class="option-header">
          <span>Distancia llegada (m)</span>
          <label class="checkbox-inline">
            <input type="checkbox" bind:checked={usarDistanciaSlider} />
            <span>Aplicar</span>
          </label>
        </div>
        <div class="input-pair">
          <input
            type="range"
            min="0.5"
            max={DISTANCIA_MAXIMA_PERMITIDA}
            step="0.5"
            bind:value={distanciaLlegada}
            disabled={!usarDistanciaSlider}
          />
          <input
            type="number"
            class="num-input"
            min="0.5"
            max={DISTANCIA_MAXIMA_PERMITIDA}
            step="0.1"
            value={distanciaLlegada}
            disabled={!usarDistanciaSlider}
            onchange={(e) => actualizarDistanciaManual((e.currentTarget as HTMLInputElement).valueAsNumber)}
          />
        </div>
      </div>

      <div class="control">
        <div class="option-header">
          <span>Altura y₀ (m)</span>
          <label class="checkbox-inline">
            <input type="checkbox" bind:checked={usarAlturaSlider} />
            <span>Aplicar</span>
          </label>
        </div>
        <div class="input-pair">
          <input
            type="range"
            min="0"
            max={ALTURA_MAXIMA_PERMITIDA}
            step="0.1"
            bind:value={alturaSlider}
            disabled={!usarAlturaSlider}
          />
          <input
            type="number"
            class="num-input"
            min="0"
            max={ALTURA_MAXIMA_PERMITIDA}
            step="0.1"
            value={alturaSlider}
            disabled={!usarAlturaSlider}
            onchange={(e) => actualizarAlturaManual((e.currentTarget as HTMLInputElement).valueAsNumber)}
          />
        </div>
      </div>

      <div class="control">
        <div class="option-header">
          <span>Tiempo t (s)</span>
          <label class="checkbox-inline">
            <input type="checkbox" bind:checked={usarTiempoSlider} />
            <span>Aplicar</span>
          </label>
        </div>
        <div class="input-pair">
          <input
            type="range"
            min={TIEMPO_MIN}
            max={TIEMPO_MAX}
            step="0.05"
            bind:value={tiempoSlider}
            disabled={!usarTiempoSlider}
          />
          <input
            type="number"
            class="num-input"
            min={TIEMPO_MIN}
            max={TIEMPO_MAX}
            step="0.05"
            value={tiempoSlider}
            disabled={!usarTiempoSlider}
            onchange={(e) => actualizarTiempoManual((e.currentTarget as HTMLInputElement).valueAsNumber)}
          />
        </div>
      </div>
    </div>

    <div class="buttons">
      <button type="button" onclick={dispararPorCombinacion} disabled={!puedeDisparar}> Disparar (Espacio) </button>
      <button type="button" onclick={reiniciarSimulacion}>Reiniciar</button>
      <button type="button" onclick={alternarPausa} disabled={estado !== "flying" && estado !== "paused"}>
        {estado === "paused" ? "Reanudar" : "Pausar"}
      </button>
      {#if combinacionValidaParaDisparo && resolucionActual && !resolucionActual.ok}
        <span class="aviso">{resolucionActual.motivo}</span>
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
    width: 74px;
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
    .controls {
      flex-direction: row;
      flex-wrap: wrap;
    }

    .control {
      flex: 1 1 220px;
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
