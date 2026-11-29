import { Camera, ExternalTexture, Mesh, PlaneGeometry, Scene, ShaderMaterial, Vector2, WebGLRenderer } from "three";
import { fragmentShader, vertexShader } from "./three-poster-shader";

type DrawableCanvas = HTMLCanvasElement & {
  requestPaint(): void;
  getElementImageDefaultSize(element: HTMLElement): { width: number; height: number };
  updateElementGeometry(element: HTMLElement, options: { canvasTransform: DOMMatrix }): void;
};
type ElementGL = WebGL2RenderingContext & {
  texElementSubImage2D(target: number, level: number, x: number, y: number, element: HTMLElement): void;
};

function openPoster(stage: HTMLElement, source: HTMLElement, poster: HTMLElement, fail: () => void) {
  const canvas = document.createElement("canvas") as DrawableCanvas;
  canvas.setAttribute("content", "drawable");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none";
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: false, stencil: false, powerPreference: "low-power" }) as ElementGL | null;
  if (!gl || typeof gl.texElementSubImage2D !== "function") throw new Error("Element textures unavailable");
  const renderer = new WebGLRenderer({ canvas, context: gl });
  renderer.debug.onShaderError = () => { throw new Error("Poster shader unavailable"); };
  const front = gl.createTexture(), back = gl.createTexture();
  if (!front || !back) {
    gl.deleteTexture(front); gl.deleteTexture(back);
    renderer.dispose(); renderer.forceContextLoss();
    throw new Error("Texture unavailable");
  }
  const sheets = [front, back].map(handle => ({ handle, texture: new ExternalTexture(handle), width: 0, height: 0 }));
  const uniforms = {
    currentSheet: { value: sheets[0].texture }, previousSheet: { value: sheets[0].texture },
    pointer: { value: new Vector2(0.5, 0.5) }, aspect: { value: 1 },
    pressure: { value: 0 }, scrollShift: { value: 0 }, progress: { value: 1 }, direction: { value: 1 },
  };
  const material = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false });
  const geometry = new PlaneGeometry(2, 2);
  const scene = new Scene();
  const panel = new Mesh(geometry, material);
  panel.frustumCulled = false;
  scene.add(panel);
  const camera = new Camera();
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const followsPage = !stage.hasAttribute("data-gallery-stage");
  let current = 0, pending = 0, began = 0, frame = 0, rest = 0, restFrom = 0;
  let ready = false, disposed = false, stageHeight = 1;

  function render(now: number) {
    cancelAnimationFrame(frame);
    frame = 0;
    if (!ready || disposed) return;
    if (began) {
      uniforms.progress.value = Math.min(1, (now - began) / 460);
      if (uniforms.progress.value === 1) began = 0;
    }
    if (rest) {
      const t = Math.max(0, Math.min(1, (now - rest) / 235));
      uniforms.pressure.value = restFrom * (1 - t) ** 2;
      if (t === 1) rest = 0;
    }
    try { renderer.render(scene, camera); }
    catch { fail(); return; }
    if (began || rest) frame = requestAnimationFrame(render);
  }
  function schedule() {
    if (ready && !frame && !disposed) frame = requestAnimationFrame(render);
  }
  function point(x: number, y: number, strength: number) {
    const b = stage.getBoundingClientRect();
    uniforms.pointer.value.set((x - b.left) / b.width, 1 - (y - b.top) / b.height);
    uniforms.pressure.value = strength;
    rest = 0;
    schedule();
  }
  function relax() {
    if (!uniforms.pressure.value || rest) return;
    restFrom = uniforms.pressure.value;
    rest = performance.now();
    schedule();
  }
  poster.addEventListener("pointermove", e => {
    if (e.isPrimary && e.pointerType !== "touch") point(e.clientX, e.clientY, e.buttons & 1 ? 1.2 : 1);
  }, options);
  poster.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button !== 0) return;
    point(e.clientX, e.clientY, 1.2);
    if (e.pointerType === "touch") relax();
  }, options);
  poster.addEventListener("pointerup", e => {
    if (e.isPrimary && e.pointerType !== "touch" && e.button === 0) point(e.clientX, e.clientY, 1);
  }, options);
  poster.addEventListener("pointerleave", relax, options);
  poster.addEventListener("pointercancel", relax, options);
  poster.addEventListener("focusin", e => {
    if (!(e.target instanceof HTMLElement) || !e.target.matches(":focus-visible")) return;
    const b = stage.getBoundingClientRect();
    point(b.left + b.width * 0.45, b.top + b.height * 0.55, 0.75);
    relax();
  }, options);

  function scroll() {
    const shift = 13 * Math.min(1, Math.max(0, window.scrollY / 320)) / stageHeight;
    if (uniforms.scrollShift.value === shift) return;
    uniforms.scrollShift.value = shift;
    schedule();
  }
  if (followsPage) window.addEventListener("scroll", scroll, { ...options, passive: true });
  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    stageHeight = height;
    if (followsPage) scroll();
    const dpr = Math.min(devicePixelRatio, 1.75, 1440 / Math.max(width, height));
    const w = Math.round(width * dpr), h = Math.round(height * dpr);
    if (canvas.width === w && canvas.height === h) return;
    renderer.setSize(w, h, false);
    uniforms.aspect.value = width / height;
    canvas.requestPaint();
  }
  const observer = new ResizeObserver(resize);
  // Keep the decoded artwork visible until the first native texture reaches the screen.
  const image = source.querySelector("img")!;
  const style = getComputedStyle(image);
  canvas.style.background = `url(${JSON.stringify(image.currentSrc || image.src)}) ${style.objectPosition} / ${style.objectFit} no-repeat`;
  const drawable = source.getAttribute("drawable");

  const timer = window.setTimeout(fail, 1500);
  canvas.addEventListener("webglcontextlost", fail, options);
  canvas.addEventListener("paint", () => {
    if (disposed) return;
    try {
      const size = canvas.getElementImageDefaultSize(source);
      const w = Math.ceil(size.width), h = Math.ceil(size.height);
      if (w <= 0 || h <= 0) return;
      if (w > 4096 || h > 4096 || w * h > 4_500_000) { fail(); return; }
      const change = ready && pending !== 0;
      if (change) current = 1 - current;
      const sheet = sheets[current];
      // Three r187's HTMLTexture uses an older upload API. ExternalTexture accepts the
      // native texture from this very WebGL context without a private renderer hook.
      renderer.resetState();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sheet.handle);
      if (sheet.width !== w || sheet.height !== h) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        sheet.width = w; sheet.height = h;
      }
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texElementSubImage2D(gl.TEXTURE_2D, 0, 0, 0, source);
      if (gl.getError() !== gl.NO_ERROR) { fail(); return; }
      gl.bindTexture(gl.TEXTURE_2D, null);
      renderer.resetState();
      uniforms.currentSheet.value = sheet.texture;
      if (change) {
        uniforms.previousSheet.value = sheets[1 - current].texture;
        uniforms.direction.value = pending;
        began = performance.now();
      } else if (!ready) uniforms.previousSheet.value = sheet.texture;
      pending = 0; ready = true;
      canvas.updateElementGeometry(source, { canvasTransform: new DOMMatrix() });
      render(performance.now());
      if (disposed) return;
      if (!stage.hasAttribute("data-three-active")) {
        clearTimeout(timer);
        stage.setAttribute("data-three-active", "");
        canvas.style.background = "";
      }
    } catch { fail(); }
  }, options);
  const dispose = () => {
    disposed = true;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    listeners.abort();
    observer.disconnect();
    stage.removeAttribute("data-three-active");
    if (source.parentElement === canvas) stage.moveBefore(source, canvas);
    if (drawable === null) source.removeAttribute("drawable"); else source.setAttribute("drawable", drawable);
    canvas.remove();
    geometry.dispose();
    material.dispose();
    for (const sheet of sheets) { sheet.texture.dispose(); gl.deleteTexture(sheet.handle); }
    renderer.dispose();
    renderer.forceContextLoss();
  };
  try {
    stage.insertBefore(canvas, source);
    source.setAttribute("drawable", "");
    canvas.moveBefore(source, null);
    observer.observe(stage);
    resize();
    canvas.requestPaint();
  } catch (error) { dispose(); throw error; }
  return { dispose, change(direction: number) { pending = direction < 0 ? -1 : 1; canvas.requestPaint(); } };
}

