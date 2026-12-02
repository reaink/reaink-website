const quiet = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active), print");
const duration = 450;

function captureInk(layer: HTMLCanvasElement, content: HTMLElement) {
  const bitmap = document.createElement("canvas");
  bitmap.width = layer.width;
  bitmap.height = layer.height;
  const ctx = bitmap.getContext("2d");
  if (!ctx || !bitmap.width || !bitmap.height) return;
  const style = getComputedStyle(content);
  let paper = style.getPropertyValue("--background").trim() || "#fff";
  for (let node: HTMLElement | null = content; node; node = node.parentElement) {
    const color = getComputedStyle(node).backgroundColor;
    if (color !== "rgba(0, 0, 0, 0)" && color !== "transparent") { paper = color; break; }
  }
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, bitmap.width, bitmap.height);
  ctx.drawImage(layer, 0, 0);
  const pitch = Math.max(8, Math.sqrt(layer.clientWidth * layer.clientHeight / 4000));
  const grid = document.createElement("canvas");
  grid.width = Math.max(1, Math.ceil(layer.clientWidth / pitch));
  grid.height = Math.max(1, Math.ceil(layer.clientHeight / pitch));
  const sample = grid.getContext("2d", { willReadFrequently: true });
  sample?.drawImage(bitmap, 0, 0, grid.width, grid.height);
  const pixels = sample?.getImageData(0, 0, grid.width, grid.height).data;
  const density = new Float32Array(grid.width * grid.height);
  if (pixels) {
    for (let i = 0; i < density.length; i++) {
      const j = i * 4;
      density[i] = 1 - (.2126 * pixels[j] + .7152 * pixels[j + 1] + .0722 * pixels[j + 2]) / 255;
    }
  }
  return { bitmap, paper, density, cols: grid.width, rows: grid.height, ink: style.getPropertyValue("--ink-accent").trim() || "#334dac" };
}

type Plate = NonNullable<ReturnType<typeof captureInk>>;
type Pass = { progress: number; direction: number; manual: boolean; token?: number; plate?: Plate; goal?: number };

function printThrough(ctx: CanvasRenderingContext2D, layer: HTMLCanvasElement, plate: Plate, pass: Pass) {
  const w = layer.width, h = layer.height;
  const cw = w / plate.cols, ch = h / plate.rows;
  const oldMask = new Path2D(), rim = new Path2D();
  // A diagonal screen exposes the live DOM between dots of the outgoing ink.
  for (let row = 0; row < plate.rows; row++) {
    const y = (row + .5) * ch, ny = y / h;
    let solidFrom = plate.cols, solidTo = -1;
    for (let col = 0; col < plate.cols; col++) {
      const x = (col + .5) * cw;
      const nx = pass.direction === 1 ? x / w : 1 - x / w;
      const order = .74 * nx + .26 * ny + .02 * Math.sin(ny * Math.PI * 2);
      const coverage = (order * .64 + .36 - pass.progress) / .36;
      if (coverage <= 0) continue;
      if (coverage >= 1) { solidFrom = Math.min(solidFrom, col); solidTo = col; continue; }
      const tone = plate.density[row * plate.cols + col];
      const middle = Math.sin(Math.PI * coverage);
      const radius = Math.max(0, .72 * Math.hypot(cw, ch) / Math.SQRT2 * (coverage + (tone - .5) * middle * .23));
      const outer = radius + Math.min(cw, ch) * middle * (.15 + .14 * tone);
      rim.moveTo(x + outer, y);
      rim.arc(x, y, outer, 0, 2 * Math.PI);
      if (radius) { oldMask.moveTo(x + radius, y); oldMask.arc(x, y, radius, 0, 2 * Math.PI); }
    }
    if (solidTo >= solidFrom) oldMask.rect(solidFrom * cw, row * ch, (solidTo - solidFrom + 1) * cw, ch + .5);
  }
  ctx.save();
  ctx.globalAlpha = .70;
  ctx.fillStyle = plate.ink;
  ctx.fill(rim);
  ctx.globalAlpha = 1;
  ctx.clip(oldMask);
  ctx.fillStyle = plate.paper;
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(plate.bitmap, 0, 0, w, plate.bitmap.height * w / plate.bitmap.width);
  ctx.restore();
}

export function watchInkTransition(host: HTMLElement, content: HTMLElement, signal: AbortSignal, repaint?: () => void) {
  if (!host.hasAttribute("data-page-turn")) return;
  let pass: Pass | undefined;
  let frame = 0;

  function clearFallback() {
    delete host.dataset.inkFallback;
    host.style.removeProperty("--ink-dot");
    host.style.removeProperty("--ink-floor");
  }
  function reset() {
    cancelAnimationFrame(frame);
    pass = undefined;
    clearFallback();
  }
  function update(progress: number) {
    if (!pass) return;
    pass.progress = progress;
    if (quiet.matches) return;
    if (pass.plate) { repaint?.(); return; }
    host.dataset.inkFallback = "";
    host.style.setProperty("--ink-dot", `${.5 + 5.4 * progress}px`);
    host.style.setProperty("--ink-floor", String(.3 + .7 * progress));
  }
  function finish(commit: boolean) {
    const token = pass?.token;
    reset();
    if (!commit) host.dispatchEvent(new CustomEvent("folio:cancelled", { detail: { token } }));
    repaint?.();
  }
  function settle(commit: boolean) {
    if (!pass) return;
    const current = pass;
    current.manual = false;
    const from = current.progress, to = Number(commit);
    current.goal = to;
    if (quiet.matches || Math.abs(from - to) < .001) { finish(commit); return; }
    const start = performance.now(), time = Math.max(90, duration * Math.abs(to - from));
    function tick(now: number) {
      if (pass !== current) return;
      const p = Math.min(1, (now - start) / time);
      if (p === 1) { finish(commit); return; }
      update(from + (to - from) * p * p * (3 - 2 * p));
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  host.addEventListener("folio:turn", (event) => {
    reset();
    const { direction, manual, token } = (event as CustomEvent).detail ?? {};
    pass = { direction: direction === -1 ? -1 : 1, manual: manual === true, token, progress: 0 };
    const live = host.querySelector<HTMLCanvasElement>(":scope > canvas");
    if (!quiet.matches && live && repaint && host.hasAttribute("data-painted")) {
      try { pass.plate = captureInk(live, content); } catch { /* Use the CSS screen for unreadable pixels. */ }
    }
    update(0);
    if (!pass.manual) settle(true);
  });
  host.addEventListener("folio:scrub", (event) => {
    const { progress, token } = (event as CustomEvent).detail ?? {};
    if (pass?.manual && (token === undefined || token === pass.token) && Number.isFinite(progress))
      update(Math.max(0, Math.min(1, progress)));
  });
  host.addEventListener("folio:release", (event) => {
    const { commit, token } = (event as CustomEvent).detail ?? {};
    if (pass?.manual && (token === undefined || token === pass.token)) settle(commit === true);
  });
  quiet.addEventListener("change", () => {
    clearFallback();
    if (quiet.matches && pass?.goal !== undefined) finish(pass.goal === 1);
    else { if (pass) update(pass.progress); repaint?.(); }
  }, { signal });
  signal.addEventListener("abort", reset, { once: true });
  return {
    useDOM() {
      if (pass) { pass.plate = undefined; update(pass.progress); }
    },
    paint(ctx: CanvasRenderingContext2D, layer: HTMLCanvasElement) {
      if (!pass?.plate || quiet.matches || pass.progress >= 1) return;
      printThrough(ctx, layer, pass.plate, pass);
    },
  };
}
