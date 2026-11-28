export class Vec2D {
  constructor(
    public x: number,
    public y: number,
  ) {}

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

  public clone() {
    return new Vec2D(this.x, this.y);
  }
}
