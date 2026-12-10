import { describe, expect, it } from "vitest";
import { Vec2D } from "../src/lib/simulador/ecuaciones";
import {
  calcularYMaxTeorica,
  resolverCombinacionParametros,
  resolverCuadratica,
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

describe("resolverCuadratica", () => {
  it("devuelve las dos raíces reales", () => {
    expect(resolverCuadratica(1, -3, 2).sort((a, b) => a - b)).toEqual([1, 2]);
  });

  it("lanza error cuando no hay soluciones reales", () => {
    expect(() => resolverCuadratica(1, 0, 1)).toThrow("Sin soluciones reales");
  });
});

describe("resolverCombinacionParametros", () => {
  describe("validaciones generales", () => {
    it("exige al menos un parámetro aplicado", () => {
      expect(() =>
        resolverCombinacionParametros(parametros({ usarVelocidad: false, usarAngulo: false }), new Vec2D(0, 0)),
      ).toThrow("Marcá al menos 1 casilla 'Aplicar'");
    });

    it("rechaza gravedad no positiva", () => {
      expect(() => resolverCombinacionParametros(parametros({ gravedad: 0 }), new Vec2D(0, 0))).toThrow(
        "Se requiere gravedad g > 0",
      );
    });
  });

  describe("caso velocidad inicial + distancia", () => {
    it("calcula el ángulo para llegar a la distancia", () => {
      const res = resolverCombinacionParametros(
        parametros({ usarAngulo: false, usarDistancia: true, distancia: 20 }),
        new Vec2D(0, 0),
      );

      const yFinal = res.velocidad.y * res.tVuelo - 0.5 * 10 * res.tVuelo ** 2;
      expect(res.xLlegada).toBe(20);
      expect(res.velocidad.x * res.tVuelo).toBeCloseTo(20, 5);
      expect(yFinal).toBeCloseTo(0, 5);
    });

    it("elige el ángulo más cercano al ángulo actual", () => {
      const res = resolverCombinacionParametros(
        parametros({ usarAngulo: false, usarDistancia: true, distancia: 20, angulo: 45 }),
        new Vec2D(0, 0),
      );

      expect(res.anguloDeg).toBeLessThan(45);
      expect(res.velocidad.magnitud()).toBeCloseTo(15, 5);
    });

    it("acepta distancias mayores al ancho original del mundo", () => {
      const res = resolverCombinacionParametros(
        parametros({ velocidad: 20, usarAngulo: false, usarDistancia: true, distancia: 31 }),
        new Vec2D(0, 0),
      );
      expect(res.xLlegada).toBe(31);
    });

    it("lanza error cuando la velocidad no alcanza la distancia", () => {
      expect(() =>
        resolverCombinacionParametros(
          parametros({ velocidad: 5, usarAngulo: false, usarDistancia: true, distancia: 100 }),
          new Vec2D(0, 0),
        ),
      ).toThrow("Sin soluciones reales");
    });

    it("respeta el tiempo de vuelo aplicado", () => {
      const res = resolverCombinacionParametros(
        parametros({ usarAngulo: false, usarDistancia: true, distancia: 20, usarTiempo: true, tiempo: 1.5 }),
        new Vec2D(0, 0),
      );
      expect(res.tVuelo).toBe(1.5);
    });
  });

  describe("caso ángulo + distancia", () => {
    it("calcula la velocidad para llegar a la distancia", () => {
      const res = resolverCombinacionParametros(
        parametros({ usarVelocidad: false, usarDistancia: true, distancia: 20 }),
        new Vec2D(0, 0),
      );

      expect(res.v0).toBeCloseTo(Math.sqrt(200), 5);
      expect(res.xLlegada).toBe(20);
    });

    it("rechaza ángulos sin alcance horizontal", () => {
      expect(() =>
        resolverCombinacionParametros(
          parametros({ usarVelocidad: false, usarDistancia: true, distancia: 20, angulo: 90 }),
          new Vec2D(0, 0),
        ),
      ).toThrow("Ángulo inválido para alcance horizontal");
    });

    it("lanza error cuando el ángulo no permite alcanzar el suelo en esa distancia", () => {
      expect(() =>
        resolverCombinacionParametros(
          parametros({ usarVelocidad: false, usarDistancia: true, distancia: 20, angulo: -80 }),
          new Vec2D(0, 0),
        ),
      ).toThrow("No alcanza el suelo con ese ángulo y distancia");
    });
  });

  describe("caso parámetros libres", () => {
    it("resuelve velocidad y ángulo con vuelo parabólico", () => {
      const res = resolverCombinacionParametros(parametros(), new Vec2D(0, 0));

      const vx = 15 * Math.cos(Math.PI / 4);
      const vy = 15 * Math.sin(Math.PI / 4);
      expect(res.velocidad.x).toBeCloseTo(vx, 5);
      expect(res.velocidad.y).toBeCloseTo(vy, 5);
      expect(res.tVuelo).toBeCloseTo((2 * vy) / 10, 5);
      expect(res.xLlegada).toBeCloseTo(vx * res.tVuelo, 5);
      expect(res.yMax).toBeCloseTo(calcularYMaxTeorica(0, vy, 10), 5);
    });

    it("respeta el tiempo de vuelo aplicado", () => {
      const res = resolverCombinacionParametros(
        parametros({ angulo: 30, tiempo: 2, usarTiempo: true }),
        new Vec2D(0, 0),
      );

      expect(res.tVuelo).toBe(2);
      expect(res.xLlegada).toBeCloseTo(15 * Math.cos(Math.PI / 6) * 2, 5);
    });

    it("acepta alturas iniciales y máximas mayores al límite original", () => {
      const res = resolverCombinacionParametros(parametros({ usarAltura: true, altura: 20 }), new Vec2D(0, 0));
      expect(res.yMax).toBeGreaterThan(20);
    });

    it("considera la altura inicial cuando se aplica el slider de altura", () => {
      const res = resolverCombinacionParametros(parametros({ usarAltura: true, altura: 5 }), new Vec2D(0, 0));
      expect(res.yMax).toBeCloseTo(calcularYMaxTeorica(5, res.velocidad.y, 10), 5);
    });

    it("ajusta la velocidad horizontal cuando solo se aplica la distancia", () => {
      const res = resolverCombinacionParametros(
        parametros({ usarVelocidad: false, usarAngulo: false, usarDistancia: true, distancia: 20 }),
        new Vec2D(0, 0),
      );

      expect(res.xLlegada).toBe(20);
      expect(res.velocidad.y).toBeCloseTo(15 * Math.sin(Math.PI / 4), 5);
    });

    it("usa el tiempo indicado cuando solo se aplica el tiempo", () => {
      const res = resolverCombinacionParametros(
        parametros({ usarVelocidad: false, usarAngulo: false, usarTiempo: true, tiempo: 2 }),
        new Vec2D(0, 0),
      );

      expect(res.tVuelo).toBe(2);
      expect(res.xLlegada).toBeCloseTo(15 * Math.cos(Math.PI / 4) * 2, 5);
    });
  });
});
