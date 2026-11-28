<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import {
    Chart,
    LineController,
    LineElement,
    PointElement,
    LinearScale,
    Title,
    Tooltip,
    Legend,
    Filler,
    type ChartConfiguration,
  } from "chart.js";

  Chart.register(LineController, LineElement, PointElement, LinearScale, Title, Tooltip, Legend, Filler);

  type Props = {
    title: string;
    color: string;
    unit: string;
    data: { x: number; y: number }[];
  };

  let { title, color, unit, data }: Props = $props();

  let canvas = $state<HTMLCanvasElement | null>(null);
  let chart: Chart<"line", { x: number; y: number }[], number> | null = null;

  onMount(() => {
    if (!canvas) return;
    const config: ChartConfiguration<"line", { x: number; y: number }[], number> = {
      type: "line",
      data: {
        datasets: [
          {
            label: unit,
            data,
            borderColor: color,
            backgroundColor: color,
            pointRadius: 0,
            pointHoverRadius: 3,
            borderWidth: 2,
            tension: 0,
            parsing: false,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: false },
          title: { display: true, text: title },
        },
        scales: {
          x: {
            type: "linear",
            min: 0,
            title: { display: true, text: "t (s)" },
            ticks: { maxTicksLimit: 7 },
          },
          y: {
            title: { display: true, text: unit },
            ticks: { maxTicksLimit: 6 },
          },
        },
      },
    };
    chart = new Chart(canvas, config);
  });

  $effect(() => {
    if (!chart) return;
    chart.data.datasets[0].data = data;
    chart.data.datasets[0].borderColor = color;
    chart.data.datasets[0].backgroundColor = color;
    chart.data.datasets[0].label = unit;
    chart.options.plugins!.title!.text = title;
    (chart.options.scales!.y as any).title.text = unit;
    chart.update("none");
  });

  onDestroy(() => {
    chart?.destroy();
    chart = null;
  });
</script>

<div class="chart">
  <canvas bind:this={canvas}></canvas>
</div>

<style>
  .chart {
    border: 1px solid #ddd;
    border-radius: 8px;
    background: #fff;
    padding: 8px;
    aspect-ratio: 1 / 1;
  }

  canvas {
    width: 100% !important;
    height: 100% !important;
    display: block;
  }
</style>
