export function watchGalleryPrint(stage: HTMLElement, source: HTMLElement) {
  let wantsCover = false;
  let dispose: (() => void) | undefined;

  function close() {
    wantsCover = false;
    dispose?.();
    dispose = undefined;
  }

  function show(isCover: boolean, direction = 1) {
    if (!isCover) { close(); return; }
    if (dispose) {
      stage.dispatchEvent(new CustomEvent("poster:change", { detail: { direction } }));
      return;
    }
    if (!matchMedia("(prefers-reduced-motion: no-preference) and (forced-colors: none)").matches ||
        typeof WebGL2RenderingContext === "undefined" || !("texElementSubImage2D" in WebGL2RenderingContext.prototype) ||
        !("requestPaint" in HTMLCanvasElement.prototype)) return;
    wantsCover = true;
    import("./three-poster").then(({ mountPoster }) => {
      if (wantsCover && !dispose && stage.closest("dialog[open]")) dispose = mountPoster(stage, source);
    }).catch(() => { /* The native image stays available if the renderer cannot load. */ });
  }

  return { show, close };
}