export function mountPoster(stage: HTMLElement, source: HTMLElement): () => void {
  const poster = stage.closest<HTMLElement>(".poster") ?? stage;
  if (source.parentElement !== stage || !("getElementImageDefaultSize" in HTMLCanvasElement.prototype) ||
      !("requestPaint" in HTMLCanvasElement.prototype) || !("updateElementGeometry" in HTMLCanvasElement.prototype) ||
      !("moveBefore" in Element.prototype) || typeof WebGL2RenderingContext === "undefined" ||
      !("texElementSubImage2D" in WebGL2RenderingContext.prototype)) return () => {};
  const quiet = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active), print");
  const events = new AbortController();
  const options = { signal: events.signal };
  let visible = false, failed = false;
  let view: ReturnType<typeof openPoster> | undefined;
  function close() { view?.dispose(); view = undefined; }
  function fail() {
    if (failed) return;
    failed = true;
    // A paint callback still owns the element snapshot and its WebGL context this frame.
    setTimeout(close, 0);
  }
  function sync() {
    const image = source.querySelector("img");
    if (!visible || document.hidden || quiet.matches || !image?.complete || !image.naturalWidth) { close(); return; }
    if (view || failed) return;
    try { view = openPoster(stage, source, poster, fail); } catch { fail(); }
  }
  const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); });
  observer.observe(stage);
  quiet.addEventListener("change", sync, options);
  document.addEventListener("visibilitychange", sync, options);
  window.addEventListener("beforeprint", close, options);
  window.addEventListener("afterprint", sync, options);
  source.addEventListener("load", sync, { ...options, capture: true });
  source.addEventListener("error", close, { ...options, capture: true });
  stage.addEventListener("poster:change", e => {
    const previous = view;
    sync();
    if (view && view === previous) view.change((e as CustomEvent).detail?.direction);
  }, options);
  return () => { events.abort(); observer.disconnect(); close(); };
}
