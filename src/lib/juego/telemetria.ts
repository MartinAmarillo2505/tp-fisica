import type { Vec2D } from "../simulador/ecuaciones";
import type { Simulacion } from "../simulador/simulacion";

export const INTERVALO_MUESTRA = 1 / 30;
export const MAX_MUESTRAS = 1200;

export interface Muestra {
  t: number;
  posicion: Vec2D;
  velocidad: Vec2D;
  aceleracion: Vec2D;
}

export function agregarMuestra(muestras: Muestra[], simulacion: Simulacion, forzar = false): Muestra[] {
  const ultima = muestras[muestras.length - 1];
  if (!forzar && ultima && simulacion.tiempo - ultima.t < INTERVALO_MUESTRA) return muestras;

  const muestra: Muestra = {
    t: simulacion.tiempo,
    posicion: simulacion.proyectil.posicion.clone(),
    velocidad: simulacion.proyectil.velocidad.clone(),
    aceleracion: simulacion.obtenerAceleracion(),
  };

  const siguientes = [...muestras, muestra];
  return siguientes.length > MAX_MUESTRAS ? siguientes.slice(-MAX_MUESTRAS) : siguientes;
}
