import { Vec2D } from "./ecuaciones";

export const TIEMPO_MIN = 0.1;
export const TIEMPO_MAX = 6.0;
export const VELOCIDAD_LANZAMIENTO_MAX = 28;

export type ParametrosDisparo = {
  gravedad: number;
  velocidad: number | null;
  angulo: number | null;
  distancia: number | null;
  altura: number | null;
  tiempo: number | null;
};

export type ResultadoResolucion = {
  velocidad: Vec2D;
  v0: number;
  anguloDeg: number;
  xLlegada: number;
  yMax: number;
  tVuelo: number;
};

export function calcularYMaxTeorica(y0: number, vy: number, gravedad: number) {
  if (gravedad <= 0 || vy <= 0) return Math.max(0, y0);
  return y0 + (vy * vy) / (2 * gravedad);
}

export function resolverCuadratica(a: number, b: number, c: number): number[] {
  const discriminante = b * b - 4 * a * c;
  if (discriminante < 0) {
    throw new Error("Sin soluciones reales");
  }

  const raiz = Math.sqrt(discriminante);
  return [(-b + raiz) / (2 * a), (-b - raiz) / (2 * a)];
}

export function resolverCombinacionParametros(parametros: ParametrosDisparo, ancla: Vec2D): ResultadoResolucion {
  const { gravedad: g, velocidad, angulo, distancia, altura, tiempo } = parametros;

  const cantidadAplicados = [velocidad, angulo, distancia, altura, tiempo].filter((valor) => valor !== null).length;

  if (cantidadAplicados < 1) {
    throw new Error("Marcá al menos 1 casilla 'Aplicar'");
  }
  if (g <= 0) {
    throw new Error("Se requiere gravedad g > 0");
  }

  const x0 = ancla.x;
  const y0 = altura !== null ? Math.max(0, altura) : Math.max(0, ancla.y);

  if (velocidad !== null && distancia !== null && angulo === null) {
    return resolverVelocidadYDistancia(parametros, x0, y0);
  }
  if (angulo !== null && distancia !== null && velocidad === null) {
    return resolverAnguloYDistancia(parametros, x0, y0);
  }
  return resolverParametrosLibres(parametros, x0, y0);
}

// Caso A: Velocidad inicial + Distancia de llegada (sin ángulo fijo) -> calcula ángulo
function resolverVelocidadYDistancia(parametros: ParametrosDisparo, x0: number, y0: number): ResultadoResolucion {
  const { gravedad: g, velocidad: velocidadInicial, distancia: distanciaLlegada, tiempo } = parametros;

  if (velocidadInicial === null || distanciaLlegada === null) {
    throw new Error("Faltan velocidad inicial y distancia");
  }

  const v0 = Math.max(0.1, velocidadInicial);
  const dx = distanciaLlegada - x0;
  if (dx <= 0.1) {
    throw new Error("Distancia debe ser mayor a x₀");
  }

  const k = (g * dx * dx) / (2 * v0 * v0);
  const candidatos = resolverCuadratica(k, -dx, k - y0).sort((a, b) => a - b);

  const uElegido = candidatos[0];
  if (uElegido === undefined) throw new Error("Ángulo no calculable");

  const radElegido = Math.atan(uElegido);
  const anguloDeg = (radElegido * 180) / Math.PI;
  const velocidad = Vec2D.desdePolar(v0, radElegido);
  const yMax = calcularYMaxTeorica(y0, velocidad.y, g);
  const tVuelo = tiempo !== null ? tiempo : velocidad.x !== 0 ? dx / velocidad.x : 0;
  return { velocidad, v0, anguloDeg, xLlegada: distanciaLlegada, yMax, tVuelo };
}

// Caso B: Ángulo + Distancia de llegada (sin velocidad fija) -> calcula v0
function resolverAnguloYDistancia(parametros: ParametrosDisparo, x0: number, y0: number): ResultadoResolucion {
  const { gravedad: g, angulo: anguloGrados, distancia: distanciaLlegada, tiempo } = parametros;

  if (anguloGrados === null || distanciaLlegada === null) {
    throw new Error("Faltan ángulo y distancia");
  }

  const dx = distanciaLlegada - x0;
  if (dx <= 0.1) {
    throw new Error("Distancia debe ser mayor a x₀");
  }
  const rad = (anguloGrados * Math.PI) / 180;
  const cosT = Math.cos(rad);
  const tanT = Math.tan(rad);
  if (Math.abs(cosT) < 1e-4) {
    throw new Error("Ángulo inválido para alcance horizontal");
  }
  const denom = 2 * cosT * cosT * (dx * tanT + y0);
  if (denom <= 1e-6) {
    throw new Error("No alcanza el suelo con ese ángulo y distancia");
  }
  const v0 = Math.sqrt((g * dx * dx) / denom);
  if (!Number.isFinite(v0) || v0 <= 0) {
    throw new Error("Sin solución física real");
  }
  const velocidad = Vec2D.desdePolar(v0, rad);
  const yMax = calcularYMaxTeorica(y0, velocidad.y, g);
  const tVuelo = tiempo !== null ? tiempo : dx / velocidad.x;
  return {
    velocidad,
    v0,
    anguloDeg: anguloGrados,
    xLlegada: distanciaLlegada,
    yMax,
    tVuelo,
  };
}

// Caso C: 1 o más parámetros activos (incluye Ángulo + Velocidad, solo Velocidad, solo Ángulo, solo Altura, solo Tiempo, solo Distancia)
function resolverParametrosLibres(parametros: ParametrosDisparo, x0: number, y0: number): ResultadoResolucion {
  const {
    gravedad: g,
    velocidad: velocidadInicial,
    angulo: anguloGrados,
    distancia: distanciaLlegada,
    tiempo,
  } = parametros;

  if (velocidadInicial === null && anguloGrados === null) {
    throw new Error("Apuntá el proyectil para definir velocidad y ángulo");
  }
  if (velocidadInicial === null) {
    throw new Error("Apuntá el proyectil para definir la velocidad inicial");
  }
  if (anguloGrados === null) {
    throw new Error("Apuntá el proyectil para definir el ángulo");
  }

  const v0 = Math.max(0.1, velocidadInicial);
  const rad = (anguloGrados * Math.PI) / 180;
  let velocidad = Vec2D.desdePolar(v0, rad);

  const dx = distanciaLlegada !== null ? distanciaLlegada - x0 : null;
  if (dx !== null && dx <= 0.1) {
    throw new Error("Distancia debe ser mayor a x₀");
  }

  const raicesVuelo = resolverCuadratica(g / 2, -velocidad.y, -y0);
  const tiempoVueloVacio = Math.max(...raicesVuelo);

  if (dx !== null) {
    const tRef = tiempo !== null ? Math.max(0.1, tiempo) : Math.max(0.15, tiempoVueloVacio);
    velocidad = new Vec2D(dx / tRef, velocidad.y);
  }

  const anguloDeg = velocidad.anguloGrados();
  const yMax = calcularYMaxTeorica(y0, velocidad.y, g);

  const tVuelo = tiempo !== null ? tiempo : tiempoVueloVacio;
  if (tVuelo <= 0) {
    throw new Error("Tiempo de vuelo no positivo");
  }

  const xLlegada = distanciaLlegada !== null ? distanciaLlegada : x0 + velocidad.x * tVuelo;

  return { velocidad, v0: velocidad.magnitud(), anguloDeg, xLlegada, yMax, tVuelo };
}
