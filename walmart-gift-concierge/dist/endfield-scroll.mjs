export function styleProductScroller() {
  const viewport = document.querySelector("#result-scroll");
  const products = document.querySelector("#result-cards");
  const controls = document.querySelector(".scroller-controls");
  const output = document.querySelector("#result-scroll-range");
  const [previous, next] = controls.querySelectorAll("[data-scroll-products]");
  let frame;
  let visibleRange = "";

  function update() {
    const cards = [...products.children].filter(card => !card.hidden);
    const count = cards.length;
    const height = viewport.clientHeight;
    const maximum = viewport.scrollHeight - height;
    controls.hidden = !count || !height;
    if (controls.hidden) return;
    previous.disabled = viewport.scrollTop < 1;
    next.disabled = maximum - viewport.scrollTop < 1;
    const bounds = viewport.getBoundingClientRect();
    let first = 0;
    let last = 0;
    cards.forEach((item, index) => {
      const rect = item.getBoundingClientRect();
      if (rect.bottom <= bounds.top + 1 || rect.top >= bounds.bottom - 1) return;
      if (!first) first = index + 1;
      last = index + 1;
    });
    if (!first) return;
    const nextRange = [first, last, count].map(value => String(value).padStart(2, "0"));
    const display = `${nextRange[0]}–${nextRange[1]} / ${nextRange[2]}`;
    if (display !== visibleRange) {
      visibleRange = display;
      output.textContent = display;
    }
  }
  const queueUpdate = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(update);
  };
  const resize = new ResizeObserver(queueUpdate);
  resize.observe(viewport);
  resize.observe(products);
  new MutationObserver(queueUpdate).observe(products, {
    childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"]
  });
  viewport.addEventListener("scroll", queueUpdate, { passive: true });
  controls.addEventListener("click", event => {
    const control = event.target.closest("[data-scroll-products]");
    if (!control) return;
    viewport.scrollBy({
      top: Number(control.dataset.scrollProducts) * Math.max(1, viewport.clientHeight - 32),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"
    });
  });
}
