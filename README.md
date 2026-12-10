# Simulador de tiro parabólico

Aplicación interactiva para explorar el movimiento de un proyectil y relacionar sus condiciones iniciales con la trayectoria resultante. Permite ajustar la gravedad, lanzar el proyectil manualmente o definir parámetros físicos y observar la evolución de la simulación.

## Funcionalidades

- Lanzamiento interactivo: arrastra el proyectil en el lienzo para definir la dirección e intensidad iniciales.
- Configuración del disparo: activa uno o más valores de velocidad inicial, ángulo, distancia de llegada, altura inicial y tiempo.
- Cálculo de la trayectoria, altura máxima y distancia de llegada estimada.
- Ajuste de gravedad y velocidad de la simulación, con opciones para pausar, reanudar y reiniciar.
- Gráficos temporales de las componentes de velocidad, la rapidez y la aceleración vertical.

## Requisitos

- Node.js
- pnpm

## Inicio rápido

Instala las dependencias y ejecuta el servidor de desarrollo:

```sh
pnpm install
pnpm dev
```

Abre en el navegador la dirección local que indique Vite en la terminal.

## Comandos

| Comando          | Descripción                                        |
| ---------------- | -------------------------------------------------- |
| `pnpm dev`       | Inicia el servidor de desarrollo.                  |
| `pnpm test`      | Ejecuta las pruebas automatizadas.                 |
| `pnpm run check` | Comprueba los diagnósticos de Svelte y TypeScript. |
| `pnpm build`     | Genera la versión de producción en `dist/`.        |
| `pnpm preview`   | Previsualiza la versión de producción.             |

## Tecnologías

- Svelte 5 y TypeScript
- Vite
- Chart.js
- Vitest
