import { ANCHO_MUNDO, ALTURA_SUELO, Simulacion } from "./simulacion";
import { Vec2D } from "./posiciones";
import type { Entidad } from "./types";

export const COLORES_LIENZO = {
  cielo: "#a6eef3",
  suelo: "#ddd2b7",
  bordeSuelo: "#7a6548",
  trayectoria: "rgba(109, 109, 109, 0.75)",
  objetivo: "#339c46",
  bordeObjetivo: "#1c662a",
  proyectil: "#ce2b2b",
  bordeProyectil: "#6e1818",
  guia: "#584237",
  puntoGuia: "rgba(59, 59, 59, 0.35)",
  texto: "#000000",
  fondoEtiqueta: "rgba(255,255,255,0.88)",
} as const;

const TRAZO = {
  anchoBorde: 2,
  radioTrayectoria: 2.2,
  anchoGuia: 3,
  radioPuntoGuia: 2,
  fuente: "12px sans-serif",
} as const;

const GUIA = {
  factorEscalaVelocidad: 20,
  factorVelocidad: 0.18,
  pasoMuestreo: 0.02,
  tiempoFallback: 2,
  margenMundo: 3,
  distanciaEntrePuntos: 1,
  offsetTextoX: 10,
  offsetTextoY: 10,
} as const;

const ETIQUETA = {
  relleno: 4,
  alto: 20,
  margen: 8,
  offsetVertical: 28,
  offsetTextoY: 14,
} as const;

function escala(cssWidth: number) {
  const marginPx = cssWidth * 0.04;
  return { marginPx, pxPerMeter: (cssWidth - marginPx * 2) / ANCHO_MUNDO };
}

function aPantalla(p: Vec2D, cssWidth: number, cssHeight: number) {
  const { marginPx, pxPerMeter } = escala(cssWidth);
  return { x: marginPx + p.x * pxPerMeter, y: cssHeight - (marginPx + p.y * pxPerMeter) };
}

export function renderizarSimulacion(
  ctx: CanvasRenderingContext2D,
  sim: Simulacion,
  cssWidth: number,
  cssHeight: number,
  guia?: { tiro: Vec2D; velocidad: Vec2D },
) {
  ctx.clearRect(0, 0, cssWidth, cssHeight);

  dibujarFondo(ctx, cssWidth, cssHeight);
  dibujarSuelo(ctx, cssWidth, cssHeight);
  dibujarTrayectoria(ctx, sim, cssWidth, cssHeight);
  dibujarEntidad(ctx, sim.objetivo, COLORES_LIENZO.objetivo, COLORES_LIENZO.bordeObjetivo, cssWidth, cssHeight);
  if (guia) dibujarGuiaApuntado(ctx, sim, cssWidth, cssHeight, guia.tiro, guia.velocidad);
  dibujarEntidad(ctx, sim.proyectil, COLORES_LIENZO.proyectil, COLORES_LIENZO.bordeProyectil, cssWidth, cssHeight);
  dibujarEtiquetaVelocidad(ctx, sim, cssWidth, cssHeight);
}

function dibujarFondo(ctx: CanvasRenderingContext2D, cssWidth: number, cssHeight: number) {
  ctx.fillStyle = COLORES_LIENZO.cielo;
  ctx.fillRect(0, 0, cssWidth, cssHeight);
}

function dibujarSuelo(ctx: CanvasRenderingContext2D, cssWidth: number, cssHeight: number) {
  const ground = aPantalla(new Vec2D(0, ALTURA_SUELO), cssWidth, cssHeight).y;
  ctx.fillStyle = COLORES_LIENZO.suelo;
  ctx.fillRect(0, ground, cssWidth, cssHeight - ground);
  ctx.strokeStyle = COLORES_LIENZO.bordeSuelo;
  ctx.lineWidth = TRAZO.anchoBorde;
  ctx.beginPath();
  ctx.moveTo(0, ground);
  ctx.lineTo(cssWidth, ground);
  ctx.stroke();
}

