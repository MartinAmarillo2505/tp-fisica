import { describe, expect, it } from "vitest";
import { Vec2D } from "../src/lib/simulador/ecuaciones";
import {
  ALTURA_MAXIMA_PERMITIDA,
  DISTANCIA_MAXIMA_PERMITIDA,
  calcularYMaxTeorica,
  resolverCombinacionParametros,
  type ParametrosDisparo,
} from "../src/lib/simulador/disparo";

function parametros(overrides: Partial<ParametrosDisparo> = {}): ParametrosDisparo {
  return {
    gravedad: 10,
    velocidad: 15,
    usarVelocidad: true,
    angulo: 45,
    usarAngulo: true,
    distancia: 20,
    usarDistancia: false,
    altura: 0,
    usarAltura: false,
    tiempo: 2,
    usarTiempo: false,
    ...overrides,
  };
}

describe("resolverCombinacionParametros", () => {
  it("exige al menos un parámetro aplicado", () => {
    const res = resolverCombinacionParametros(parametros({ usarVelocidad: false, usarAngulo: false }), new Vec2D(0, 0));
    expect(res).toEqual({ ok: false, motivo: "Marcá al menos 1 casilla 'Aplicar'" });
  });

  it("rechaza gravedad no positiva", () => {
    const res = resolverCombinacionParametros(parametros({ gravedad: 0 }), new Vec2D(0, 0));
    expect(res.ok).toBe(false);
  });

  it("resuelve velocidad y ángulo con vuelo parabólico", () => {
    const res = resolverCombinacionParametros(parametros(), new Vec2D(0, 0));
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const vx = 15 * Math.cos(Math.PI / 4);
    const vy = 15 * Math.sin(Math.PI / 4);
    expect(res.velocidad.x).toBeCloseTo(vx, 5);
    expect(res.velocidad.y).toBeCloseTo(vy, 5);
    expect(res.tVuelo).toBeCloseTo((2 * vy) / 10, 5);
    expect(res.xLlegada).toBeCloseTo(vx * res.tVuelo, 5);
    expect(res.yMax).toBeCloseTo(calcularYMaxTeorica(0, vy, 10), 5);
  });

  it("calcula el ángulo para velocidad y distancia de llegada", () => {
    const res = resolverCombinacionParametros(
      parametros({ usarAngulo: false, usarDistancia: true, distancia: 20 }),
      new Vec2D(0, 0),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const yFinal = res.velocidad.y * res.tVuelo - 0.5 * 10 * res.tVuelo ** 2;
    expect(res.xLlegada).toBe(20);
    expect(res.velocidad.x * res.tVuelo).toBeCloseTo(20, 5);
    expect(yFinal).toBeCloseTo(0, 5);
  });

  it("calcula la velocidad para ángulo y distancia de llegada", () => {
    const res = resolverCombinacionParametros(
      parametros({ usarVelocidad: false, usarDistancia: true, distancia: 20 }),
      new Vec2D(0, 0),
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.v0).toBeCloseTo(Math.sqrt(200), 5);
    expect(res.xLlegada).toBe(20);
  });

  it("respeta el tiempo de vuelo aplicado", () => {
    const res = resolverCombinacionParametros(parametros({ angulo: 30, tiempo: 2, usarTiempo: true }), new Vec2D(0, 0));
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.tVuelo).toBe(2);
    expect(res.xLlegada).toBeCloseTo(15 * Math.cos(Math.PI / 6) * 2, 5);
  });

  it("rechaza distancias mayores al ancho del mundo", () => {
    const res = resolverCombinacionParametros(
      parametros({ usarAngulo: false, usarDistancia: true, distancia: DISTANCIA_MAXIMA_PERMITIDA + 1 }),
      new Vec2D(0, 0),
    );
    expect(res).toEqual({ ok: false, motivo: `Distancia no puede superar ${DISTANCIA_MAXIMA_PERMITIDA} m` });
  });

  it("rechaza combinaciones que superan la altura máxima", () => {
    const res = resolverCombinacionParametros(parametros({ velocidad: 25, angulo: 80 }), new Vec2D(0, 0));
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.motivo).toContain(`${ALTURA_MAXIMA_PERMITIDA} m`);
  });

  it("considera la altura inicial cuando se aplica el slider de altura", () => {
    const res = resolverCombinacionParametros(parametros({ usarAltura: true, altura: 5 }), new Vec2D(0, 0));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.yMax).toBeCloseTo(calcularYMaxTeorica(5, res.velocidad.y, 10), 5);
  });
});
