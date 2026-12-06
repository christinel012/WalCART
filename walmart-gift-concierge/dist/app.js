import "./data.js";
import { giftKey, partitionGiftCandidates, recipientKey, suggestBundles } from "./gift-logic.mjs";

const state = {
  step: 1,
  results: [],
  selectedProduct: null,
  tone: "warm",
  pendingSearch: null,
  lastPreferences: null,
  lastCatalog: null,
  lastError: null,
  styleRecipient: ""
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const preferenceStorage = "giftConciergePreferences";
const historyStorage = "giftConciergeHistory";

function switchView(target) {
  $$(".view").forEach((view) => view.classList.toggle("active", view.id === target));
  $$(".nav-link").forEach((button) => button.classList.toggle("active", button.dataset.target === target));
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showStep(step) {
  state.pendingSearch?.abort();
  state.step = step;
  $$(".step-panel").forEach((panel) => panel.classList.toggle("active", Number(panel.dataset.step) === step));
  $("#results").classList.remove("active");
  const labels = [
    "Who are you shopping for?",
    "What needs to fit?",
    "What should we remember?"
  ];
  $("#progress-label").textContent = `Step ${step} of 3`;
  $("#progress-name").textContent = labels[step - 1];
  $("#progress-fill").style.width = `${(step / 3) * 100}%`;
  $(".experience-shell").scrollIntoView({ behavior: "smooth", block: "start" });
}

function selectedInterests() {
  return $$("input[name='interest']:checked").map((input) => input.value);
}

function readPreferences() {
  const name = $("#recipient-name").value.trim();
  const relationship = $("#relationship").value;
  return {
    name: name || "your recipient",
    relationship,
    recipientKey: recipientKey(name, relationship),
    interests: selectedInterests(),
    budget: Number($("#budget").value),
    zip: $("#zip").value.trim(),
    neededBy: $("#needed-by").value,
    occasion: $("#occasion").value,
    occasionDate: $("#occasion-date").value,
    intent: $("#intent").value,
    age: $("#age-group").value,
    bundleCount: Number($("#bundle-count").value),
    priority: $("input[name='priority']:checked").value
  };
}

function scoreProduct(product, prefs) {
  const matches = product.tags.filter((tag) => prefs.interests.includes(tag)).length;
  const fitScore = matches ? Math.min(100, 62 + matches * 19) : 28;
  const budgetHeadroom = Math.max(0, prefs.budget - product.price);
  const budgetScore = product.price <= prefs.budget
    ? Math.min(100, 72 + (budgetHeadroom / prefs.budget) * 28)
    : Math.max(0, 50 - ((product.price - prefs.budget) / prefs.budget) * 100);
  const reviewConfidence = Math.min(1, Math.log10(1 + (product.reviews || 0)) / 2);
  const ratingScore = product.rating ? 75 + (product.rating * 20 - 75) * reviewConfidence : 75;
  const valueScore = Math.round(budgetScore * 0.65 + ratingScore * 0.35);

  const weights = {
    meaning: { fit: 0.48, trend: 0.22, value: 0.18, delivery: 0.12 },
    value: { fit: 0.32, trend: 0.18, value: 0.35, delivery: 0.15 },
    speed: { fit: 0.32, trend: 0.18, value: 0.18, delivery: 0.32 }
  }[prefs.priority === "meaning" && prefs.intent === "practical" ? "value" : prefs.priority];

  const factors = [
    [fitScore, weights.fit], [product.trendScore, weights.trend],
    [valueScore, weights.value], [product.deliveryScore, weights.delivery]
  ].filter(([score]) => score != null);
  const weightedTotal = factors.reduce((sum, [score, weight]) => sum + score * weight, 0);
  const usedWeights = factors.reduce((sum, [, weight]) => sum + weight, 0);
  const score = Math.round(weightedTotal / usedWeights);

  return { ...product, score, fitScore, valueScore, inBudget: product.price <= prefs.budget };
}

function productArt(product) {
  const art = {
    frame: '<div class="frame-art"><span></span><i></i><b></b></div>',
    speaker: '<div class="speaker-art"><span></span><i></i><b></b></div>',
    blocks: '<div class="blocks-art"><span></span><i></i><b></b><em></em></div>',
    coffee: '<div class="coffee-art"><span></span><i></i><b></b></div>',
    spa: '<div class="spa-art"><span></span><i></i><b></b></div>',
    giftcard: '<div class="card-art"><span></span><i></i><b></b></div>',
    meal: '<div class="meal-art"><span></span><i></i><b></b></div>'
  };
  return art[product.art];
}

function scoreBreakdown(product) {
  const rows = [
    ["Fit", product.fitScore], ["Trend", product.trendScore],
    ["Value", product.valueScore], ["Delivery", product.deliveryScore]
  ].filter(([, score]) => score != null).map(([label, score]) => `
    <span class="score-${label.toLowerCase()}" style="--value:${score}%"><i></i><small>${label} ${score}</small></span>`);
  return `<div class="score-breakdown" aria-label="Score breakdown">${rows.join("")}</div>`;
}

function escapeHtml(value) {
  const escapes = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value).replace(/[&<>"']/g, character => escapes[character]);
}

function liveProduct(item) {
  const availability = {
    local: item.priceLocalized ? "Local price and availability checked" : "Local availability checked · online price shown",
    online: "Available online · check your ZIP at Walmart",
    "search-in-stock": "Listed in stock · check local availability",
    unknown: "Check availability at Walmart"
  };
  const matchLabels = item.tags.map(tag => ({
    music: "music", gaming: "movies and gaming", sports: "sports", memories: "family memories",
    coffee: "coffee and treats", wellness: "wellness", food: "food and dining", flexible: "choosing their own gift"
  })[tag]).filter(Boolean);
  return {
    ...item,
    shortName: item.name,
    color: "sky",
    art: "giftcard",
    trendScore: null,
    deliveryScore: item.twoDayShipping ? 85 : null,
    delivery: availability[item.availability],
    reason: `Found in the search for ${matchLabels.join(" and ")}.${item.twoDayShipping ? " Listing mentions two-day shipping." : ""}`
  };
}

async function loadCatalog(prefs, signal, fresh) {
  const params = new URLSearchParams({
    interests: prefs.interests.join(","), zip: prefs.zip, budget: prefs.budget,
    occasion: prefs.occasion, age: prefs.age, intent: prefs.intent, fresh: fresh ? "1" : "0"
  });
  const response = await fetch(`/api/concierge/gifts?${params}`, { cache: "no-store", signal: AbortSignal.any([signal, AbortSignal.timeout(16000)]) });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.code ?? "CATALOG_UNAVAILABLE");
  }
  const catalog = await response.json();
  if (!["walmart-io", "serpapi-walmart"].includes(catalog.source) || !Array.isArray(catalog.products)) {
    throw new Error("CATALOG_UNAVAILABLE");
  }
  return catalog;
}

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const formatPrice = (price) => currency.format(price);

function renderBundles(products, prefs) {
  $("#bundles").hidden = prefs.bundleCount < 2;
  const bundles = suggestBundles(products, { ...prefs, count: prefs.bundleCount });
  $("#bundle-summary").textContent = bundles.length
    ? "These are separate listings. Totals exclude taxes and shipping."
    : prefs.bundleCount > 1 ? `No ${prefs.bundleCount}-item bundle fits ${formatPrice(prefs.budget)}. Try fewer items or a higher budget.` : "";
  $("#bundle-cards").innerHTML = bundles.map(bundle => `
    <article class="bundle-card">
      <h4>${bundle.items.length} gifts · ${formatPrice(bundle.totalCents / 100)} subtotal</h4>
      <ul>${bundle.items.map(item => `
        <li><a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noreferrer">${escapeHtml(item.shortName)}</a>
          <span>${formatPrice(item.price)}</span></li>`).join("")}</ul>
    </article>`).join("");
}

function renderComparison(products) {
  $("#price-comparison").hidden = products.length < 2;
  $("#comparison-rows").innerHTML = `<ul>${[...products].sort((a, b) => a.price - b.price).slice(0, 8).map(item => `
    <li><a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noreferrer">${escapeHtml(item.shortName)}</a>
      <span>${formatPrice(item.price)}${item.wasPrice ? ` <del>${formatPrice(item.wasPrice)}</del>` : ""}</span></li>`).join("")}</ul>`;
}

function renderResults(prefs, catalog, error, keepMessage = false) {
  const products = catalog ? catalog.products.map(liveProduct) : window.GIFT_PRODUCTS;
  const history = loadHistory();
  const inBudget = products.map(product => scoreProduct(product, prefs)).filter(product => product.inBudget);
  const { eligible, excluded } = partitionGiftCandidates(inBudget, history, prefs.recipientKey);
  eligible.sort((a, b) => b.score - a.score || Number(a.sponsored === true) - Number(b.sponsored === true) || a.price - b.price);
  const selected = keepMessage && state.selectedProduct
    ? eligible.find(product => product.id === state.selectedProduct.id)
    : null;
  state.results = eligible.slice(0, 6);
  state.selectedProduct = selected || state.results[0] || null;

  $("#results-title").textContent = `Best matches for ${prefs.name}`;
  const budgetSummary = state.results.length
    ? `Showing ${state.results.length} of ${eligible.length} options within $${prefs.budget}.`
    : `No matching items within $${prefs.budget}. Edit your answers to widen the search.`;
  const checkedAt = catalog?.checkedAt ? new Date(catalog.checkedAt).toLocaleString() : null;
  const source = catalog?.source === "serpapi-walmart" ? "SerpApi Walmart Search" : "Walmart I/O";
  const sourceSummary = catalog
    ? `${source}.${checkedAt ? ` Oldest result captured ${checkedAt}.` : ""}${catalog.localized ? ` Local offers checked for ZIP ${prefs.zip} where available.` : " Check local stock at Walmart."}${catalog.partial ? " Some interests could not be searched." : ""} Confirm arrival dates at checkout.`
    : `${error === "SERPAPI_RATE_LIMITED" ? "Search quota reached." : "Live search is unavailable."} Showing the December 3, 2026 demo snapshot. Check current prices and availability at Walmart.`;
  $("#results-summary").textContent = `${budgetSummary} ${sourceSummary}`;
  const summary = $("#memory-summary");
  summary.hidden = excluded.length === 0;
  summary.textContent = excluded.length
    ? `Skipped ${excluded.length} ${excluded.length === 1 ? "gift" : "gifts"} marked as purchased for ${prefs.name}. See Gift history to review.`
    : "";
  $(".message-studio").hidden = !state.results.length;
  $("#gift-reminder").hidden = !prefs.occasionDate;
  renderBundles(eligible, prefs);
  renderComparison(eligible);

  const saved = new Set(history.filter(entry => entry.recipient === prefs.recipientKey && entry.status === "saved")
    .map(entry => entry.product));
  $("#result-cards").innerHTML = state.results.map((product, index) => `
    <article class="product-card ${index === 0 ? "top-match" : ""}">
      <div class="product-visual ${product.color}">
        ${index === 0 ? '<span class="match-label">Top match</span>' : ""}
        ${product.thumbnail ? `<img class="product-thumbnail" src="${escapeHtml(product.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : productArt(product)}
        <div class="match-score"><strong>${product.score}</strong><small>match</small></div>
      </div>
      <div class="product-copy">
        <p class="product-meta">${escapeHtml(product.delivery)}</p>
        <h3>${escapeHtml(product.shortName)}</h3>
        <div class="price-row">
          <div><strong>${formatPrice(product.price)}</strong>
            ${product.wasPrice ? `<del title="Retailer-listed prior price">${formatPrice(product.wasPrice)}</del>` : ""}</div>
          ${product.rating ? `<span>${product.rating} ★${product.reviews == null ? "" : ` (${product.reviews.toLocaleString()})`}</span>` : ""}
        </div>
        ${product.seller || product.sponsored ? `<p class="seller-label">${product.seller ? `Sold by ${escapeHtml(product.seller)}` : ""}${product.sponsored ? " · Sponsored listing" : ""}</p>` : ""}
        <p class="reason">${escapeHtml(product.reason)}</p>
        ${scoreBreakdown(product)}
        <div class="card-actions">
          <a href="${escapeHtml(product.sourceUrl)}" target="_blank" rel="noreferrer" class="product-link">View at Walmart</a>
          <button type="button" class="message-link" data-product="${escapeHtml(product.id)}">Use in message</button>
        </div>
        ${prefs.recipientKey ? `<div class="memory-actions" data-memory-product="${escapeHtml(product.id)}">
          <button type="button" class="message-link" data-memory-action="saved" aria-pressed="${saved.has(giftKey(product))}">Save gift</button>
          <button type="button" class="message-link" data-memory-action="purchased">Mark as purchased</button>
        </div>` : ""}
      </div>
    </article>`).join("");

  if (!selected) updateMessage();
}

function updateMessage() {
  const prefs = state.lastPreferences ?? readPreferences();
  const product = state.selectedProduct || state.results[0];
  if (!product) return;
  const opening = {
    birthday: "Happy birthday",
    holiday: "Happy holidays",
    "thank-you": "Thank you"
  }[prefs.occasion];
  const greeting = opening ? `${opening}, ${prefs.name}!` : `Hi ${prefs.name}!`;
  const thought = prefs.intent === "practical" ? "I hope this makes an everyday moment a little easier."
    : prefs.intent === "sharing" ? "I thought this would be fun to share." : "I picked this with you in mind.";
  const gift = product.shortName.split(/,| – | - /)[0].slice(0, 65).trim();
  const messages = {
    warm: `${greeting} I thought the ${gift} would suit you. ${thought}`,
    playful: `${greeting} I saw this and knew it belonged with you. Consider this your excuse to treat yourself today!`,
    short: `${greeting} Saw this and thought of you. Hope you love it!`
  };
  $("#gift-message").value = messages[state.tone];
}

function loadPreferences() {
  try {
    return JSON.parse(localStorage.getItem(preferenceStorage)) || {};
  } catch {
    return {};
  }
}

function applyStyle(style) {
  if (!style) return;
  $("#budget").value = style.budget;
  $("#budget-output").value = `$${$("#budget").value}`;
  const priority = $$("input[name='priority']").find(option => option.value === style.priority);
  if (priority) priority.checked = true;
  if ([1, 2, 3].includes(style.bundleCount)) $("#bundle-count").value = style.bundleCount;
}

function restoreRecipientStyle(prefs) {
  if (prefs.recipientKey === state.styleRecipient) return;
  state.styleRecipient = prefs.recipientKey;
  const saved = loadPreferences();
  const profile = saved.recipientStyles?.[prefs.recipientKey];
  applyStyle(profile?.style ?? saved.style);
  const note = $("#remembered-style");
  note.hidden = !profile;
  note.textContent = profile ? `Using the last shopping style saved for ${prefs.name}. You can change it here.` : "";
}

function savePreferences() {
  const payload = {};
  const prefs = readPreferences();
  const recipientStyles = { ...loadPreferences().recipientStyles };
  if ($("#remember-style").checked) {
    payload.style = { budget: prefs.budget, priority: prefs.priority, bundleCount: prefs.bundleCount };
  }
  if ($("#remember-recipient").checked && prefs.recipientKey) {
    payload.recipient = {
      name: prefs.name,
      relationship: prefs.relationship,
      interests: prefs.interests,
      occasion: prefs.occasion,
      occasionDate: prefs.occasionDate,
      age: prefs.age,
      intent: prefs.intent
    };
  }
  if (payload.style && payload.recipient) {
    recipientStyles[prefs.recipientKey] = { name: prefs.name, style: payload.style };
  } else {
    delete recipientStyles[prefs.recipientKey];
  }
  if (Object.keys(recipientStyles).length) payload.recipientStyles = recipientStyles;
  try {
    if (Object.keys(payload).length) localStorage.setItem(preferenceStorage, JSON.stringify(payload));
    else localStorage.removeItem(preferenceStorage);
  } catch { /* A blocked storage feature does not prevent gift search. */ }
  updateRememberedNames();
}

function restorePreferences() {
  try {
    const payload = loadPreferences();
    if (payload.style) {
      applyStyle(payload.style);
      $("#remember-style").checked = true;
    }
    if (payload.recipient) {
      $("#recipient-name").value = payload.recipient.name;
      $("#relationship").value = payload.recipient.relationship;
      if (Array.isArray(payload.recipient.interests)) {
        const interests = payload.recipient.interests.slice(0, 3);
        $$("input[name='interest']").forEach(input => { input.checked = interests.includes(input.value); });
      }
      for (const [id, value] of [
        ["occasion", payload.recipient.occasion], ["age-group", payload.recipient.age], ["intent", payload.recipient.intent]
      ]) {
        const select = $("#" + id);
        if ([...select.options].some(option => option.value === value)) select.value = value;
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(payload.recipient.occasionDate ?? "")) {
        $("#occasion-date").value = payload.recipient.occasionDate;
      }
      $("#remember-recipient").checked = true;
    }
  } catch { /* Older or unavailable storage does not prevent gift search. */ }
}

function loadHistory() {
  try {
    const entries = JSON.parse(localStorage.getItem(historyStorage));
    return Array.isArray(entries) ? entries.filter(entry =>
      typeof entry?.recipient === "string" && typeof entry.product === "string" &&
      typeof entry.name === "string" && typeof entry.title === "string" &&
      ["saved", "purchased"].includes(entry.status)) : [];
  } catch {
    return [];
  }
}

function writeHistory(entries, status) {
  try {
    if (entries.length) localStorage.setItem(historyStorage, JSON.stringify(entries));
    else localStorage.removeItem(historyStorage);
    updateRememberedNames();
    return true;
  } catch {
    status.textContent = "This browser could not update gift history.";
    return false;
  }
}

function updateRememberedNames() {
  const styles = Object.values(loadPreferences().recipientStyles ?? {});
  const names = new Set([...styles, ...loadHistory()].map(entry => entry.name));
  $("#remembered-names").replaceChildren(...[...names].map(name => {
    const option = document.createElement("option");
    option.value = name;
    return option;
  }));
}

function renderHistory(entries = loadHistory()) {
  $("#history-empty").hidden = entries.length > 0;
  $("#history-list").innerHTML = entries.map(entry => {
    const date = new Date(entry.date);
    const recorded = Number.isFinite(date.getTime()) ? ` · ${date.toLocaleDateString()}` : "";
    return `<li class="history-row" data-history-recipient="${escapeHtml(entry.recipient)}" data-history-product="${escapeHtml(entry.product)}">
      <div><strong>${escapeHtml(entry.title)}</strong>
      <span>${escapeHtml(entry.name)} · ${escapeHtml(entry.relationship)} · ${entry.status === "purchased" ? "Purchased" : "Saved"}${escapeHtml(recorded)}</span></div>
      ${entry.status === "saved" ? '<button type="button" class="message-link" data-history-buy>Mark as purchased</button>' : ""}
      <button type="button" class="message-link" data-history-remove>${entry.status === "purchased" ? "Undo purchase mark" : "Remove saved gift"}</button>
    </li>`;
  }).join("");
}

function rerenderMemoryResults() {
  if (state.lastPreferences && $("#results").classList.contains("active")) {
    renderResults(state.lastPreferences, state.lastCatalog, state.lastError, true);
  }
}

document.addEventListener("click", (event) => {
  const navTarget = event.target.closest("[data-target]");
  if (navTarget) switchView(navTarget.dataset.target);

  const next = event.target.closest("[data-next]");
  if (next) {
    if (state.step === 1 && (selectedInterests().length < 1 || selectedInterests().length > 3)) {
      $("#interest-error").textContent = "Choose one to three interests.";
      return;
    }
    $("#interest-error").textContent = "";
    if (state.step === 2 && $("#zip").value.trim() && !/^\d{5}$/.test($("#zip").value.trim())) {
      $("#zip").setCustomValidity("Enter a five-digit U.S. ZIP code.");
      $("#zip").reportValidity();
      return;
    }
    if (state.step === 1) restoreRecipientStyle(readPreferences());
    showStep(Number(next.dataset.next));
  }

  const back = event.target.closest("[data-back]");
  if (back) showStep(Number(back.dataset.back));

  const productButton = event.target.closest("[data-product]");
  if (productButton) {
    state.selectedProduct = state.results.find((product) => product.id === productButton.dataset.product);
    updateMessage();
    $(".message-studio").scrollIntoView({ behavior: "smooth", block: "center" });
  }
});

$("#result-cards").addEventListener("click", event => {
  const button = event.target.closest("[data-memory-action]");
  if (!button) return;
  const prefs = state.lastPreferences;
  const product = state.results.find(item => item.id === button.closest("[data-memory-product]").dataset.memoryProduct);
  if (!product || !prefs?.recipientKey) return;
  const key = giftKey(product);
  const history = loadHistory();
  const previous = history.find(entry => entry.recipient === prefs.recipientKey && entry.product === key);
  if (previous?.status === "purchased") {
    rerenderMemoryResults();
    return;
  }
  const next = history.filter(entry => entry !== previous);
  const action = button.dataset.memoryAction;
  const removing = action === "saved" && previous?.status === "saved";
  if (!removing) next.unshift({
    recipient: prefs.recipientKey, name: prefs.name, relationship: prefs.relationship,
    product: key, title: product.name || product.shortName, status: action, date: new Date().toISOString()
  });
  const status = $("#memory-status");
  if (!writeHistory(next, status)) return;
  if (action === "purchased") {
    rerenderMemoryResults();
    $("#results-title").focus();
  } else {
    button.setAttribute("aria-pressed", String(!removing));
  }
  status.textContent = action === "purchased" ? `Purchase recorded for ${prefs.name}.`
    : removing ? "Removed from saved gifts." : `Gift saved for ${prefs.name}.`;
});

$("#open-history").addEventListener("click", () => {
  $("#history-status").textContent = "";
  renderHistory();
  $("#history-dialog").showModal();
});

$("#history-list").addEventListener("click", event => {
  const button = event.target.closest("[data-history-buy], [data-history-remove]");
  if (!button) return;
  const marking = button.hasAttribute("data-history-buy");
  const { historyRecipient, historyProduct } = button.closest(".history-row").dataset;
  const entries = loadHistory();
  const index = entries.findIndex(entry => entry.recipient === historyRecipient && entry.product === historyProduct);
  const entry = entries[index];
  if (!entry) {
    renderHistory(entries);
    return;
  }
  entries.splice(index, 1);
  if (marking) entries.unshift({ ...entry, status: "purchased", date: new Date().toISOString() });
  const status = $("#history-status");
  if (!writeHistory(entries, status)) return;
  renderHistory(entries);
  rerenderMemoryResults();
  $("#history-title").focus();
  status.textContent = marking ? `Purchase recorded for ${entry.name}.` : "Record removed.";
});

$("#budget").addEventListener("input", (event) => {
  $("#budget-output").value = `$${event.target.value}`;
});

$("#zip").addEventListener("input", event => event.target.setCustomValidity(""));

async function runSearch(prefs, fresh = false) {
  if (state.pendingSearch) return;
  const controller = new AbortController();
  state.pendingSearch = controller;
  const submit = $("#gift-form button[type='submit']");
  const refresh = $("#refresh-prices");
  refresh.disabled = true;
  submit.disabled = true;
  submit.textContent = "Checking Walmart…";
  refresh.textContent = "Checking Walmart…";
  if (!fresh) savePreferences();
  let catalog = null;
  let error = null;
  try {
    catalog = await loadCatalog(prefs, controller.signal, fresh);
  } catch (failure) {
    error = failure.message;
  }
  finally {
    state.pendingSearch = null;
    submit.disabled = false;
    submit.textContent = "Find gifts";
    refresh.disabled = false;
    refresh.textContent = "Refresh prices";
  }
  if (controller.signal.aborted) return;
  state.lastPreferences = prefs;
  state.lastCatalog = catalog;
  state.lastError = error;
  $("#memory-status").textContent = "";
  renderResults(prefs, catalog, error);
  $$(".step-panel").forEach((panel) => panel.classList.remove("active"));
  $("#results").classList.add("active");
  $("#progress-label").textContent = "Recommendations ready";
  $("#progress-name").textContent = catalog ? "Ranked by recipient fit and value" : "Demo snapshot";
  $("#progress-fill").style.width = "100%";
  $("#results").scrollIntoView({ behavior: "smooth", block: "start" });
}

$("#gift-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (state.step === 3) runSearch(readPreferences());
});

$("#edit-search").addEventListener("click", () => showStep(1));
$("#refresh-prices").addEventListener("click", () => {
  if (state.lastPreferences) runSearch(state.lastPreferences, true);
});

$$('.tone-button').forEach((button) => button.addEventListener("click", () => {
  state.tone = button.dataset.tone;
  $$(".tone-button").forEach(candidate => {
    candidate.classList.toggle("active", candidate === button);
    candidate.setAttribute("aria-pressed", String(candidate === button));
  });
  updateMessage();
}));

$("#copy-message").addEventListener("click", async () => {
  const button = $("#copy-message");
  try {
    await navigator.clipboard.writeText($("#gift-message").value);
    button.textContent = "Copied";
    setTimeout(() => { button.textContent = "Copy message"; }, 1400);
  } catch {
    const message = $("#gift-message");
    message.focus();
    message.select();
    button.textContent = "Select and copy";
  }
});

$("#download-reminder").addEventListener("click", () => {
  const date = state.lastPreferences?.occasionDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) return;
  const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const calendar = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//WalCART//Gift Concierge//EN",
    "BEGIN:VEVENT", `UID:${crypto.randomUUID()}@walcart`, `DTSTAMP:${now}`,
    `DTSTART;VALUE=DATE:${date.replaceAll("-", "")}`, "SUMMARY:Gift occasion",
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P7D",
    "DESCRIPTION:Choose a gift for your upcoming occasion.", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", ""
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([calendar], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "gift-reminder.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

$("#show-sources").addEventListener("click", () => $("#sources-dialog").showModal());

$("#clear-memory").addEventListener("click", () => {
  try {
    localStorage.removeItem(preferenceStorage);
    localStorage.removeItem(historyStorage);
  } catch {
    $("#clear-memory").textContent = "Could not clear saved data";
    return;
  }
  $("#remember-style").checked = false;
  $("#remember-recipient").checked = false;
  updateRememberedNames();
  rerenderMemoryResults();
  $("#memory-status").textContent = "";
  $("#clear-memory").textContent = "Preferences and gift history cleared";
  setTimeout(() => { $("#clear-memory").textContent = "Clear saved preferences and gift history"; }, 1400);
});

restorePreferences();
restoreRecipientStyle(readPreferences());
updateRememberedNames();
showStep(1);
