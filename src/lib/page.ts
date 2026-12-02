let page = new AbortController();

document.addEventListener("astro:before-swap", () => {
  page.abort();
  page = new AbortController();
});

/** Mount immediately on first import and again when the router replaces the page. */
export function onPage(mount: (signal: AbortSignal) => void) {
  document.addEventListener("astro:after-swap", () => mount(page.signal));
  mount(page.signal);
}
