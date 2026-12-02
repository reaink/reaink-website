interface InkFrame { time: number; delta: number }
interface Letter { span: HTMLSpanElement; center: number }

function prepareLetters(title: HTMLElement): Letter[] {
  const bounds = title.getBoundingClientRect();
  if (!bounds.width) return [];
  const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
  const text: Text[] = [];
  while (walker.nextNode()) text.push(walker.currentNode as Text);
  const segmenter = typeof Intl.Segmenter === "function" ? new Intl.Segmenter() : undefined;
  const range = document.createRange();
  const letters: Letter[] = [];
  const replacements = text.map(node => {
    const pieces = segmenter
      ? Array.from(segmenter.segment(node.data), part => part.segment)
      : Array.from(node.data);
    let start = 0;
    const fragment = document.createDocumentFragment();
    for (const piece of pieces) {
      range.setStart(node, start);
      start += piece.length;
      range.setEnd(node, start);
      const rect = range.getBoundingClientRect();
      const span = document.createElement("span");
      span.dataset.inkLetter = "";
      span.setAttribute("aria-hidden", "true");
      span.textContent = piece;
      fragment.append(span);
      letters.push({ span, center: (rect.left + rect.width / 2 - bounds.left) / bounds.width });
    }
    return { node, fragment };
  });
  // Preserve the heading's accessible name as one word; the visible glyphs remain selectable.
  if (!title.hasAttribute("aria-label")) title.setAttribute("aria-label", title.textContent ?? "");
  for (const { node, fragment } of replacements) node.replaceWith(fragment);
  return letters;
}

export function watchMagneticTitle(host: HTMLElement, content: HTMLElement, signal: AbortSignal, repaint?: () => void) {
  if (!host.hasAttribute("data-magnetic-title")) return;
  const title = content.querySelector<HTMLElement>("[data-magnetic-ink]");
  if (!title) return;
  const quiet = matchMedia("(prefers-reduced-motion: reduce), (forced-colors: active), print");
  let letters: Letter[] = [];
  let x = 0.5, y = 0.5, goalX = x, goalY = y;
  let force = 0, goalForce = 0, touchTime = 0, amplitude = 0;

  function aim(event: PointerEvent, pressure: number) {
    if (!event.isPrimary || quiet.matches) return;
    const box = title!.getBoundingClientRect();
    if (!box.width || !box.height) return;
    goalX = (event.clientX - box.left) / box.width;
    goalY = (event.clientY - box.top) / box.height;
    if (Math.abs(force) < .015 && !goalForce) { x = goalX; y = goalY; }
    goalForce = pressure;
    touchTime = event.pointerType === "touch" ? .21 : 0;
  }
  title.addEventListener("pointermove", event => {
    if (event.pointerType !== "touch") aim(event, event.buttons & 1 ? -.9 : 1);
  });
  title.addEventListener("pointerdown", event => { if (event.button === 0) aim(event, -.9); });
  title.addEventListener("pointerup", event => {
    if (event.pointerType !== "touch" && event.button === 0) aim(event, .75);
  });
  title.addEventListener("pointerleave", () => { if (!touchTime) goalForce = 0; });
  title.addEventListener("pointercancel", () => { touchTime = goalForce = 0; });

  function rest() {
    amplitude = touchTime = force = goalForce = 0;
    for (const { span } of letters) span.style.removeProperty("transform");
    repaint?.();
  }
  host.addEventListener("ink:rest", rest);
  quiet.addEventListener("change", () => { if (quiet.matches) rest(); }, { signal });
  host.addEventListener("ink:frame", event => {
    if (quiet.matches) return;
    const { time, delta } = (event as CustomEvent<InkFrame>).detail;
    if (!Number.isFinite(time) || !Number.isFinite(delta)) return;
    if (!letters.length) letters = prepareLetters(title);
    const dt = Math.max(0, Math.min(.08, delta));
    if (touchTime > 0) {
      touchTime = Math.max(0, touchTime - dt);
      if (touchTime === 0) goalForce = 0;
    }
    const positionMix = 1 - Math.exp(-9 * dt), forceMix = 1 - Math.exp(-6.8 * dt);
    x += (goalX - x) * positionMix;
    y += (goalY - y) * positionMix;
    force += (goalForce - force) * forceMix;
    amplitude += (1 - amplitude) * (1 - Math.exp(-4 * dt));

    for (const { span, center } of letters) {
      const phase = time * 1.48 - center * 5.1;
      const dx = x - center;
      const influence = force * Math.exp(-26 * dx * dx);
      const sway = amplitude * (.030 * Math.sin(phase) + .007 * Math.sin(phase * 1.63 + .7));
      const shiftX = dx * .88 * influence;
      const shiftY = sway + (y - .57) * .19 * influence - .014 * influence;
      const tilt = amplitude * 1.4 * Math.cos(phase) - 11 * dx * influence;
      span.style.transform = `translate(${shiftX.toFixed(4)}em,${shiftY.toFixed(4)}em) rotate(${tilt.toFixed(2)}deg) scaleY(${(1 + .046 * influence).toFixed(3)})`;
    }
    repaint?.();
  });
}