function dibujarTrayectoria(ctx: CanvasRenderingContext2D, sim: Simulacion, cssWidth: number, cssHeight: number) {
  ctx.fillStyle = COLORES_LIENZO.trayectoria;
  for (const p of sim.trayectoria) {
    const c = aPantalla(p, cssWidth, cssHeight);
    ctx.beginPath();
    ctx.arc(c.x, c.y, TRAZO.radioTrayectoria, 0, Math.PI * 2);
    ctx.fill();
  }
}

function dibujarEntidad(
  ctx: CanvasRenderingContext2D,
  entidad: Entidad,
  color: string,
  borde: string,
  cssWidth: number,
  cssHeight: number,
) {
  const c = aPantalla(entidad.posicion, cssWidth, cssHeight);
  const r = entidad.r * escala(cssWidth).pxPerMeter;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = borde;
  ctx.lineWidth = TRAZO.anchoBorde;
  ctx.stroke();
}

function dibujarGuiaApuntado(
  ctx: CanvasRenderingContext2D,
  sim: Simulacion,
  cssWidth: number,
  cssHeight: number,
  tiro: Vec2D,
  velocidad: Vec2D,
) {
  const ancla = sim.proyectil.posicion;
  const anchor = aPantalla(ancla, cssWidth, cssHeight);
  const pull = aPantalla(tiro, cssWidth, cssHeight);
  ctx.strokeStyle = COLORES_LIENZO.guia;
  ctx.lineWidth = TRAZO.anchoGuia;
  ctx.beginPath();
  ctx.moveTo(anchor.x, anchor.y);
  ctx.lineTo(pull.x, pull.y);
  ctx.stroke();

  const trayectoria = sim.calcularTrayectoria(velocidad, ancla);

  ctx.fillStyle = COLORES_LIENZO.puntoGuia;
  let distanciaAcumulada = 0;
  let anterior = ancla.clone();
  for (const p of trayectoria.slice(1)) {
    if (p.y < ALTURA_SUELO || p.x < -GUIA.margenMundo || p.x > ANCHO_MUNDO + GUIA.margenMundo) break;
    distanciaAcumulada += p.distancia(anterior);
    if (distanciaAcumulada >= GUIA.distanciaEntrePuntos) {
      const c = aPantalla(p, cssWidth, cssHeight);
      ctx.beginPath();
      ctx.arc(c.x, c.y, TRAZO.radioPuntoGuia, 0, Math.PI * 2);
      ctx.fill();
      distanciaAcumulada = 0;
    }
    anterior = p;
  }

  ctx.fillStyle = COLORES_LIENZO.texto;
  ctx.font = TRAZO.fuente;
  ctx.fillText(
    `v0: ${velocidad.magnitud().toFixed(1)} m/s`,
    pull.x + GUIA.offsetTextoX,
    pull.y - GUIA.offsetTextoY,
  );
}

function dibujarEtiquetaVelocidad(ctx: CanvasRenderingContext2D, sim: Simulacion, cssWidth: number, cssHeight: number) {
  const c = aPantalla(sim.proyectil.posicion, cssWidth, cssHeight);
  const { x: vx, y: vy } = sim.proyectil.velocidad;

  const text = `v = (${vx.toFixed(1)} m/s, ${vy.toFixed(1)} m/s)`;
  ctx.font = TRAZO.fuente;

  const pad = ETIQUETA.relleno;
  const metrics = ctx.measureText(text);
  const boxW = metrics.width + pad * 2;
  const boxH = ETIQUETA.alto;
  const boxX = Math.min(Math.max(ETIQUETA.margen, c.x - boxW / 2), cssWidth - boxW - ETIQUETA.margen);
  const boxY = Math.max(ETIQUETA.margen, c.y - sim.proyectil.r * escala(cssWidth).pxPerMeter - ETIQUETA.offsetVertical);
  ctx.fillStyle = COLORES_LIENZO.fondoEtiqueta;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.fillStyle = COLORES_LIENZO.texto;
  ctx.fillText(text, boxX + pad, boxY + ETIQUETA.offsetTextoY);
}
