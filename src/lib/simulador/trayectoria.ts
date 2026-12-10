import { Vec2D, ecuacionCinematica } from "./ecuaciones";
import { ANCHO_MUNDO, ALTURA_SUELO, type Simulacion } from "./simulacion";
import { Entidad } from "./types";

const PASO_TRAYECTORIA = 0.02;
const DISTANCIA_MINIMA_PUNTO = 0.2;
const MARGEN_HORIZONTAL = 3;

export function calcularTope(simulador: Simulacion, velocidad: Vec2D, origen = simulador.proyectil.posicion): Vec2D {
  const gravedad = simulador.g;
  if (gravedad > 0 && velocidad.y > 0) {
    const t = velocidad.y / gravedad;
    return ecuacionCinematica(origen, velocidad, new Vec2D(0, -gravedad), t);
  }
  return origen.clone();
}

export function calcularImpacto(
  simulador: Simulacion,
  velocidad: Vec2D,
  origen = simulador.proyectil.posicion,
): Vec2D | null {
  const gravedad = simulador.g;
  if (gravedad <= 0) return null;

  const discriminante = Math.pow(velocidad.y, 2) + 2 * gravedad * (origen.y - ALTURA_SUELO);
  if (discriminante < 0) return null;

  const t = (velocidad.y + Math.sqrt(discriminante)) / gravedad;
  if (!Number.isFinite(t) || t <= 0) return null;

  return ecuacionCinematica(origen, velocidad, new Vec2D(0, -gravedad), t);
}

export function calcularTrayectoria(simulador: Simulacion, velocidad: Vec2D): Vec2D[] {
  const origen = simulador.proyectil.posicion;
  const gravedad = simulador.g;
  const radio = simulador.proyectil.r;
  const puntos: Vec2D[] = [];

  if (velocidad.magnitud() === 0) return puntos;

  const aceleracion = new Vec2D(0, -gravedad);
  const proyectil = new Entidad(origen.clone(), velocidad, radio);
  let anterior = origen.clone();

  for (let t = PASO_TRAYECTORIA; ; t += PASO_TRAYECTORIA) {
    const punto = proyectil.calcularProximaPosicion(aceleracion, t);
    if (punto.y < ALTURA_SUELO - radio || punto.x > ANCHO_MUNDO + MARGEN_HORIZONTAL || punto.x < -MARGEN_HORIZONTAL) {
      break;
    }

    if (punto.distancia(anterior) >= DISTANCIA_MINIMA_PUNTO) {
      puntos.push(punto);
      anterior = punto;
    }
  }

  return puntos;
}
