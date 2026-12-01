import { describe, expect, it } from "vitest";
import { agregarMuestra, INTERVALO_MUESTRA, MAX_MUESTRAS, type Muestra } from "../src/lib/juego/telemetria";
import { Vec2D } from "../src/lib/simulador/ecuaciones";
import { Simulacion } from "../src/lib/simulador/simulacion";

function muestra(t: number): Muestra {
  return {
    t,
    posicion: new Vec2D(0, 0),
    velocidad: new Vec2D(0, 0),
    aceleracion: new Vec2D(0, -9.8),
  };
}

describe("agregarMuestra", () => {
  it("agrega la primera muestra con copias de posición y velocidad", () => {
    const sim = new Simulacion(9.8);
    const res = agregarMuestra([], sim);

    expect(res).toHaveLength(1);
    expect(res[0].t).toBe(sim.tiempo);
    expect(res[0].posicion).not.toBe(sim.proyectil.posicion);
    expect(res[0].posicion.x).toBe(sim.proyectil.posicion.x);
    expect(res[0].aceleracion.y).toBeCloseTo(-9.8, 5);
  });

  it("respeta el intervalo mínimo entre muestras", () => {
    const sim = new Simulacion(9.8);
    const primeras = agregarMuestra([], sim);

    sim.tiempo = INTERVALO_MUESTRA / 2;
    expect(agregarMuestra(primeras, sim)).toBe(primeras);

    sim.tiempo = INTERVALO_MUESTRA;
    expect(agregarMuestra(primeras, sim)).toHaveLength(2);
  });

  it("permite forzar una muestra aunque no haya pasado el intervalo", () => {
    const sim = new Simulacion(9.8);
    const primeras = agregarMuestra([], sim);
    expect(agregarMuestra(primeras, sim, true)).toHaveLength(2);
  });

  it("mantiene el límite máximo descartando la muestra más vieja", () => {
    const sim = new Simulacion(9.8);
    const llenas = Array.from({ length: MAX_MUESTRAS }, (_, i) => muestra(i + 1));

    const res = agregarMuestra(llenas, sim, true);
    expect(res).toHaveLength(MAX_MUESTRAS);
    expect(res[0].t).toBe(2);
    expect(res[res.length - 1].t).toBe(sim.tiempo);
  });
});
