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
    angulo: 45,
    distancia: null,
    altura: null,
    tiempo: null,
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
        resolverCombinacionParametros(parametros({ velocidad: null, angulo: null }), new Vec2D(0, 0)),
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
      const res = resolverCombinacionParametros(parametros({ angulo: null, distancia: 20 }), new Vec2D(0, 0));

      const yFinal = res.velocidad.y * res.tVuelo - 0.5 * 10 * res.tVuelo ** 2;
      expect(res.xLlegada).toBe(20);
      expect(res.velocidad.x * res.tVuelo).toBeCloseTo(20, 5);
      expect(yFinal).toBeCloseTo(0, 5);
    });

    it("elige la solución de menor ángulo", () => {
      const res = resolverCombinacionParametros(parametros({ angulo: null, distancia: 20 }), new Vec2D(0, 0));

      expect(res.anguloDeg).toBeLessThan(45);
      expect(res.velocidad.magnitud()).toBeCloseTo(15, 5);
    });

    it("acepta distancias mayores al ancho original del mundo", () => {
      const res = resolverCombinacionParametros(
        parametros({ velocidad: 20, angulo: null, distancia: 31 }),
        new Vec2D(0, 0),
      );
      expect(res.xLlegada).toBe(31);
    });

    it("lanza error cuando la velocidad no alcanza la distancia", () => {
      expect(() =>
        resolverCombinacionParametros(parametros({ velocidad: 5, angulo: null, distancia: 100 }), new Vec2D(0, 0)),
      ).toThrow("Sin soluciones reales");
    });

    it("respeta el tiempo de vuelo aplicado", () => {
      const res = resolverCombinacionParametros(
        parametros({ angulo: null, distancia: 20, tiempo: 1.5 }),
        new Vec2D(0, 0),
      );
      expect(res.tVuelo).toBe(1.5);
    });
  });

  describe("caso ángulo + distancia", () => {
    it("calcula la velocidad para llegar a la distancia", () => {
      const res = resolverCombinacionParametros(parametros({ velocidad: null, distancia: 20 }), new Vec2D(0, 0));

      expect(res.v0).toBeCloseTo(Math.sqrt(200), 5);
      expect(res.xLlegada).toBe(20);
    });

    it("rechaza ángulos sin alcance horizontal", () => {
      expect(() =>
        resolverCombinacionParametros(parametros({ velocidad: null, distancia: 20, angulo: 90 }), new Vec2D(0, 0)),
      ).toThrow("Ángulo inválido para alcance horizontal");
    });

    it("lanza error cuando el ángulo no permite alcanzar el suelo en esa distancia", () => {
      expect(() =>
        resolverCombinacionParametros(parametros({ velocidad: null, distancia: 20, angulo: -80 }), new Vec2D(0, 0)),
      ).toThrow("No alcanza el suelo con ese ángulo y distancia");
    });
  });

  describe("punto de referencia del disparo", () => {
    it("resuelve ángulo 45° y distancia 24 m desde el punto de lanzamiento", () => {
      const res = resolverCombinacionParametros(
        parametros({ velocidad: null, angulo: 45, distancia: 24 }),
        new Vec2D(0, 0.1),
      );

      expect(res.xLlegada).toBe(24);
    });

    it("no resuelve si se usa el punto de impacto del tiro anterior como ancla", () => {
      expect(() =>
        resolverCombinacionParametros(parametros({ velocidad: null, angulo: 45, distancia: 24 }), new Vec2D(33.15, 0)),
      ).toThrow("Distancia debe ser mayor a x₀");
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
      const res = resolverCombinacionParametros(parametros({ angulo: 30, tiempo: 2 }), new Vec2D(0, 0));

      expect(res.tVuelo).toBe(2);
      expect(res.xLlegada).toBeCloseTo(15 * Math.cos(Math.PI / 6) * 2, 5);
    });

    it("acepta alturas iniciales y máximas mayores al límite original", () => {
      const res = resolverCombinacionParametros(parametros({ altura: 20 }), new Vec2D(0, 0));
      expect(res.yMax).toBeGreaterThan(20);
    });

    it("considera la altura inicial cuando se aplica el slider de altura", () => {
      const res = resolverCombinacionParametros(parametros({ altura: 5 }), new Vec2D(0, 0));
      expect(res.yMax).toBeCloseTo(calcularYMaxTeorica(5, res.velocidad.y, 10), 5);
    });

    it("exige apuntar cuando solo se aplica la distancia", () => {
      expect(() =>
        resolverCombinacionParametros(parametros({ velocidad: null, angulo: null, distancia: 20 }), new Vec2D(0, 0)),
      ).toThrow("Apuntá el proyectil para definir velocidad y ángulo");
    });

    it("exige apuntar cuando solo se aplica el tiempo", () => {
      expect(() =>
        resolverCombinacionParametros(parametros({ velocidad: null, angulo: null, tiempo: 2 }), new Vec2D(0, 0)),
      ).toThrow("Apuntá el proyectil para definir velocidad y ángulo");
    });

    it("exige apuntar cuando solo se aplica la altura", () => {
      expect(() =>
        resolverCombinacionParametros(parametros({ velocidad: null, angulo: null, altura: 5 }), new Vec2D(0, 0)),
      ).toThrow("Apuntá el proyectil para definir velocidad y ángulo");
    });

    it("exige apuntar cuando falta la velocidad inicial", () => {
      expect(() => resolverCombinacionParametros(parametros({ velocidad: null }), new Vec2D(0, 0))).toThrow(
        "Apuntá el proyectil para definir la velocidad inicial",
      );
    });

    it("exige apuntar cuando falta el ángulo", () => {
      expect(() => resolverCombinacionParametros(parametros({ angulo: null }), new Vec2D(0, 0))).toThrow(
        "Apuntá el proyectil para definir el ángulo",
      );
    });
  });
});
