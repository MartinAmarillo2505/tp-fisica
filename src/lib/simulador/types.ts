import { Vec2D } from "./ecuaciones";
import { ecuacionCinematica, ecuacionVelocidadInstantanea } from "./ecuaciones";

export class Entidad {
  constructor(
    public posicion: Vec2D,
    public velocidad: Vec2D,
    public r: number,
  ) {}

  public clone() {
    return new Entidad(this.posicion.clone(), this.velocidad.clone(), this.r);
  }

  public calcularProximaPosicion(aceleracion: Vec2D, dt: number) {
    return ecuacionCinematica(this.posicion, this.velocidad, aceleracion, dt);
  }

  public calcularProximaVelocidad(aceleracion: Vec2D, dt: number) {
    return ecuacionVelocidadInstantanea(this.velocidad, aceleracion, dt);
  }

  public colisionaCon(entidad: Entidad) {
    return this.posicion.distancia(entidad.posicion) <= this.r + entidad.r;
  }
}

export interface Muestra {
  t: number;
  posicion: Vec2D;
  velocidad: Vec2D;
  aceleracion: Vec2D;
}
