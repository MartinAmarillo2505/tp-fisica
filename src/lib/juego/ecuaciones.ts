import { Vec2D } from "./posiciones";

export function ecuacionCinematica(r0: Vec2D, v0: Vec2D, a: Vec2D, t: number) {
  return r0.sumar(v0.multiplicar(t)).sumar(a.multiplicar(0.5 * t * t));
}

export function ecuacionVelocidadInstantanea(v0: Vec2D, a: Vec2D, t: number) {
  return v0.sumar(a.multiplicar(t));
}
