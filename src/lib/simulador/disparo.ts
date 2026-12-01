import { Vec2D } from "./ecuaciones";
import { ANCHO_MUNDO } from "./simulacion";

export const DISTANCIA_MAXIMA_PERMITIDA = ANCHO_MUNDO;
export const ALTURA_MAXIMA_PERMITIDA = 15;
export const TIEMPO_MIN = 0.1;
export const TIEMPO_MAX = 6.0;
export const VELOCIDAD_LANZAMIENTO_MAX = 28;

export type ParametrosDisparo = {
  gravedad: number;
  velocidad: number;
  usarVelocidad: boolean;
  angulo: number;
  usarAngulo: boolean;
  distancia: number;
  usarDistancia: boolean;
  altura: number;
  usarAltura: boolean;
  tiempo: number;
  usarTiempo: boolean;
};

export type ResultadoResolucion =
  | { ok: true; velocidad: Vec2D; v0: number; anguloDeg: number; xLlegada: number; yMax: number; tVuelo: number }
  | { ok: false; motivo: string };

export function calcularYMaxTeorica(y0: number, vy: number, gravedad: number) {
  if (gravedad <= 0 || vy <= 0) return Math.max(0, y0);
  return y0 + (vy * vy) / (2 * gravedad);
}

export function resolverCombinacionParametros(parametros: ParametrosDisparo, ancla: Vec2D): ResultadoResolucion {
  const {
    gravedad: g,
    velocidad: velocidadInicialSlider,
    usarVelocidad: usarVelocidadSlider,
    angulo: anguloGrados,
    usarAngulo: usarAnguloSlider,
    distancia: distanciaLlegada,
    usarDistancia: usarDistanciaSlider,
    altura: alturaSlider,
    usarAltura: usarAlturaSlider,
    tiempo: tiempoSlider,
    usarTiempo: usarTiempoSlider,
  } = parametros;

  const cantidadAplicados = [
    usarVelocidadSlider,
    usarAnguloSlider,
    usarDistanciaSlider,
    usarAlturaSlider,
    usarTiempoSlider,
  ].filter(Boolean).length;

  if (cantidadAplicados < 1) {
    return { ok: false, motivo: "Marcá al menos 1 casilla 'Aplicar'" };
  }
  if (g <= 0) {
    return { ok: false, motivo: "Se requiere gravedad g > 0" };
  }

  const x0 = ancla.x;
  const y0 = usarAlturaSlider ? Math.min(ALTURA_MAXIMA_PERMITIDA, Math.max(0, alturaSlider)) : Math.max(0, ancla.y);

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
  const vy = v0 * Math.sin(rad);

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
