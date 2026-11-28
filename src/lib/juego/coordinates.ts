export function redimensionarCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const rect = canvas.getBoundingClientRect();
  const cssWidth = Math.max(1, rect.width);
  const cssHeight = Math.max(1, rect.height);

  const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 4));
  const width = Math.max(1, Math.round(cssWidth * dpr));
  const height = Math.max(1, Math.round(cssHeight * dpr));

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const scaleX = width / cssWidth;
  const scaleY = height / cssHeight;
  ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

  return { cssWidth, cssHeight, dpr: Math.min(scaleX, scaleY) };
}
