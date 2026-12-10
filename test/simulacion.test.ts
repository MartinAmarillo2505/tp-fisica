import { describe, expect, it } from "vitest";
import { ecuacionCinematica, ecuacionVelocidadInstantanea, Vec2D } from "../src/lib/simulador/ecuaciones";
import { ALTURA_SUELO, ANCHO_MUNDO, Simulacion } from "../src/lib/simulador/simulacion";

describe("Ecuaciones cinemáticas y casos de falla", () => {
  it("calcula posición y velocidad en caída libre con gravedad positiva", () => {
    const r0 = new Vec2D(0, 10);
    const v0 = new Vec2D(5, 0);
    const a = new Vec2D(0, -9.8);
    const t = 1;

    const r = ecuacionCinematica(r0, v0, a, t);
    const v = ecuacionVelocidadInstantanea(v0, a, t);

    expect(r.x).toBeCloseTo(5, 5);
    expect(r.y).toBeCloseTo(5.1, 5);
    expect(v.x).toBeCloseTo(5, 5);
    expect(v.y).toBeCloseTo(-9.8, 5);
  });

  it("maneja tiempo t = 0 devolviendo condiciones iniciales exactas", () => {
    const r0 = new Vec2D(2.2, 1.2);
    const v0 = new Vec2D(10, 8);
    const a = new Vec2D(0, -9.8);

    const r = ecuacionCinematica(r0, v0, a, 0);
    const v = ecuacionVelocidadInstantanea(v0, a, 0);

    expect(r.x).toBe(2.2);
    expect(r.y).toBe(1.2);
    expect(v.x).toBe(10);
    expect(v.y).toBe(8);
  });

  it("maneja gravedad cero sin producir NaN ni Infinity", () => {
    const r0 = new Vec2D(0, 5);
    const v0 = new Vec2D(6, 2);
    const a = new Vec2D(0, 0);

    const r = ecuacionCinematica(r0, v0, a, 2.5);
    const v = ecuacionVelocidadInstantanea(v0, a, 2.5);

    expect(Number.isFinite(r.x)).toBe(true);
    expect(Number.isFinite(r.y)).toBe(true);
    expect(r.y).toBeCloseTo(10, 5);
    expect(v.y).toBeCloseTo(2, 5);
  });
});

describe("Simulación: estados, colisiones y casos límite/falla", () => {
  it("no genera trayectoria si la velocidad inicial es nula (falla/borde v0 = 0)", () => {
    const sim = new Simulacion(9.8);
    const { puntos } = sim.calcularTrayectoria(new Vec2D(0, 0));
    expect(puntos).toEqual([]);
  });

  it("devuelve el tope y el impacto de la trayectoria", () => {
    const sim = new Simulacion(10);
    sim.proyectil.posicion = new Vec2D(0, 0);

    const { tope, impacto } = sim.calcularTrayectoria(new Vec2D(10, 10));

    expect(tope.x).toBeCloseTo(10, 5);
    expect(tope.y).toBeCloseTo(5, 5);
    expect(impacto?.x).toBeCloseTo(20, 5);
    expect(impacto?.y).toBeCloseTo(ALTURA_SUELO, 5);
  });

  it("evita multiplicador de tiempo negativo clamping a 0", () => {
    const sim = new Simulacion(9.8);
    sim.establecerVelocidadTiempo(-3);
    expect(sim.velocidadTiempo).toBe(0);

    sim.lanzar(new Vec2D(10, 5));
    const tAntes = sim.tiempo;
    sim.tick(0.05);
    expect(sim.tiempo).toBe(tAntes);
  });

  it("pausa y reanuda únicamente cuando está en estado 'flying'", () => {
    const sim = new Simulacion(9.8);
    expect(sim.estado).toBe("aiming");

    sim.pausar();
    expect(sim.estado).toBe("aiming");

    sim.lanzar(new Vec2D(10, 5));
    expect(sim.estado).toBe("flying");

    sim.pausar();
    expect(sim.estado).toBe("paused");

    sim.reanudar();
    expect(sim.estado).toBe("flying");
  });

  it("marca estado 'miss' cuando el proyectil cae por debajo del suelo o sale del rango horizontal", () => {
    const sim = new Simulacion(9.8);
    sim.lanzar(new Vec2D(20, -25));

    for (let i = 0; i < 300 && sim.estado === "flying"; i++) {
      sim.tick(0.02);
    }

    expect(sim.estado).toBe("miss");
    expect(
      sim.proyectil.posicion.y < ALTURA_SUELO - sim.proyectil.r ||
        sim.proyectil.posicion.x > ANCHO_MUNDO + 3 ||
        sim.proyectil.posicion.x < -3,
    ).toBe(true);
  });

  it("reinicia limpiando tiempo, velocidad y trayectoria", () => {
    const sim = new Simulacion(9.8);
    sim.lanzar(new Vec2D(12, 8));
    sim.tick(0.05);
    sim.reiniciar();

    expect(sim.estado).toBe("aiming");
    expect(sim.tiempo).toBe(0);
    expect(sim.trayectoria).toEqual([]);
    expect(sim.obtenerVelocidad()).toBe(0);
  });
});
