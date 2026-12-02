import { watchGalleryPrint } from "@/lib/gallery-print";

interface Picture {
  url: string;
  title: string;
  alt: string;
  article?: string;
  cover: boolean;
}

export function mountArticleGallery(dialog: HTMLDialogElement, signal: AbortSignal) {
  if (typeof dialog.showModal !== "function") return;
  const root = document.querySelector<HTMLElement>(dialog.dataset.scope!);
  if (!root) return;
  const body = root.querySelector<HTMLElement>("#article-text");
  const pageTitle = root.querySelector("h1")?.textContent?.trim() || "";
  const stage = dialog.querySelector<HTMLElement>("[data-gallery-stage]")!;
  const source = dialog.querySelector<HTMLElement>("[data-gallery-source]")!;
  const title = dialog.querySelector<HTMLElement>("[data-gallery-title]")!;
  const description = dialog.querySelector<HTMLElement>("[data-gallery-description]")!;
  const count = dialog.querySelector<HTMLElement>("[data-gallery-count]")!;
  const status = dialog.querySelector<HTMLElement>("[data-gallery-status]")!;
  const pager = dialog.querySelector<HTMLElement>("[data-gallery-pager]")!;
  const read = dialog.querySelector<HTMLAnchorElement>("[data-gallery-read]")!;
  const print = watchGalleryPrint(stage, source);
  const fallback = new WeakMap<HTMLImageElement, HTMLElement>();
  const pending = new Map<string, Promise<HTMLImageElement>>();
  const quiet = matchMedia("(prefers-reduced-motion: reduce)");
  let items: Picture[] = [], index = 0, version = 0;
  let animation: Animation | undefined;

  function labelTrigger(link: HTMLAnchorElement) {
    link.setAttribute("aria-haspopup", "dialog");
    link.setAttribute("aria-controls", dialog.id);
  }
  root.querySelectorAll<HTMLAnchorElement>("a[data-article-cover]").forEach(labelTrigger);

  function awaitingViewportImage(image: HTMLImageElement) {
    const picture = image.parentElement;
    return picture?.hasAttribute("data-viewport-image") &&
      (!image.complete || picture.querySelector("source") || (image.currentSrc.startsWith("data:") && image.currentSrc !== image.src));
  }

  function prepare(image: HTMLImageElement) {
    if (!body?.contains(image) || !image.complete || awaitingViewportImage(image)) return;
    const visual = image.closest("picture") ?? image;
    if (!image.naturalWidth) {
      if (fallback.has(image) || !(image.currentSrc || image.getAttribute("src"))) return;
      const generated = image.closest("a[data-gallery-inline]");
      if (generated) generated.replaceWith(...generated.childNodes);
      const note = document.createElement(visual.closest("a") ? "span" : "a");
      if (note instanceof HTMLAnchorElement) note.href = image.currentSrc || image.src;
      note.dataset.galleryUnavailable = "";
      note.textContent = "原图暂不可用";
      visual.setAttribute("data-gallery-broken", "");
      visual.after(note);
      fallback.set(image, note);
      return;
    }
    if (fallback.has(image)) {
      fallback.get(image)!.remove();
      fallback.delete(image);
      visual.removeAttribute("data-gallery-broken");
    }
    const existing = image.closest<HTMLAnchorElement>("a[data-gallery-inline]");
    if (existing) { existing.href = image.currentSrc || image.src; return; }
    if (image.closest("a, button, [role=button]")) return;
    const link = document.createElement("a");
    link.href = image.currentSrc || image.src;
    link.dataset.galleryInline = "";
    link.setAttribute("aria-label", image.alt ? `查看大图：${image.alt}` : "查看大图");
    labelTrigger(link);
    visual.before(link);
    link.append(visual);
  }
  body?.querySelectorAll("img").forEach(prepare);
  body?.addEventListener("load", e => { if (e.target instanceof HTMLImageElement) prepare(e.target); }, true);
  body?.addEventListener("error", e => { if (e.target instanceof HTMLImageElement) prepare(e.target); }, true);
  const images = new MutationObserver(records => {
    for (const record of records) for (const node of record.addedNodes) {
      if (node instanceof HTMLImageElement) prepare(node);
      else if (node instanceof Element) node.querySelectorAll("img").forEach(prepare);
    }
  });
  if (body) images.observe(body, { childList: true, subtree: true });

  function collect() {
    const entries = new Map<string, Picture>();
    const triggers = new Map<Element, string>();
    for (const el of root!.querySelectorAll<HTMLAnchorElement | HTMLImageElement>("a[data-article-cover], #article-text img")) {
      const cover = el instanceof HTMLAnchorElement;
      const img = cover ? el.querySelector("img") : el;
      const deferred = img && awaitingViewportImage(img);
      if (img && !deferred && (!img.complete || !img.naturalWidth)) continue;
      const link = cover ? el : img!.closest("a");
      const displayed = deferred ? img.src : img?.currentSrc || img?.src;
      const target = link?.getAttribute("href") ? link.href : "";
      // Preserve links to other pages, downloads, and links which also carry prose.
      const imageLink = link && !link.hasAttribute("download") && !link.textContent?.trim() &&
        (target === displayed || /\.(?:avif|webp|png|jpe?g|gif|svg)(?:[?#]|$)/i.test(target));
      const url = (cover || imageLink) && target ? target : displayed;
      if (!url) continue;
      const alt = el.dataset.imageAlt || img?.alt || "";
      const caption = img?.closest("figure")?.querySelector("figcaption")?.textContent?.trim();
      const label = el.dataset.imageTitle || caption || img?.title || (cover ? pageTitle : "") || alt;
      if (!entries.has(url)) entries.set(url, { url, title: label, alt, article: el.dataset.articleHref, cover });
      if (!deferred && link && (cover || imageLink || link.hasAttribute("data-gallery-inline"))) triggers.set(link, url);
    }
    return { pictures: [...entries.values()], triggers };
  }

  async function display(next: number, direction: number) {
    index = next;
    const item = items[index], ticket = ++version;
    const ordinal = new Intl.NumberFormat("en", { minimumIntegerDigits: 2 });
    const position = `${ordinal.format(index + 1)} / ${ordinal.format(items.length)}`;
    if (!source.firstChild) count.textContent = position;
    pager.hidden = items.length < 2;
    stage.setAttribute("aria-busy", "true");
    status.textContent = "正在载入图片…";
    status.hidden = false;
    let load = pending.get(item.url);
    if (!load) {
      const image = new Image();
      image.alt = item.alt;
      image.draggable = false;
      image.src = item.url;
      load = image.decode().then(() => image);
      pending.set(item.url, load);
    }
    try {
      const image = await load;
      if (ticket !== version || !dialog.open) return;
      if (!image.naturalWidth) throw new Error("Missing image");
      stage.style.setProperty("--image-aspect", `${image.naturalWidth} / ${image.naturalHeight}`);
      source.replaceChildren(image);
      count.textContent = position;
      title.textContent = item.title || `图片 ${index + 1}`;
      description.textContent = item.alt !== item.title ? item.alt : "";
      read.hidden = !item.article;
      if (item.article) read.href = item.article; else read.removeAttribute("href");
      status.hidden = true;
      stage.removeAttribute("aria-busy");
      print.show(item.cover, direction);
      animation?.cancel();
      if (!quiet.matches && !stage.hasAttribute("data-three-active") && typeof stage.animate === "function") {
        animation = stage.animate([
          { clipPath: "inset(5% 3%)", opacity: 0.76, transform: `translateX(${direction * 7}px) scale(.985)` },
          { clipPath: "inset(0)", opacity: 1, transform: "none" },
        ], { duration: 215, easing: "cubic-bezier(.2,.72,.25,1)" });
      }
    } catch {
      if (ticket !== version || !dialog.open) return;
      pending.delete(item.url);
      items.splice(index, 1);
      if (items.length) { void display((index + (direction < 0 ? -1 : 0) + items.length) % items.length, direction); return; }
      print.close();
      source.replaceChildren();
      title.textContent = item.title;
      status.textContent = "这张图片暂时无法载入。";
      description.textContent = count.textContent = "";
      read.hidden = pager.hidden = true;
      stage.removeAttribute("aria-busy");
    }
  }

  root.addEventListener("click", e => {
    if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || dialog.open) return;
    const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
    if (!link || link.hasAttribute("download") || (link.target && link.target !== "_self")) return;
    const { pictures, triggers } = collect();
    const selected = pictures.findIndex(item => item.url === triggers.get(link));
    if (selected < 0) return;
    e.preventDefault();
    // showModal restores the focused invoker on close, including Safari's unfocused tap links.
    link.focus({ preventScroll: true });
    items = pictures;
    dialog.showModal();
    void display(selected, 0);
  });
  function step(direction: number) {
    if (items.length > 1) void display((index + direction + items.length) % items.length, direction);
  }
  pager.addEventListener("click", event => {
    const button = event.target instanceof Element && event.target.closest<HTMLButtonElement>("button[data-gallery-step]");
    if (button) step(Number(button.dataset.galleryStep));
  });
  dialog.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || items.length < 2) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      step(event.key === "ArrowLeft" ? -1 : 1);
    }
  });
  let press: { x: number; y: number; id: number; tap: boolean } | undefined;
  stage.addEventListener("pointerdown", e => {
    press = e.isPrimary && e.button === 0 && (window.visualViewport?.scale ?? 1) <= 1.01
      ? { x: e.clientX, y: e.clientY, id: e.pointerId, tap: true } : undefined;
  });
  stage.addEventListener("pointermove", e => {
    if (press?.id === e.pointerId && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 8) press.tap = false;
  });
  stage.addEventListener("pointercancel", () => { press = undefined; });
  stage.addEventListener("pointerup", e => {
    if (press?.id !== e.pointerId) return;
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (Math.hypot(dx, dy) > 8) press.tap = false;
    if (e.pointerType === "touch" && Math.abs(dx) >= 42 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  });
  stage.addEventListener("click", e => {
    if (e.detail === 0 || press?.tap) dialog.close();
    press = undefined;
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    ++version;
    press = undefined;
    animation?.cancel();
    print.close();
    source.replaceChildren();
    pending.clear();
    items = [];
    title.textContent = description.textContent = status.textContent = count.textContent = "";
    read.hidden = status.hidden = pager.hidden = true;
    stage.removeAttribute("aria-busy");
  });
  signal.addEventListener("abort", () => {
    ++version;
    images.disconnect();
    animation?.cancel();
    print.close();
    pending.clear();
  }, { once: true });
}
