<script lang="ts">
  import { onMount } from "svelte";
  import { redimensionarCanvas } from "./coordinates";

  type Props = {
    canvas?: HTMLCanvasElement | null;
    onpointerdown?: (e: PointerEvent) => void;
    onpointermove?: (e: PointerEvent) => void;
    onpointerup?: (e: PointerEvent) => void;
  };

  let {
    canvas = $bindable<HTMLCanvasElement | null>(null),
    onpointerdown,
    onpointermove,
    onpointerup,
  }: Props = $props();

  let wrapper = $state<HTMLDivElement | null>(null);
  const ctx = $derived(canvas?.getContext("2d") ?? null);

  function alRedimensionar() {
    if (!canvas || !ctx) return;
    redimensionarCanvas(canvas, ctx);
  }

  onMount(() => {
    if (!canvas || !wrapper) return;

    alRedimensionar();

    let consultaDpr = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    const alCambiarDpr = () => {
      consultaDpr.removeEventListener("change", alCambiarDpr);
      consultaDpr = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      consultaDpr.addEventListener("change", alCambiarDpr);
      alRedimensionar();
    };
    consultaDpr.addEventListener("change", alCambiarDpr);

    const ro = new ResizeObserver(alRedimensionar);
    ro.observe(wrapper);

    return () => {
      ro.disconnect();
      consultaDpr.removeEventListener("change", alCambiarDpr);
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
