import "./data.js";
import { giftKey, matchesGiftNotes, partitionGiftCandidates, recipientKey, suggestBundles } from "./gift-logic.mjs";
import { interestOptions } from "./interest-options.mjs";
import { budgetLimits, bundleSizes, interestLabel, interestParts, interestsOverlap, isSupportedBudget } from "./questionnaire.mjs";
import { rankingDefaults, rankingScore, validRankSettings } from "./ranking-settings.mjs";
import { applyChatPatch, refinementDiff, refinePreferences, validatedChatOptions } from "./refinement.mjs";
import { matchesTrendKeyword, productTrend, researchWindow } from "./trends.mjs";
import { trendViewsFor } from "./trend-context.mjs";
import { renderResultTrends, selectResultTrend } from "./trend-map.mjs";
import { createGiftPlanner } from "./gift-planner.mjs";
import { giftScheduleStorageKey, isScheduleDate } from "./gift-schedule.mjs";
import { cardDesignsKey, createRecipientMemory, renameRecipientRecords } from "./recipient-memory.mjs";
import { createGiftComparison } from "./gift-comparison.mjs";
import { styleProductScroller } from "./endfield-scroll.mjs";

const state = {
  step: 1,
  results: [],
  bundles: [],
  giftDrafts: new Map(),
  confirmation: null,
  pendingSearch: null,
  pendingChat: null,
  recentChat: [],
  lastPreferences: null,
  lastCatalog: null,
  lastError: null,
  lastRefinement: null,
  trendFilter: null,
  trendMatches: new Map(),
  ranking: null,
  styleRecipient: "",
  savedAgeBand: ""
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const preferenceStorage = "giftConciergePreferences";
const historyStorage = "giftConciergeHistory";
const rankingStorage = "giftConciergeRanking";
const unnamedRecipient = "your recipient";
const planner = createGiftPlanner({
  showPlanner: () => switchView("planner"),
  onGiftPlansChange: planId => {
    if ($("#recipient-memory").classList.contains("active")) {
      recipientMemory.render(planId);
      if (planId) $("#recipient-memory-status").textContent = "Gift plan updated.";
    }
  }
});
const recipientMemory = createRecipientMemory({
  load: () => ({ plans: planner.readPlans().filter(plan => plan.giftPlan), preferences: loadPreferences(), history: loadHistory() }),
  formatPrice: price => formatPrice(price),
  relationshipLabel(relationship, key) {
    const value = memoryRelationship(relationship, key);
    return [...$("#relationship").options].find(option => option.value === value)?.textContent ?? "";
  },
  showCalendar: date => planner.showDate(date),
  openPlan: plan => planner.openEditor(plan),
  shopFor: startRecipientQuestionnaire,
  rename: renameMemoryRecipient
});
const drawer = $("#site-drawer");
const drawerButton = $("#open-site-drawer");

drawerButton.addEventListener("click", () => {
  drawer.showModal();
  drawerButton.setAttribute("aria-expanded", "true");
});
drawer.addEventListener("close", () => drawerButton.setAttribute("aria-expanded", "false"));
drawer.addEventListener("click", event => {
  if (event.target === drawer && event.clientX > drawer.getBoundingClientRect().right) drawer.close();
});

function switchView(target, scrollToTop = true) {
  if (target !== "concierge") stopDirectorySpotlight();
  $$(".view").forEach((view) => view.classList.toggle("active", view.id === target));
  const navTarget = target === "gift-confirmation" ? "concierge" : target;
  $$(".nav-link[data-target]").forEach((button) => {
    const active = button.dataset.target === navTarget;
    button.classList.toggle("active", active);
    if (active) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  });
  if (scrollToTop) window.scrollTo({ top: 0 });
  if (target === "method") {
    renderRankingControls();
    loadProviderSettings();
  }
  if (target === "planner") planner.render();
  if (target === "recipient-memory") {
    const hasResults = $("#results").classList.contains("active");
    $("#memory-return").textContent = hasResults ? "← Back to recommendations" : "← Find gifts";
    $("#recipient-memory-status").textContent = "";
    recipientMemory.collapse();
    recipientMemory.render();
  }
  queueDirectoryUpdate();
}

const directory = $("#result-directory");
const directoryEntries = [...directory.querySelectorAll("a")].map(link => ({
  link, section: document.getElementById(link.hash.slice(1))
}));
const directoryMotion = matchMedia("(prefers-reduced-motion: reduce)");
let directoryFrame;
let directoryArrivalFrame;
let directoryDestination;
let directorySpotlight;
let directoryCurrentSection;
let directoryScrollY = window.scrollY;
let scrollSpotlightTimer;

function stopDirectorySpotlight() {
  cancelAnimationFrame(directoryArrivalFrame);
  clearTimeout(scrollSpotlightTimer);
  directoryDestination = undefined;
  directorySpotlight?.cancel();
}

function queueDirectoryUpdate() {
  if (directoryFrame !== undefined || !$("#concierge").classList.contains("active")
    || !$("#results").classList.contains("active")) return;
  directoryFrame = requestAnimationFrame(() => {
    directoryFrame = undefined;
    const visible = directoryEntries.filter(({ link }) => !link.parentElement.hidden);
    const headerEdge = $(".site-header").getBoundingClientRect().bottom + 24;
    const scrollY = window.scrollY;
    const scrolled = scrollY !== directoryScrollY;
    directoryScrollY = scrollY;
    const nearBottom = scrollY > 0
      && window.innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    const readingEdge = nearBottom ? window.innerHeight - 32 : headerEdge;
    let current;
    for (const entry of visible) {
      if (entry.section.getBoundingClientRect().top <= readingEdge) current = entry;
    }
    const section = current?.section;
    if (section !== directoryCurrentSection) {
      directoryCurrentSection = section;
      clearTimeout(scrollSpotlightTimer);
      if (section && scrolled && !directoryDestination) {
        // If a fast scroll passes several headings, emphasize only the last one reached.
        scrollSpotlightTimer = setTimeout(() => {
          const bounds = section.getBoundingClientRect();
          const isVisible = bounds.bottom > headerEdge && bounds.top < window.innerHeight;
          const alreadyPlaying = directorySpotlight?.effect?.target === section
            && directorySpotlight.playState === "running";
          if (isVisible && !alreadyPlaying) playDirectorySpotlight(section);
        }, 110);
      }
    }
    const activeLink = directoryDestination || current?.link || visible[0]?.link;
    for (const { link } of directoryEntries) {
      if (link === activeLink) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    }
  });
}

function syncResultDirectory() {
  for (const { link, section } of directoryEntries) {
    link.parentElement.hidden = section.hidden
      || (section.id === "result-trends" && !$("#result-trends-empty").hidden);
  }
  queueDirectoryUpdate();
}

function playDirectorySpotlight(section) {
  directorySpotlight?.cancel();
  const reduced = directoryMotion.matches;
  const accent = getComputedStyle(section).getPropertyValue("--ef-accent-ink").trim();
  const outline = { outlineStyle: "solid", outlineWidth: "2px", outlineOffset: "4px" };
  const clear = { ...outline, outlineColor: "transparent" };
  const marked = { ...outline, outlineColor: accent };
  const keyframes = reduced
    ? [marked, marked]
    : [
      { ...clear, transform: "scale(1)", easing: "cubic-bezier(.16, 1, .3, 1)" },
      { ...marked, transform: "scale(1.04)", offset: .42, easing: "cubic-bezier(.4, 0, .2, 1)" },
      { ...clear, transform: "scale(1)" }
    ];
  directorySpotlight = section.animate(keyframes, { duration: reduced ? 740 : 900 });
}

function revealDirectorySection(link, section) {
  stopDirectorySpotlight();
  const reduced = directoryMotion.matches;
  const scrollMargin = parseFloat(getComputedStyle(section).scrollMarginTop);
  const deadline = performance.now() + 1400;
  const finish = () => {
    directoryDestination = undefined;
    directoryScrollY = window.scrollY;
    queueDirectoryUpdate();
  };
  const emphasize = () => {
    finish();
    playDirectorySpotlight(section);
  };
  function waitForSection(time) {
    const bounds = section.getBoundingClientRect();
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    const destination = Math.max(0, Math.min(maxScroll, window.scrollY + bounds.top - scrollMargin));
    if (!bounds.width || time >= deadline) finish();
    else if (Math.abs(window.scrollY - destination) <= 2) emphasize();
    else directoryArrivalFrame = requestAnimationFrame(waitForSection);
  }
  directoryDestination = link;
  queueDirectoryUpdate();
  section.scrollIntoView({ block: "start", behavior: reduced ? "instant" : "smooth" });
  if (reduced) emphasize();
  else directoryArrivalFrame = requestAnimationFrame(waitForSection);
}

function jumpToResultSection(id, section = document.getElementById(id), focusTarget = section) {
  const entry = directoryEntries.find(entry => entry.section.id === id);
  if (!entry) return;
  const { link, section: container } = entry;
  if (container instanceof HTMLDetailsElement) {
    container.open = true;
    if (focusTarget === container) focusTarget = container.querySelector("summary");
  }
  if (location.hash !== link.hash) history.pushState(null, "", link.hash);
  focusTarget.focus({ preventScroll: true });
  revealDirectorySection(link, section);
}

directory.addEventListener("click", event => {
  const link = event.target.closest("a");
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  jumpToResultSection(link.hash.slice(1));
});
window.addEventListener("scroll", queueDirectoryUpdate, { passive: true });
window.addEventListener("resize", queueDirectoryUpdate);
$("#results").addEventListener("toggle", queueDirectoryUpdate, true);

function updateProgress(step) {
  $$("[data-stage]").forEach((item) => {
    const stage = Number(item.dataset.stage);
    item.classList.toggle("complete", stage < step);
    if (stage === step) item.setAttribute("aria-current", "step");
    else item.removeAttribute("aria-current");
  });
  $("#progress-label").textContent = step > 3 ? "Recommendations ready" : `Step ${step} of 3`;
}

function showStep(step, moveFocus = true) {
  stopDirectorySpotlight();
  directoryCurrentSection = undefined;
  state.pendingSearch?.abort();
  state.pendingChat?.abort();
  state.step = step;
  $$(".step-panel").forEach((panel) => panel.classList.toggle("active", Number(panel.dataset.step) === step));
  $("#results").classList.remove("active");
  placeConciergeChat(false);
  renderChatCriteria();
  updateProgress(step);
  if (moveFocus) {
    $(".step-panel.active h2").focus({ preventScroll: true });
    $("#questionnaire").scrollIntoView({ block: "start" });
  }
}

function newOption(value, label) {
  return new Option(label, value);
}

function buildQuestionnaire() {
  for (const control of [$("#budget"), $("#budget-slider")]) {
    control.min = String(budgetLimits.min);
    control.max = String(budgetLimits.max);
  }
  $("#interest-choices").innerHTML = [1, 2, 3].map(i => `
    <div class="field-grid two-up interest-row">
      <label>Interest ${i}<select data-interest-parent></select></label>
      <label data-interest-detail hidden>Specific interest ${i}<select data-interest-child></select></label>
    </div>`).join("");
  $$("[data-interest-parent]").forEach(parent => {
    parent.replaceChildren(newOption("", "Choose a category"), ...Object.entries(interestOptions)
      .map(([key, [label]]) => newOption(key, label)));
    parent.addEventListener("change", () => updateInterestOptions(parent));
  });
  $("#bundle-count").replaceChildren(...bundleSizes.map(size => newOption(String(size), String(size))));
  $("#bundle-count").value = "3";
  const now = new Date();
  $("#needed-by").min = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function updateInterestOptions(parent, selected = "") {
  const details = $("[data-interest-detail]", parent.closest(".interest-row"));
  const matches = Object.entries(interestOptions[parent.value]?.[1] ?? {});
  const child = $("[data-interest-child]", details);
  details.hidden = matches.length === 0;
  child.replaceChildren(newOption("", "Any in this category"), ...matches.map(([value, label]) => newOption(value, label)));
  child.value = selected;
}

function selectedInterests() {
  return [...new Set($$(".interest-row").map(row => {
    const parent = $("[data-interest-parent]", row).value;
    const child = $("[data-interest-child]", row).value;
    return child ? parent + ":" + child : parent;
  }).filter(Boolean))];
}

function setInterestControls(interests) {
  const valid = interests.filter(interest => typeof interest === "string").map(interestParts).filter(Boolean);
  $$("[data-interest-parent]").forEach((parent, index) => {
    parent.value = valid[index]?.parent ?? "";
    updateInterestOptions(parent, valid[index]?.child);
  });
}

function readPreferences() {
  const name = $("#recipient-name").value.trim();
  const relationship = $("#relationship").value;
  const years = $("#recipient-age").valueAsNumber;
  const giftFormat = $("#gift-format").value;
  const selected = selectedInterests().filter(tag => tag !== "flexible");
  return {
    name: name || unnamedRecipient,
    relationship,
    recipientKey: recipientKey(name, relationship),
    interests: selected.length ? selected : ["flexible"],
    budget: $("#budget").valueAsNumber,
    zip: $("#zip").value.trim(),
    neededBy: $("#needed-by").value,
    occasion: $("#occasion").value,
    occasionDate: $("#occasion-date").value,
    intent: $("#intent").value,
    age: Number.isFinite(years) ? (years < 13 ? "child" : years < 18 ? "teen" : "adult") : state.savedAgeBand || "any",
    ageYears: Number.isFinite(years) ? years : null,
    giftFormat,
    bundleCount: giftFormat === "individual" ? 1 : Number($("#bundle-count").value),
    notes: $("#gift-preferences").value.trim(),
    exclusions: $("#gift-exclusions").value.trim(),
    priority: $("input[name='priority']:checked").value
  };
}

function scoreProduct(product, prefs, trend) {
  const matches = prefs.interests.filter(interest => product.tags.some(tag => interestsOverlap(tag, interest))).length;
  const noteMatch = matchesGiftNotes(product.name, prefs.notes);
  const fitScore = Math.min(100, (matches ? 62 + matches * 19 : 28) + (noteMatch ? 4 : 0));
  const budgetHeadroom = Math.max(0, prefs.budget - product.price);
  const budgetScore = product.price <= prefs.budget
    ? Math.min(100, 72 + (budgetHeadroom / prefs.budget) * 28)
    : Math.max(0, 50 - ((product.price - prefs.budget) / prefs.budget) * 100);
  const reviewConfidence = Math.min(1, Math.log10(1 + (product.reviews || 0)) / 2);
  const ratingScore = product.rating ? 75 + (product.rating * 20 - 75) * reviewConfidence : 75;
  const valueScore = Math.round(budgetScore * 0.65 + ratingScore * 0.35);

  const weights = state.ranking ?? rankingDefaults[prefs.priority];
  const { score, trendBonus } = rankingScore({ fit: fitScore, value: valueScore, delivery: product.deliveryScore }, weights, trend?.bonus);
  return { ...product, score, fitScore, valueScore, trend: trendBonus > 0 ? { ...trend, bonus: trendBonus } : null, noteMatch };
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
    ["Fit", product.fitScore], ["Value", product.valueScore], ["Delivery", product.deliveryScore]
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
  const matchLabels = item.tags.map(interestLabel).filter(Boolean);
  return {
    ...item,
    shortName: item.name,
    color: "sky",
    art: "giftcard",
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
const comparison = createGiftComparison({ formatPrice, escapeHtml, onChange: syncResultDirectory });

function renderBundles(products, prefs) {
  $("#bundles").hidden = prefs.bundleCount < 2;
  const bundles = suggestBundles(products, { ...prefs, count: prefs.bundleCount });
  state.bundles = bundles;
  $("#bundle-summary").textContent = bundles.length
    ? "These are separate listings. Totals exclude taxes and shipping."
    : prefs.bundleCount > 1 ? `No ${prefs.bundleCount}-item bundle fits ${formatPrice(prefs.budget)}. Try fewer items or a higher budget.` : "";
  $("#bundle-cards").innerHTML = bundles.map((bundle, index) => `
    <article class="bundle-card">
      <h4>${bundle.items.length} gifts · ${formatPrice(bundle.totalCents / 100)} subtotal</h4>
      <ul>${bundle.items.map(item => `
        <li><a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noreferrer">${escapeHtml(item.shortName)}</a>
          <span>${formatPrice(item.price)}</span></li>`).join("")}</ul>
      <button class="secondary-button" type="button" data-review-bundle="${index}" aria-label="Review bundle ${index + 1}">Review bundle</button>
    </article>`).join("");
}

function updateTrendFilter(resetScroll = false) {
  const matching = state.trendMatches.get(state.trendFilter);
  const count = matching?.size ?? state.results.length;
  $("#product-list-count").textContent = count + (count === 1 ? " product" : " products");
  $("#trend-product-filter").hidden = !matching;
  $("#trend-product-filter-label").textContent = matching
    ? (count ? "Showing gifts related to “" + state.trendFilter + "”" : "No current gifts match “" + state.trendFilter + "”")
    : "";
  for (const card of $$("[data-result-product-id]")) {
    const matchesFilter = matching?.has(card.dataset.resultProductId);
    card.hidden = Boolean(matching && !matchesFilter);
    const link = $("[data-product-to-trend]", card);
    if (link) {
      const term = matchesFilter ? state.trendFilter : link.dataset.defaultTrend;
      link.dataset.productToTrend = term;
      link.textContent = "View search trend · " + term;
    }
  }
  if (resetScroll) $("#result-scroll").scrollTop = 0;
}

function renderResults(prefs, catalog, error, keepScroll = false, resetComparison = false) {
  const products = catalog ? catalog.products.map(liveProduct) : window.GIFT_PRODUCTS;
  const history = loadHistory();
  const inBudget = products.filter(product => Number.isFinite(product.price) && product.price <= prefs.budget);
  const { eligible: unpurchased, excluded } = partitionGiftCandidates(inBudget, history, prefs.recipientKey);
  const candidates = unpurchased.filter(product => !matchesGiftNotes(product.name, prefs.exclusions));
  const searchDate = new Date().toISOString().slice(0, 10);
  const eligible = candidates.map(product => scoreProduct(product, prefs, catalog ? productTrend(product, prefs, searchDate) : null));
  eligible.sort((a, b) => b.score - a.score || Number(a.sponsored === true) - Number(b.sponsored === true) || a.price - b.price);
  state.results = eligible;

  $("#results-title").textContent = `Best matches for ${prefs.name}`;
  const budgetSummary = eligible.length
    ? `${eligible.length} ${eligible.length === 1 ? "option" : "options"} within ${formatPrice(prefs.budget)}.`
    : `No matching items within ${formatPrice(prefs.budget)}. Use chat or edit your answers to widen the search.`;
  const checkedAt = catalog?.checkedAt ? new Date(catalog.checkedAt).toLocaleString() : null;
  const source = catalog?.source === "serpapi-walmart" ? "SerpApi Walmart Search" : "Walmart I/O";
  const sourceSummary = catalog
    ? `${source}.${checkedAt ? ` Oldest result captured ${checkedAt}.` : ""}${catalog.localized ? ` Local offers checked for ZIP ${prefs.zip} where available.` : " Check local stock at Walmart."}${catalog.partial ? " Some interests could not be searched." : ""} Confirm arrival dates at checkout.`
    : `${error === "SERPAPI_RATE_LIMITED" ? "Search quota reached." : "Live search is unavailable."} Showing the December 3, 2026 demo snapshot. Check current prices and availability at Walmart.`;
  $("#results-summary").textContent = `${budgetSummary} ${sourceSummary}${state.ranking ? " Custom ranking weights applied." : ""}`;
  const excludedByNotes = unpurchased.length - candidates.length;
  const exclusionSummary = $("#exclusion-summary");
  exclusionSummary.hidden = excludedByNotes === 0;
  exclusionSummary.textContent = excludedByNotes
    ? `Filtered ${excludedByNotes} ${excludedByNotes === 1 ? "listing" : "listings"} based on your exclusions.` : "";
  const summary = $("#memory-summary");
  summary.hidden = excluded.length === 0;
  summary.textContent = excluded.length
    ? `Skipped ${excluded.length} ${excluded.length === 1 ? "gift" : "gifts"} marked as purchased for ${prefs.name}. See Gift history to review.`
    : "";
  $("#product-list").hidden = !state.results.length;
  renderBundles(eligible, prefs);
  const rankedTerms = eligible.map(product => product.trend?.term).filter(Boolean);
  const views = trendViewsFor(prefs.interests, rankedTerms);
  const terms = [...new Set(views.flatMap(view => view.series.map(series => series.term)))];
  state.trendMatches = new Map(terms.map(term => [
    term, new Set(eligible.filter(product => matchesTrendKeyword(product, term)).map(product => String(product.id)))
  ]));
  if (!state.trendMatches.has(state.trendFilter)) state.trendFilter = null;
  renderResultTrends(views, state.trendMatches);

  const saved = new Set(history.filter(entry => entry.recipient === prefs.recipientKey && entry.status === "saved")
    .map(entry => entry.product));
  $("#result-cards").innerHTML = state.results.map((product, index) => {
    const relatedTrend = terms.find(term => term === product.trend?.term)
      ?? terms.find(term => state.trendMatches.get(term).has(String(product.id)));
    const trendBoost = product.trend ? Number(product.trend.bonus.toFixed(2)) : 0;
    return `
    <article class="product-card ${index === 0 ? "top-match" : ""}" data-result-product-id="${escapeHtml(product.id)}">
      <div class="product-visual ${product.color}">
        ${index === 0 ? '<span class="match-label">Top match</span>' : ""}
        ${product.thumbnail ? `<img class="product-thumbnail" src="${escapeHtml(product.thumbnail)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : productArt(product)}
        <div class="match-score"><strong>${Math.round(product.score)}</strong><small>match</small></div>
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
        ${product.noteMatch ? '<p class="reason">Matches a preference you entered.</p>' : ""}
        ${product.trend || relatedTrend ? `<div class="trend-evidence">
          ${product.trend ? `<strong>${trendBoost ? "Trend boost +" + trendBoost + (trendBoost === 1 ? " point" : " points") : "Trend boost &lt;0.01 point"}</strong>
          <span>“${escapeHtml(product.trend.term)}” rose in U.S. Google searches, ${researchWindow.label}. Research score ${product.trend.score}/100.</span>` : ""}
          ${relatedTrend ? `<button type="button" class="message-link" data-default-trend="${escapeHtml(relatedTrend)}" data-product-to-trend="${escapeHtml(relatedTrend)}">View search trend · ${escapeHtml(relatedTrend)}</button>` : ""}
          </div>` : ""}
        ${scoreBreakdown(product)}
        <div class="card-actions">
          <a href="${escapeHtml(product.sourceUrl)}" target="_blank" rel="noreferrer" class="product-link">View at Walmart</a>
          <button type="button" class="message-link compare-product" data-compare-product="${escapeHtml(giftKey(product))}" aria-label="Compare ${escapeHtml(product.shortName)}" aria-pressed="false">Compare</button>
          <button type="button" class="secondary-button" data-review-product="${escapeHtml(product.id)}" aria-label="Review gift: ${escapeHtml(product.shortName)}">Review gift</button>
          <button type="button" class="message-link" data-plan-product="${escapeHtml(product.id)}">Schedule purchase</button>
        </div>
        ${prefs.recipientKey ? `<div class="memory-actions" data-memory-product="${escapeHtml(product.id)}">
          <button type="button" class="message-link" data-memory-action="saved" aria-pressed="${saved.has(giftKey(product))}">Save gift</button>
          <button type="button" class="message-link" data-memory-action="purchased">Mark as purchased</button>
        </div>` : ""}
      </div>
    </article>`;
  }).join("");

  updateTrendFilter(!keepScroll);
  comparison.setProducts(eligible, Boolean(catalog), resetComparison);
}

function giftMessage({ prefs, items, tone }) {
  const opening = {
    birthday: "Happy birthday",
    holiday: "Happy holidays",
    christmas: "Merry Christmas",
    anniversary: "Happy anniversary",
    "mothers-day": "Happy Mother’s Day",
    "fathers-day": "Happy Father’s Day",
    "valentines-day": "Happy Valentine’s Day",
    graduation: "Congratulations on your graduation",
    wedding: "Congratulations",
    "thank-you": "Thank you"
  }[prefs.occasion];
  const name = prefs.name === unnamedRecipient ? "" : prefs.name;
  const greeting = opening ? `${opening}${name ? `, ${name}` : ""}!` : name ? `Hi ${name}!` : "Hi!";
  const thought = prefs.intent === "practical" ? "I hope this makes an everyday moment a little easier."
    : prefs.intent === "sharing" ? "I thought this would be fun to share." : "I picked this with you in mind.";
  const gift = items[0].name.split(/,| – | - /)[0].slice(0, 65).trim() || items[0].name;
  const chosen = items.length === 1 ? `the ${gift}` : "these gifts";
  const messages = {
    warm: `${greeting} I thought ${chosen} would suit you. ${thought}`,
    playful: `${greeting} ${items.length === 1 ? "I saw this and knew it belonged with you." : "I saw these and knew they belonged with you."} Consider this your excuse to treat yourself today!`,
    short: `${greeting} I hope you enjoy ${items.length === 1 ? "your gift" : "these gifts"}!`
  };
  return messages[tone].slice(0, 400);
}

function syncMessageTone(tone) {
  $$("[data-tone]").forEach(button => {
    const selected = button.dataset.tone === tone;
    button.classList.toggle("active", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

function resetConfirmationStatus() {
  $("#confirmation-status").textContent = "";
}

function confirmationItem(product) {
  return { key: giftKey(product), name: product.shortName || product.name, priceCents: Math.round(product.price * 100) };
}

function renderConfirmationItems(draft) {
  const { items, prefs } = draft;
  $("#confirmation-items").replaceChildren(...items.map(item => {
    const row = document.createElement("li");
    const name = document.createElement("span");
    const price = document.createElement("strong");
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary-button";
    remove.textContent = "Remove";
    remove.dataset.removeGift = item.key;
    remove.disabled = items.length === 1;
    remove.setAttribute("aria-label", `Remove ${item.name}`);
    name.textContent = item.name;
    price.textContent = formatPrice(item.priceCents / 100);
    row.append(name, price, remove);
    return row;
  }));
  const subtotal = items.reduce((sum, item) => sum + item.priceCents, 0);
  const overBudget = subtotal - Math.round(prefs.budget * 100);
  $("#confirmation-subtotal").textContent = formatPrice(subtotal / 100);
  $("#confirmation-budget-note").textContent = overBudget > 0 ? `This plan is ${formatPrice(overBudget / 100)} above your budget.` : "";
  const selected = new Set(items.map(item => item.key));
  const candidates = new Map();
  for (const product of state.results) {
    const item = confirmationItem(product);
    if (!selected.has(item.key) && !candidates.has(item.key)) candidates.set(item.key, item);
  }
  const picker = $("#confirmation-product");
  const placeholder = new Option(candidates.size ? "Choose from your recommendations" : "No other recommended gifts", "");
  picker.replaceChildren(placeholder, ...[...candidates.values()].map(item =>
    new Option(`${item.name} · ${formatPrice(item.priceCents / 100)}`, item.key)));
  picker.disabled = !candidates.size;
  $("#confirmation-add-product").disabled = true;
}

function openGiftConfirmation(products, trigger) {
  const prefs = state.lastPreferences;
  const defaultDate = prefs.neededBy || prefs.occasionDate || "";
  const items = [...new Map(products.map(product => {
    const item = confirmationItem(product);
    return [item.key, item];
  })).values()];
  const key = JSON.stringify([prefs.recipientKey, prefs.occasion, prefs.intent, defaultDate, items.map(item => item.key)]);
  const draft = state.giftDrafts.get(key) ?? { id: crypto.randomUUID(), date: defaultDate, tone: "warm", items };
  if (draft.savedDate !== undefined && draft.date === draft.savedDate) {
    const savedPlan = planner.readPlans().find(plan => plan.id === draft.id);
    if (savedPlan) draft.date = draft.savedDate = savedPlan.date;
  }
  draft.prefs = prefs;
  draft.message ??= giftMessage(draft);
  state.giftDrafts.set(key, draft);
  state.confirmation = { draft, trigger, scrollTop: window.scrollY, listScroll: $("#result-scroll").scrollTop };

  const recipient = $("#gift-confirmation-recipient");
  recipient.hidden = prefs.name === unnamedRecipient;
  recipient.textContent = `For ${prefs.name}`;
  renderConfirmationItems(draft);
  $("#confirmation-date").value = draft.date;
  $("#gift-message").value = draft.message;
  $("#copy-message").textContent = "Copy message";
  syncMessageTone(draft.tone);
  resetConfirmationStatus();
  switchView("gift-confirmation", false);
  window.scrollTo({ top: 0, behavior: "instant" });
  $("#gift-confirmation-title").focus({ preventScroll: true });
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
  if (isSupportedBudget(Number(style.budget))) {
    $("#budget").value = String(style.budget);
    $("#budget-slider").value = String(style.budget);
  }
  const priority = $$("input[name='priority']").find(option => option.value === style.priority);
  if (priority) priority.checked = true;
  const size = Number(style.bundleCount);
  if (bundleSizes.includes(size)) $("#bundle-count").value = size;
  $("#gift-format").value = ["individual", "bundle", "either"].includes(style.giftFormat)
    ? style.giftFormat : bundleSizes.includes(size) ? "bundle" : "individual";
  $("#bundle-size-field").hidden = $("#gift-format").value === "individual";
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
    payload.style = { budget: prefs.budget, priority: prefs.priority, giftFormat: prefs.giftFormat, bundleCount: prefs.bundleCount };
  }
  if ($("#remember-recipient").checked && prefs.recipientKey) {
    payload.recipient = {
      name: prefs.name,
      relationship: prefs.relationship,
      interests: prefs.interests,
      occasion: prefs.occasion,
      occasionDate: prefs.occasionDate,
      age: prefs.age,
      ageYears: prefs.ageYears,
      notes: prefs.notes,
      exclusions: prefs.exclusions,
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
      restoreRecipientFields(payload.recipient);
    }
  } catch { /* Older or unavailable storage does not prevent gift search. */ }
}

function restoreRecipientFields(profile) {
  $("#recipient-name").value = profile.name;
  const fields = [
    ["relationship", profile.relationship], ["occasion", profile.occasion], ["intent", profile.intent]
  ];
  for (const [id, value] of fields) {
    const select = $("#" + id);
    if ([...select.options].some(option => option.value === value)) select.value = value;
  }
  if (Array.isArray(profile.interests)) setInterestControls(profile.interests);
  if (isScheduleDate(profile.occasionDate)) $("#occasion-date").value = profile.occasionDate;
  if (Number.isInteger(profile.ageYears) && profile.ageYears >= 0 && profile.ageYears <= 120) {
    $("#recipient-age").value = profile.ageYears;
  } else if (["child", "teen", "adult"].includes(profile.age)) {
    state.savedAgeBand = profile.age;
  }
  for (const [id, value] of [["gift-preferences", profile.notes], ["gift-exclusions", profile.exclusions]]) {
    if (typeof value === "string") $("#" + id).value = value;
  }
  $("#remember-recipient").checked = true;
}

function memoryRelationship(relationship, key) {
  if (relationship) return relationship;
  try { return JSON.parse(key)[1] ?? ""; } catch { return ""; }
}

function renameMemoryRecipient(recipient, name) {
  const previousKey = recipient.key;
  const storageKeys = [giftScheduleStorageKey, historyStorage, preferenceStorage, cardDesignsKey];
  const applied = [];
  let updated;
  try {
    const snapshot = new Map(storageKeys.map(key => [key, localStorage.getItem(key)]));
    let designs;
    try { designs = JSON.parse(snapshot.get(cardDesignsKey)) ?? {}; } catch { designs = {}; }
    updated = renameRecipientRecords(
      { plans: planner.readPlans(), preferences: loadPreferences(), history: loadHistory(), designs },
      { ...recipient, relationship: memoryRelationship(recipient.relationship, previousKey) }, name
    );
    if (updated.error) return updated;
    const values = [updated.plans, updated.history, updated.preferences, updated.designs];
    for (const [index, key] of storageKeys.entries()) {
      const value = JSON.stringify(values[index]);
      const original = snapshot.get(key);
      if (value === original || (original === null && !Object.keys(values[index]).length)) continue;
      localStorage.setItem(key, value);
      applied.push([key, original]);
    }
  } catch {
    for (const [key, original] of applied.reverse()) {
      try {
        if (original === null) localStorage.removeItem(key);
        else localStorage.setItem(key, original);
      } catch { /* The browser may have disabled storage. */ }
    }
    return { error: "This browser could not save the new name. Try again." };
  }

  const identity = { name: updated.name, relationship: updated.relationship, recipientKey: updated.key };
  const renamePreferences = prefs => prefs?.recipientKey === previousKey ? { ...prefs, ...identity } : prefs;
  if (readPreferences().recipientKey === previousKey) {
    $("#recipient-name").value = identity.name;
    $("#relationship").value = identity.relationship;
  }
  if (state.styleRecipient === previousKey) state.styleRecipient = updated.key;
  state.lastPreferences = renamePreferences(state.lastPreferences);
  if (state.lastRefinement) state.lastRefinement.preferences = renamePreferences(state.lastRefinement.preferences);
  state.giftDrafts = new Map([...state.giftDrafts].map(([key, draft]) => {
    const parts = JSON.parse(key);
    if (parts[0] !== previousKey) return [key, draft];
    const autoMessage = draft.message === giftMessage(draft);
    parts[0] = updated.key;
    draft.prefs = renamePreferences(draft.prefs);
    if (autoMessage && draft.savedDate === undefined) draft.message = giftMessage(draft);
    return [JSON.stringify(parts), draft];
  }));
  updateRememberedNames();
  rerenderMemoryResults();
  return { key: updated.key };
}

function startRecipientQuestionnaire(group) {
  $("#gift-form").reset();
  $("#zip").setCustomValidity("");
  state.savedAgeBand = "";
  setInterestControls([]);
  $("#remembered-style").hidden = true;
  $("#bundle-size-field").hidden = true;
  const style = group.style ?? loadPreferences().style;
  if (group.profile) {
    restoreRecipientFields(group.profile);
  } else if (group.key) {
    $("#recipient-name").value = group.name;
    const relationship = memoryRelationship(group.relationship, group.key);
    if ([...$("#relationship").options].some(option => option.value === relationship)) $("#relationship").value = relationship;
  }
  if (style) {
    applyStyle(style);
    $("#remember-style").checked = true;
    $("#remembered-style").hidden = !group.style;
    $("#remembered-style").textContent = `Using the last shopping style saved for ${group.name}. You can change it here.`;
  }
  state.styleRecipient = readPreferences().recipientKey;
  switchView("concierge", false);
  showStep(1);
  startQuestionnaireChat();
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

function renderRankingControls() {
  const priority = state.lastPreferences?.priority ?? $("input[name='priority']:checked").value;
  const weights = state.ranking ?? rankingDefaults[priority];
  for (const [key, value] of Object.entries(weights)) {
    $("#ranking-settings").elements.namedItem(key).value = value;
  }
}

function saveRankingSettings(settings) {
  state.ranking = settings;
  const status = $("#weight-status");
  try {
    if (settings) localStorage.setItem(rankingStorage, JSON.stringify(settings));
    else localStorage.removeItem(rankingStorage);
    status.textContent = settings ? "Weights saved for this browser." : "Questionnaire defaults restored.";
  } catch {
    status.textContent = "Weights applied for this session.";
  }
  renderRankingControls();
  rerenderMemoryResults();
}

function showProviderKeyStatus(data, message) {
  const labels = { settings: "Saved in Settings", site: "Configured in site secrets", missing: "No key configured" };
  for (const provider of ["serpapi", "openai"]) {
    const input = $("#" + provider + "-key");
    const status = $("#" + provider + "-key-status");
    status.textContent = labels[data[provider]] ?? "";
    input.placeholder = data[provider] === "missing" ? "Enter API key" : "Enter a replacement key";
  }
  $("#provider-status").textContent = message;
  $("#provider-sign-in").hidden = true;
  $("#provider-settings").hidden = false;
}

async function loadProviderSettings() {
  try {
    const response = await fetch("/api/concierge/settings", { cache: "no-store" });
    if (response.ok) {
      showProviderKeyStatus(await response.json(), "Keys are encrypted on the server. Replacements apply to the public site.");
      return;
    }
    $("#provider-settings").hidden = true;
    $("#provider-sign-in").hidden = response.status !== 401;
    $("#provider-status").textContent = response.status === 401 ? "Sign in as the site owner to manage API keys."
      : response.status === 403 ? "API keys are managed by the site owner." : "API key settings are temporarily unavailable.";
  } catch {
    $("#provider-status").textContent = "API key settings are temporarily unavailable.";
  }
}

$("#ranking-settings").addEventListener("submit", event => {
  event.preventDefault();
  const settings = validRankSettings(Object.fromEntries([...new FormData(event.currentTarget)]
    .map(([key, value]) => [key, Number(value)])));
  if (settings) saveRankingSettings(settings);
  else $("#weight-status").textContent = "Give at least one ranking factor a positive weight.";
});

$("#reset-weights").addEventListener("click", () => saveRankingSettings(null));

$("#provider-settings").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = $("#save-provider-keys");
  const status = $("#provider-status");
  if (button.disabled) return;
  const keys = Object.fromEntries([...new FormData(form)].map(([name, value]) => [name, value.trim()]).filter(([, value]) => value));
  if (!Object.keys(keys).length) {
    status.textContent = "Enter at least one replacement key.";
    return;
  }
  button.disabled = true;
  status.textContent = "Saving API keys…";
  try {
    const response = await fetch("/api/concierge/settings", {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(keys)
    });
    if (response.ok) {
      const result = await response.json();
      form.reset();
      showProviderKeyStatus(result, "API keys saved. New searches and chat requests use the updated keys.");
    } else {
      status.textContent = response.status === 400 ? "Check the format of the keys you entered."
        : response.status === 401 || response.status === 403 ? "Sign in as the site owner to save API keys."
        : "The keys could not be saved. Try again.";
    }
  } catch {
    status.textContent = "The keys could not be saved. Try again.";
  } finally {
    button.disabled = false;
  }
});

document.addEventListener("click", (event) => {
  const navTarget = event.target.closest("[data-target]");
  if (navTarget) {
    event.preventDefault();
    const fromDrawer = drawer.contains(navTarget);
    if (fromDrawer) drawer.close();
    switchView(navTarget.dataset.target);
    if (fromDrawer) {
      const view = document.getElementById(navTarget.dataset.target);
      document.getElementById(view.getAttribute("aria-labelledby")).focus({ preventScroll: true });
    }
  }

  const next = event.target.closest("[data-next]");
  if (next) {
    if (state.step === 1 && !$("#recipient-age").reportValidity()) return;
    if (state.step === 1 && !$("#occasion-date").reportValidity()) return;
    if (state.step === 2 && !$("#budget").reportValidity()) return;
    if (state.step === 2 && $("#zip").value.trim() && !/^\d{5}$/.test($("#zip").value.trim())) {
      $("#zip").setCustomValidity("Enter a five-digit U.S. ZIP code.");
      $("#zip").reportValidity();
      return;
    }
    if (state.step === 2 && !$("#needed-by").reportValidity()) return;
    if (state.step === 1) restoreRecipientStyle(readPreferences());
    const nextStep = Number(next.dataset.next);
    recordQuestionnaireAnswer(state.step);
    showStep(nextStep);
    appendChatMessage(questionnairePrompts[nextStep], false, false);
  }

  const back = event.target.closest("[data-back]");
  if (back) showStep(Number(back.dataset.back));

  const trendLink = event.target.closest("[data-product-to-trend]");
  if (trendLink) {
    const match = selectResultTrend(trendLink.dataset.productToTrend);
    if (match) jumpToResultSection("result-trends", match.article, match.node);
  }

  const trendProducts = event.target.closest("[data-trend-to-products]");
  if (trendProducts && state.trendMatches.get(trendProducts.dataset.trendToProducts)?.size) {
    state.trendFilter = trendProducts.dataset.trendToProducts;
    updateTrendFilter(true);
    jumpToResultSection("product-list");
  }

  const productButton = event.target.closest("[data-review-product]");
  if (productButton) {
    const product = state.results.find(item => item.id === productButton.dataset.reviewProduct);
    if (product) openGiftConfirmation([product], productButton);
  }
  const bundleButton = event.target.closest("[data-review-bundle]");
  if (bundleButton) {
    const bundle = state.bundles[bundleButton.dataset.reviewBundle];
    if (bundle) openGiftConfirmation(bundle.items, bundleButton);
  }
  const planButton = event.target.closest("[data-plan-product]");
  if (planButton) {
    const product = state.results.find(item => item.id === planButton.dataset.planProduct);
    if (product) planner.openEditor({ title: "Buy " + product.shortName, date: state.lastPreferences?.neededBy }, true);
  }
});

$("#clear-trend-filter").addEventListener("click", () => {
  state.trendFilter = null;
  updateTrendFilter(true);
  $("#product-list").focus({ preventScroll: true });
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
  drawer.close();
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
  if (isSupportedBudget(event.target.valueAsNumber)) $("#budget-slider").value = event.target.value;
});
$("#budget-slider").addEventListener("input", event => { $("#budget").value = event.target.value; });

$("#zip").addEventListener("input", event => event.target.setCustomValidity(""));
$("#gift-format").addEventListener("change", event => {
  $("#bundle-size-field").hidden = event.target.value === "individual";
});
for (const selector of ["#recipient-name", "#relationship", "#recipient-age"]) {
  $(selector).addEventListener("input", () => { state.savedAgeBand = ""; });
}

const questionnairePrompts = {
  1: "Who are you shopping for? Choose answers in the form or tell me their interests, the occasion, and what you want to spend.",
  2: "What’s your budget, and would you like one gift or a bundle?",
  3: "Ready to search? Choose what you want this browser to remember, then select Find gifts."
};

function placeConciergeChat(showResults) {
  const slot = $(showResults ? "#results-chat-slot" : "#questionnaire-chat-slot");
  const panel = $("#refine-results");
  if (panel.parentElement !== slot) slot.append(panel);
  $("#refine-title").textContent = showResults ? "Refine your picks" : "Concierge chat";
  $("#refine-input-label").textContent = showResults ? "What would you change?" : "Tell me what you’re looking for";
  $("#refine-input").placeholder = showResults ? "Try something quieter and under $60" : "Try coffee gifts, under $60";
  $("#chat-current-criteria").hidden = showResults;
  $("#review-refinement").hidden = !showResults || !state.lastRefinement?.diff.length;
}

function renderChatCriteria() {
  const prefs = readPreferences();
  const interests = prefs.interests.map(interestLabel).filter(Boolean).join(", ");
  const budget = isSupportedBudget(prefs.budget) ? formatPrice(prefs.budget) : "Budget not set";
  const occasion = $("#occasion").selectedOptions[0].textContent.trim();
  const format = prefs.giftFormat === "individual" ? "Individual gifts"
    : prefs.giftFormat === "either" ? `Individual or ${prefs.bundleCount}-item bundle` : `${prefs.bundleCount}-item bundle`;
  $("#chat-current-criteria").textContent = [interests, occasion, budget, format].filter(Boolean).join(" · ");
}

function recordQuestionnaireAnswer(step) {
  const prefs = readPreferences();
  const occasion = $("#occasion").selectedOptions[0].textContent.trim();
  const interests = prefs.interests.filter(interest => interest !== "flexible").map(interestLabel);
  const format = prefs.giftFormat === "individual" ? "Individual gifts"
    : prefs.giftFormat === "either" ? `Individual gifts or a ${prefs.bundleCount}-item bundle` : `${prefs.bundleCount}-item bundle`;
  const answer = step === 1 ? [prefs.recipientKey && prefs.name, occasion, ...interests]
    : [isSupportedBudget(prefs.budget) && formatPrice(prefs.budget), format];
  appendChatMessage(answer.filter(Boolean).join(" · "), true, false);
}

function appendChatMessage(text, user = false, shareContext = true) {
  const log = $("#refine-log");
  const message = document.createElement("p");
  const author = document.createElement("strong");
  message.className = user ? "refine-message user" : "refine-message";
  author.textContent = user ? "You" : "Concierge";
  message.append(author, document.createTextNode(text));
  log.append(message);
  log.scrollTop = log.scrollHeight;
  if (shareContext) state.recentChat = [...state.recentChat, { role: user ? "user" : "assistant", text }].slice(-4);
}

function startQuestionnaireChat() {
  $("#refine-log").replaceChildren();
  $("#refine-input").value = "";
  state.recentChat = [];
  appendChatMessage(questionnairePrompts[1], false, false);
}

function setRefineBusy(label) {
  $("#refine-send").disabled = Boolean(label);
  $("#undo-refinement").disabled = Boolean(label);
  $("#refine-send").textContent = label || "Send";
  $$("[data-refinement]").forEach(button => { button.disabled = Boolean(label); });
}

async function runSearch(prefs, { fresh = false, fromChat = false } = {}) {
  if (state.pendingSearch || state.pendingChat) return false;
  const controller = new AbortController();
  state.pendingSearch = controller;
  const submit = $("#gift-form button[type='submit']");
  const refresh = $("#refresh-prices");
  refresh.disabled = true;
  submit.disabled = true;
  setRefineBusy("Checking…");
  submit.textContent = "Checking Walmart…";
  refresh.textContent = "Checking Walmart…";
  if (!fresh && !fromChat) {
    $("#reminder-date").value = prefs.occasionDate;
    savePreferences();
    state.lastRefinement = null;
    state.giftDrafts.clear();
    state.confirmation = null;
    state.trendFilter = null;
    $("#refine-change-status").textContent = "";
    renderRefinementChange();
    appendChatMessage("I’ll check Walmart with the answers you’ve chosen.", false, false);
  }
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
    setRefineBusy("");
  }
  if (controller.signal.aborted) return false;
  state.lastPreferences = prefs;
  state.lastCatalog = catalog;
  state.lastError = error;
  $("#memory-status").textContent = "";
  renderResults(prefs, catalog, error, fromChat, !fresh && !fromChat);
  state.step = 4;
  placeConciergeChat(true);
  $$(".step-panel").forEach((panel) => panel.classList.remove("active"));
  $("#results").classList.add("active");
  queueDirectoryUpdate();
  updateProgress(4);
  if (!fromChat) {
    if (!fresh) appendChatMessage(state.results.length
      ? "Your recommendations are ready. Tell me what you’d like to change."
      : "I didn’t find a match. Try a wider budget or a different interest.", false, false);
    $("#results-title").focus({ preventScroll: true });
    $("#questionnaire").scrollIntoView({ block: "start" });
  }
  return true;
}

async function requestChatRefinement(message, recent, preferences, showResults, signal) {
  const response = await fetch("/api/concierge/refine", {
    method: "POST", signal: AbortSignal.any([signal, AbortSignal.timeout(16500)]),
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      message, stage: showResults ? "results" : "questionnaire",
      recent: recent.map(turn => ({ ...turn, text: turn.text.slice(0, 240) })),
      preferences: validatedChatOptions(preferences),
      products: showResults ? state.results.slice(0, 4).map(product => ({ name: product.name, price: product.price })) : []
    })
  });
  const output = await response.json().catch(() => ({}));
  if (!response.ok || typeof output.reply !== "string") throw new Error(output.code || "CHAT_UNAVAILABLE");
  return output;
}

function syncRefinementForm(preferences) {
  applyStyle(preferences);
  setInterestControls(preferences.interests);
  $("#occasion").value = preferences.occasion;
  $("#intent").value = preferences.intent;
  $("#gift-preferences").value = preferences.notes;
  $("#gift-exclusions").value = preferences.exclusions;
}

function renderRefinementChange() {
  const fields = state.lastRefinement?.diff ?? [];
  $("#refine-changes").hidden = fields.length === 0;
  $("#review-refinement").hidden = fields.length === 0;
  $("#refine-change-values").innerHTML = fields.map(change => `<div>
    <dt>${escapeHtml(change.label)}</dt>
    <dd><span>${escapeHtml(change.before)}</span> <span aria-hidden="true">→</span> <span class="visually-hidden">to</span> <strong>${escapeHtml(change.after)}</strong></dd>
  </div>`).join("");
}

$("#review-refinement").addEventListener("click", event => {
  event.preventDefault();
  jumpToResultSection("result-overview", $("#refine-changes"), $("#refine-changes-title"));
});

$("#undo-refinement").addEventListener("click", () => {
  if (!state.lastRefinement || state.pendingSearch || state.pendingChat) return;
  const { preferences, catalog, error } = state.lastRefinement;
  state.lastRefinement = null;
  state.lastPreferences = preferences;
  state.lastCatalog = catalog;
  state.lastError = error;
  syncRefinementForm(preferences);
  renderResults(preferences, catalog, error, true);
  $("#result-scroll").scrollTop = 0;
  renderRefinementChange();
  $("#refine-change-status").textContent = "Previous shopping criteria and results restored.";
  appendChatMessage("Undid the last change and restored your previous shopping criteria.");
  $("#results-title").focus({ preventScroll: true });
});

async function applyRefinement(message, modelEnabled = true) {
  if (!message || state.pendingSearch || state.pendingChat) return;
  const showResults = state.step === 4;
  if (!showResults) restoreRecipientStyle(readPreferences());
  const prior = showResults ? state.lastPreferences : readPreferences();
  const recent = state.recentChat;
  appendChatMessage(message, true);
  let proposal = null;
  let fallback = "";
  if (modelEnabled) {
    const controller = new AbortController();
    state.pendingChat = controller;
    $("#refresh-prices").disabled = true;
    setRefineBusy("Thinking…");
    try {
      proposal = await requestChatRefinement(message, recent, prior, showResults, controller.signal);
    } catch (error) {
      fallback = error.message === "CHAT_DAILY_LIMIT"
        ? "AI chat has reached today’s limit. Basic edits are still available."
        : "AI chat is temporarily unavailable. Basic edits are still available.";
    } finally {
      state.pendingChat = null;
      $("#refresh-prices").disabled = false;
      setRefineBusy("");
    }
    if (controller.signal.aborted) return;
  }
  const current = showResults ? state.lastPreferences : readPreferences();
  const { preferences, changes, unhandled, search } = proposal
    ? applyChatPatch(current, proposal.patch)
    : refinePreferences(message, current);
  const needsClarification = unhandled.length
    ? ` I couldn't apply “${unhandled.join("; ")}”. Try “Under $50,” “Switch to coffee,” or edit your answers.` : "";
  if (proposal) appendChatMessage(proposal.reply);
  else if (fallback) appendChatMessage(fallback);
  if (!changes.length) {
    if (!proposal) appendChatMessage(needsClarification.trim() || "Those settings are already applied.");
    return;
  }
  if (!showResults) {
    syncRefinementForm(preferences);
    renderChatCriteria();
    appendChatMessage(`Updated your answers · ${changes.join(" · ")}.${needsClarification}`, false, false);
    return;
  }
  const previous = {
    preferences: state.lastPreferences, catalog: state.lastCatalog, error: state.lastError,
    diff: refinementDiff(state.lastPreferences, preferences)
  };
  if (search) {
    appendChatMessage(`Updated ${changes.join(" · ")}. Checking Walmart…${needsClarification}`);
    if (!(await runSearch(preferences, { fromChat: true }))) return;
  } else {
    state.lastPreferences = preferences;
    renderResults(preferences, state.lastCatalog, state.lastError, true);
  }
  $("#result-scroll").scrollTop = 0;
  syncRefinementForm(preferences);
  state.lastRefinement = previous;
  renderRefinementChange();
  $("#refine-change-status").textContent = "Shopping criteria updated. You can undo the last change.";
  const count = state.results.length;
  const found = count ? `${count} matching ${count === 1 ? "product" : "products"}.`
    : "No matching products. Try a wider budget or fewer exclusions.";
  const source = state.lastCatalog ? "" : " Showing the demo snapshot while live search is unavailable.";
  appendChatMessage(search ? found + source : `Updated ${changes.join(" · ")}. ${found}${needsClarification}`);
}

$("#gift-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (state.step === 3 && $("#budget").checkValidity()) runSearch(readPreferences());
});
for (const type of ["input", "change"]) $("#gift-form").addEventListener(type, renderChatCriteria);
$("#jump-questionnaire-chat").addEventListener("click", () => $("#refine-input").focus());

$("#edit-search").addEventListener("click", () => showStep(1));
$("#refresh-prices").addEventListener("click", () => {
  if (state.lastPreferences) runSearch(state.lastPreferences, { fresh: true });
});

$("#refine-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("#refine-input");
  const message = input.value.trim();
  if (!message || state.pendingSearch || state.pendingChat) return;
  input.value = "";
  input.focus();
  applyRefinement(message);
});
$$("[data-refinement]").forEach(button => {
  button.addEventListener("click", () => applyRefinement(button.dataset.refinement, false));
});

function returnToRecommendations() {
  switchView("concierge", false);
  const previous = state.confirmation;
  if (previous && $("#results").classList.contains("active")) {
    $("#result-scroll").scrollTop = previous.listScroll;
    window.scrollTo({ top: previous.scrollTop, behavior: "instant" });
    const target = previous.trigger.isConnected && previous.trigger.getClientRects().length ? previous.trigger : $("#results-title");
    target.focus({ preventScroll: true });
  } else if ($("#results").classList.contains("active")) {
    $("#results-title").scrollIntoView({ block: "start", behavior: "instant" });
    $("#results-title").focus({ preventScroll: true });
  } else {
    const questionnaire = $("#questionnaire");
    questionnaire.scrollIntoView({ block: "start", behavior: "instant" });
    questionnaire.focus({ preventScroll: true });
  }
}

$("#back-to-gifts").addEventListener("click", returnToRecommendations);
$("#memory-return").addEventListener("click", returnToRecommendations);

function changeConfirmationItems(draft, items) {
  const autoMessage = draft.message === giftMessage(draft);
  draft.items = items;
  if (autoMessage) {
    draft.message = giftMessage(draft);
    $("#gift-message").value = draft.message;
  }
  renderConfirmationItems(draft);
  resetConfirmationStatus();
}

$("#confirmation-product").addEventListener("change", event => {
  $("#confirmation-add-product").disabled = !event.target.value;
});

$("#confirmation-add-product").addEventListener("click", () => {
  const draft = state.confirmation.draft;
  const picker = $("#confirmation-product");
  const product = state.results.find(item => giftKey(item) === picker.value);
  if (!product || draft.items.some(item => item.key === picker.value)) return;
  changeConfirmationItems(draft, [...draft.items, confirmationItem(product)]);
  (picker.disabled ? $("#confirmation-items button:last-child") : picker).focus();
});

$("#confirmation-items").addEventListener("click", event => {
  const control = event.target.closest("[data-remove-gift]");
  const draft = state.confirmation.draft;
  if (!control || draft.items.length < 2) return;
  changeConfirmationItems(draft, draft.items.filter(item => item.key !== control.dataset.removeGift));
  $("#confirmation-product").focus();
});

$("#confirmation-date").addEventListener("input", event => {
  state.confirmation.draft.date = event.target.value;
  resetConfirmationStatus();
});

$("#gift-message").addEventListener("input", event => {
  state.confirmation.draft.message = event.target.value;
  resetConfirmationStatus();
});

$$("[data-tone]").forEach(button => button.addEventListener("click", () => {
  const draft = state.confirmation.draft;
  if (draft.tone === button.dataset.tone) return;
  draft.tone = button.dataset.tone;
  draft.message = giftMessage(draft);
  $("#gift-message").value = draft.message;
  syncMessageTone(draft.tone);
  resetConfirmationStatus();
}));

$("#gift-confirmation-form").addEventListener("submit", event => {
  event.preventDefault();
  const { id, items, prefs } = state.confirmation.draft;
  const date = $("#confirmation-date").value;
  const message = $("#gift-message").value;
  const feedback = $("#confirmation-status");
  if (date && !isScheduleDate(date)) {
    feedback.textContent = "Choose a valid planning date.";
    return;
  }
  const giftPlan = { items, recipient: prefs.name, recipientKey: prefs.recipientKey, relationship: prefs.recipientKey ? prefs.relationship : "", message };
  if (planner.saveGiftPlan({ id, date, giftPlan }, feedback)) {
    Object.assign(state.confirmation.draft, { date, savedDate: date, message });
    switchView("recipient-memory", false);
    recipientMemory.render(id);
    $("#recipient-memory-status").textContent = date ? "Gift plan saved and added to Calendar." : "Gift plan saved.";
    window.scrollTo({ top: 0, behavior: "instant" });
    $("#recipient-memory-title").focus({ preventScroll: true });
  }
});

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

$("#reminder-date").addEventListener("change", (event) => {
  if (event.currentTarget.validity.valid || !event.currentTarget.value) {
    $("#occasion-date").value = event.currentTarget.value;
  }
});

$("#plan-occasion").addEventListener("click", () => {
  const preferences = state.lastPreferences;
  planner.openEditor({
    title: preferences ? "Gift occasion for " + preferences.name : "Gift occasion",
    date: $("#reminder-date").value,
    kind: "occasion"
  }, true);
});

$("#reminder-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const date = $("#reminder-date").value;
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
    localStorage.removeItem(cardDesignsKey);
  } catch {
    $("#clear-memory").textContent = "Could not clear saved data";
    return;
  }
  $("#remember-style").checked = false;
  $("#remember-recipient").checked = false;
  updateRememberedNames();
  rerenderMemoryResults();
  if ($("#recipient-memory").classList.contains("active")) recipientMemory.render();
  $("#memory-status").textContent = "";
  $("#clear-memory").textContent = "Preferences and gift history cleared";
  setTimeout(() => { $("#clear-memory").textContent = "Clear saved preferences and gift history"; }, 1400);
});

buildQuestionnaire();
styleProductScroller();
restorePreferences();
try { state.ranking = validRankSettings(JSON.parse(localStorage.getItem(rankingStorage))); } catch { /* Browser storage is unavailable. */ }
restoreRecipientStyle(readPreferences());
updateRememberedNames();
showStep(1, false);
startQuestionnaireChat();
if (location.hash === "#settings" || new URLSearchParams(location.search).get("view") === "settings") {
  switchView("method", false);
  $("#settings").scrollIntoView();
} else if (location.hash === "#planner") {
  switchView("planner", false);
} else if (!location.hash && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
  runOpeningAnimation();
}

function runOpeningAnimation() {
  try {
    if (sessionStorage.getItem("giftConciergeOpened")) return;
    sessionStorage.setItem("giftConciergeOpened", "1");
  } catch { /* Opening still works with session storage disabled. */ }
  const splash = $("#entry-splash");
  splash.hidden = false;
  const stop = () => {
    splash.hidden = true;
    window.removeEventListener("pointerdown", stop, true);
    window.removeEventListener("keydown", stop, true);
    clearTimeout(timeout);
  };
  const timeout = setTimeout(stop, 970);
  window.addEventListener("pointerdown", stop, true);
  window.addEventListener("keydown", stop, true);
}
