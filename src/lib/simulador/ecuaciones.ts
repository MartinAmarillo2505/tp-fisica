export function ecuacionCinematica(r0: Vec2D, v0: Vec2D, a: Vec2D, t: number) {
  return r0.sumar(v0.multiplicar(t)).sumar(a.multiplicar(0.5 * t * t));
}

export function ecuacionVelocidadInstantanea(v0: Vec2D, a: Vec2D, t: number) {
  return v0.sumar(a.multiplicar(t));
}

export class Vec2D {
  constructor(
    public x: number,
    public y: number,
  ) {}

  static desdePolar(magnitud: number, anguloRad: number) {
    return new Vec2D(Math.cos(anguloRad) * magnitud, Math.sin(anguloRad) * magnitud);
  }

  public sumar(v: Vec2D) {
    return new Vec2D(this.x + v.x, this.y + v.y);
  }

  public restar(v: Vec2D) {
    return new Vec2D(this.x - v.x, this.y - v.y);
  }

  public multiplicar(escalar: number) {
    return new Vec2D(this.x * escalar, this.y * escalar);
  }

  public distanciaAlCuadrado(v: Vec2D) {
    const dx = this.x - v.x;
    const dy = this.y - v.y;
    return dx * dx + dy * dy;
  }

  public distancia(v: Vec2D) {
    return Math.sqrt(this.distanciaAlCuadrado(v));
  }

  public magnitud() {
    return Math.hypot(this.x, this.y);
  }

  public anguloRad() {
    return Math.atan2(this.y, this.x);
  }

  public anguloGrados() {
    return (this.anguloRad() * 180) / Math.PI;
  }

  public clone() {
    return new Vec2D(this.x, this.y);
  }
}
