import { giftKey } from "./gift-logic.mjs";

const limit = 3;

export function createGiftComparison({ formatPrice, escapeHtml, onChange }) {
  const get = id => document.getElementById(id);
  const cards = get("result-cards");
  const section = get("price-comparison");
  const dock = get("comparison-dock");
  const dialog = get("comparison-dialog");
  const status = get("comparison-status");
  const openButtons = [get("open-comparison"), get("show-comparison")];
  const selected = new Map();
  let current = new Map();

  function renderSelection() {
    section.hidden = current.size < 2 && selected.size === 0;
    dock.hidden = selected.size === 0;
    get("comparison-selection-count").textContent = selected.size + " of " + limit + " selected";
    get("comparison-selection-names").textContent = [...selected.values()].map(({ product }) => product.shortName).join(" · ");
    for (const button of openButtons) button.disabled = selected.size < 2;
    for (const button of cards.querySelectorAll("[data-compare-product]")) {
      const pressed = selected.has(button.dataset.compareProduct);
      button.setAttribute("aria-pressed", String(pressed));
      button.textContent = pressed ? "Selected for comparison" : "Compare";
    }
    onChange();
  }

  function renderTable() {
    const entries = [...selected.values()];
    const prices = entries.map(({ product }) => product.price);
    const ratings = entries.map(({ product }) => product.rating).filter(Number.isFinite);
    const lowPrice = new Set(prices).size > 1 ? Math.min(...prices) : null;
    const highRating = new Set(ratings).size > 1 ? Math.max(...ratings) : null;
    const rows = [
      ["Price", ({ product }) => formatPrice(product.price), ({ product }) => product.price === lowPrice, "Lowest listed price"],
      ["Rating", ({ product }) => product.rating == null ? "Unavailable" : product.rating + " / 5"
        + (product.reviews == null ? "" : " (" + product.reviews.toLocaleString() + " reviews)"),
      ({ product }) => highRating !== null && product.rating === highRating, "Highest rating"],
      ["Availability", ({ product, live }) => live ? product.delivery ?? "Check at Walmart" : "Unverified · demo listing"],
      ["Match", ({ product }) => Math.round(product.score) + " / 100"],
      ["Why this gift", ({ product }) => product.reason]
    ];
    get("comparison-table-scroll").innerHTML = `<table class="comparison-table">
      <thead><tr><th scope="col">Details</th>${[...selected].map(([key, { product, live }]) => `
        <th scope="col"><a href="${escapeHtml(product.sourceUrl)}" target="_blank" rel="noreferrer">${escapeHtml(product.shortName)}</a>
        ${!current.has(key) ? '<small>Earlier results</small>' : ""}
        ${!live ? '<small>Demo snapshot</small>' : ""}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(([label, value, highlight, badge]) => `<tr>
        <th scope="row">${label}</th>${entries.map(entry => `
          <td>${escapeHtml(value(entry))}${highlight?.(entry) ? `<strong class="comparison-highlight">${badge}</strong>` : ""}</td>`).join("")}
        </tr>`).join("")}</tbody>
      </table>`;
  }

  cards.addEventListener("click", event => {
    const button = event.target.closest("[data-compare-product]");
    if (!button) return;
    const key = button.dataset.compareProduct;
    const entry = current.get(key);
    if (!entry) return;
    if (selected.has(key)) selected.delete(key);
    else if (selected.size < limit) selected.set(key, entry);
    else {
      status.textContent = "Compare up to three gifts. Remove one to add another.";
      get("comparison-selection-count").textContent = "Limit reached · 3 selected";
      return;
    }
    renderSelection();
    status.textContent = selected.size + " gifts selected for comparison.";
  });

  get("clear-comparison").addEventListener("click", () => {
    selected.clear();
    renderSelection();
    status.textContent = "Comparison cleared.";
    (section.hidden ? get("results-title") : section).focus({ preventScroll: true });
  });

  for (const button of openButtons) {
    button.addEventListener("click", () => {
      if (selected.size < 2) return;
      renderTable();
      dialog.showModal();
    });
  }

  return {
    setProducts(products, live, reset) {
      if (reset) selected.clear();
      current = new Map(products.map(product => [giftKey(product), { product, live }]));
      for (const key of selected.keys()) {
        if (current.has(key)) selected.set(key, current.get(key));
      }
      renderSelection();
    }
  };
}
