<script lang="ts">
  import { onMount } from "svelte";
  import { redimensionarCanvas } from "./coordinates";

  type Props = {
    cssWidth?: number;
    cssHeight?: number;
    canvas?: HTMLCanvasElement | null;
    onresize?: (cssWidth: number, cssHeight: number) => void;
    onpointerdown?: (e: PointerEvent) => void;
    onpointermove?: (e: PointerEvent) => void;
    onpointerup?: (e: PointerEvent) => void;
  };

  let {
    cssWidth = $bindable(0),
    cssHeight = $bindable(0),
    canvas = $bindable<HTMLCanvasElement | null>(null),
    onresize,
    onpointerdown,
    onpointermove,
    onpointerup,
  }: Props = $props();

  let wrapper = $state<HTMLDivElement | null>(null);
  const ctx = $derived(canvas?.getContext("2d") ?? null);

  onMount(() => {
    if (!canvas || !wrapper || !ctx) return;
    const size = redimensionarCanvas(canvas, ctx);
    cssWidth = size.cssWidth;
    cssHeight = size.cssHeight;
    onresize?.(cssWidth, cssHeight);

    const alRedimensionar = () => {
      if (!canvas || !ctx) return;
      const tamano = redimensionarCanvas(canvas, ctx);
      cssWidth = tamano.cssWidth;
      cssHeight = tamano.cssHeight;
      onresize?.(cssWidth, cssHeight);
    };

    let consultaDpr = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    const alCambiarDpr = () => {
      alRedimensionar();
      consultaDpr.removeEventListener("change", alCambiarDpr);
      consultaDpr = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      consultaDpr.addEventListener("change", alCambiarDpr);
    };
    consultaDpr.addEventListener("change", alCambiarDpr);

    const ro = new ResizeObserver(alRedimensionar);
    ro.observe(wrapper);
    window.addEventListener("resize", alRedimensionar, { passive: true });

    return () => {
      ro.disconnect();
      consultaDpr.removeEventListener("change", alCambiarDpr);
      window.removeEventListener("resize", alRedimensionar);
    };
  });
</script>

<div class="canvas-wrap" bind:this={wrapper}>
  <canvas bind:this={canvas} {onpointerdown} {onpointermove} {onpointerup} onpointercancel={onpointerup}></canvas>
</div>

<style>
  .canvas-wrap {
    width: 100%;
    border: 1px solid #222;
    border-radius: 8px;
    overflow: hidden;
    background: #eef7ff;
  }

  canvas {
    display: block;
    width: 100%;
    aspect-ratio: 2 / 1;
    touch-action: none;
    background: #eef7ff;
  }
</style>
