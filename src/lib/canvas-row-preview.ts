const previewMotion = matchMedia("(min-width: 48rem) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
const duration = 185;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function watchRowPreview(content: HTMLElement, signal: AbortSignal, repaint: () => void) {
  const image = content.querySelector<HTMLImageElement>("[data-print-pixels]");
  if (!image) return;

  let hovered = false, focused = false;
  let from = 0, to = 0, started = 0;
  let pointer: { x: number; y: number } | undefined;

  function progress(now: number) {
    const t = clamp((now - started) / duration);
    return from + (to - from) * (1 - (1 - t) ** 3);
  }
  function sync() {
    const next = Number(previewMotion.matches && (hovered || focused));
    if (next === to) return;
    const now = performance.now();
    from = progress(now);
    to = next;
    started = now;
    repaint();
  }
  content.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch" || !previewMotion.matches) return;
    pointer = { x: event.clientX, y: event.clientY };
    hovered = true;
    sync();
    repaint();
  });
  content.addEventListener("pointerleave", () => {
    hovered = false;
    sync();
  });
  content.addEventListener("focusin", () => { focused = true; sync(); });
  content.addEventListener("focusout", (event) => {
    focused = event.relatedTarget instanceof Element && content.contains(event.relatedTarget);
    sync();
  });
  previewMotion.addEventListener("change", sync, { signal });
  image.addEventListener("load", repaint, { once: true });

  return (ctx: CanvasRenderingContext2D, layer: HTMLCanvasElement) => {
    if (!previewMotion.matches || !image.complete || !image.naturalWidth) return;
    const now = performance.now();
    const amount = progress(now);
    if (from !== to && now - started < duration) repaint();
    if (amount <= 0) return;

    const row = layer.getBoundingClientRect();
    const photo = image.getBoundingClientRect();
    const scaleX = layer.width / row.width, scaleY = layer.height / row.height;
    const x = Math.round((photo.left - row.left) * scaleX);
    const y = Math.round((photo.top - row.top) * scaleY);
    const w = Math.round(photo.width * scaleX), h = Math.round(photo.height * scaleY);
    if (w < 2 || h < 2) return;

    const fx = hovered && pointer ? clamp((pointer.x - row.left) / row.width) : .5;
    const fy = hovered && pointer ? clamp((pointer.y - row.top) / row.height) : .5;
    const crop = 1 / (1 + .27 * amount);
    // The surface has just printed its actual HTML. Sample only the photograph
    // from those pixels, preserving the link, focus ring and captions around it.
    ctx.save();
    ctx.beginPath();
    const radius = parseFloat(getComputedStyle(image.parentElement!).borderTopLeftRadius) * scaleX;
    ctx.roundRect(x, y, w, h, radius);
    ctx.clip();
    ctx.beginPath();
    ctx.rect(x + (1 - amount) * w, y, w * amount, h);
    ctx.clip();
    ctx.globalAlpha = amount;
    ctx.drawImage(layer, x + w * (1 - crop) * fx, y + h * (1 - crop) * fy,
      w * crop, h * crop, x, y, w, h);
    ctx.restore();
  };
}
