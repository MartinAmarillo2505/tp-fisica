import { Vec2D } from "./posiciones";
import { Entidad } from "./types";

export type EstadoSimulacion = "aiming" | "flying" | "hit" | "miss" | "paused";

export const ANCHO_MUNDO = 30;
export const ALTURA_SUELO = 0;
export const DT_FIJO = 1 / 120;
export const DT_MAX_CUADRO = 0.05;

const PASO_TRAYECTORIA = 0.02;
const INTERVALO_TRAYECTORIA = 1 / 30;

export class Simulacion {
  estado: EstadoSimulacion = "aiming";
  tiempo = 0;
  g = 9.8;
  velocidadTiempo = 1;
  proyectil: Entidad;
  objetivo: Entidad;
  trayectoria: Vec2D[] = [];

  private tiempoAcumulado = 0;
  private tiempoUltimoPuntoTrayectoria = 0;

  constructor(g = 9.8) {
    this.g = g;
    this.proyectil = new Entidad(new Vec2D(25, -0.2), new Vec2D(0, 0), 0.32);
    this.objetivo = new Entidad(new Vec2D(0 , 0.1), new Vec2D(0, 0), 0.45);
    this.trayectoria = this.calcularTrayectoria(this.proyectil.velocidad);
  }

  obtenerAceleracion() {
    return new Vec2D(0, -this.g);
  }

  obtenerPosicionProyectil() {
    return this.proyectil.posicion.clone();
  }

  obtenerVelocidad() {
    return this.proyectil.velocidad.magnitud();
  }

  obtenerPosicionObjetivo() {
    return this.objetivo.posicion.clone();
  }

  establecerGravedad(g: number) {
    this.g = g;
  }

  establecerVelocidadTiempo(multiplicador: number) {
    this.velocidadTiempo = Math.max(0, multiplicador);
  }

  calcularTrayectoria(velocidad: Vec2D, origen = this.proyectil.posicion) {
    if (velocidad.magnitud() === 0) return [];
    const puntos: Vec2D[] = [origen.clone()];
    const aceleracion = this.obtenerAceleracion();
    let anterior = origen.clone();
    const proyectil = new Entidad(origen.clone(), velocidad, this.proyectil.r);

    for (let t = PASO_TRAYECTORIA; ; t += PASO_TRAYECTORIA) {
      const punto = proyectil.calcularProximaPosicion(aceleracion, t);
      if (punto.y < ALTURA_SUELO - proyectil.r || punto.x > ANCHO_MUNDO + 3 || punto.x < -3) break;
      if (punto.distancia(anterior) >= 0.2) {
        puntos.push(punto);
        anterior = punto;
      }
    }

    return puntos;
  }

  sincronizarTiempo() {
    this.tiempoAcumulado = 0;
  }

  pausar() {
    if (this.estado === "flying") this.estado = "paused";
  }

  reanudar() {
    if (this.estado === "paused") this.estado = "flying";
  }

  alternarPausa() {
    if (this.estado === "flying") this.pausar();
    else if (this.estado === "paused") this.reanudar();
  }

  reiniciar() {
    this.estado = "aiming";
    this.tiempo = 0;
    this.proyectil.posicion = new Vec2D(0 , 0.1);
    this.proyectil.velocidad = new Vec2D(0, 0);
    this.objetivo.posicion = new Vec2D(25, -0.2);
    this.objetivo.velocidad = new Vec2D(0, 0);
    this.tiempoAcumulado = 0;
    this.tiempoUltimoPuntoTrayectoria = 0;
    this.trayectoria = [];
  }

  lanzar(velocidad: Vec2D) {
    this.proyectil.velocidad = velocidad;
    this.estado = "flying";
    this.tiempo = 0;
    this.tiempoAcumulado = 0;
    this.tiempoUltimoPuntoTrayectoria = 0;
    this.trayectoria = [this.proyectil.posicion.clone()];
  }

  tick(dtFrame = DT_FIJO) {
    if (this.estado === "flying") {
      this.tiempoAcumulado += dtFrame * this.velocidadTiempo;
      while (this.tiempoAcumulado >= DT_FIJO) {
        this.simularPaso(DT_FIJO);
        this.tiempoAcumulado -= DT_FIJO;
        if (this.estado !== "flying") break;
      }
    }
  }

  public registrarPuntoTrayectoria() {
    if (this.tiempo - this.tiempoUltimoPuntoTrayectoria < INTERVALO_TRAYECTORIA) return;
    this.tiempoUltimoPuntoTrayectoria = this.tiempo;
    this.trayectoria = [...this.trayectoria, this.proyectil.posicion.clone()];
  }

  public simularPaso(dt: number) {
    const aceleracion = this.obtenerAceleracion();
    this.proyectil.posicion = this.proyectil.calcularProximaPosicion(aceleracion, dt);
    this.proyectil.velocidad = this.proyectil.calcularProximaVelocidad(aceleracion, dt);
    this.tiempo += dt;
    this.registrarPuntoTrayectoria();
    this.detectarColision();
  }

  public detectarColision() {
    const { proyectil, objetivo } = this;
    if (proyectil.colisionaCon(objetivo)) {
      this.estado = "hit";
      return;
    }
    const { x, y } = proyectil.posicion;
    if (y < ALTURA_SUELO - proyectil.r || x > ANCHO_MUNDO + 3 || x < -3) this.estado = "miss";
  }
}
