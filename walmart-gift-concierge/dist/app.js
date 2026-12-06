import research from "./research-data.mjs";
import { applyGiftResearch } from "./research.mjs";
import { initQuestions, renderQuestions, syncQuestions, readAnswers, validStep, localDay } from "./questionnaire.mjs";
import { stories, snapshotProducts, excluded as matchesExclusion, tokens } from "./stories.mjs";
let storyId = null;
let followingYear = false;
let snapshot;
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

function showStep(step, scroll = true) {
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
  if (scroll) $(".experience-shell").scrollIntoView({ behavior: "smooth", block: "start" });
}

function readPreferences() {
  const a = readAnswers(), story = stories[storyId];
  const name = a.recipient_name.trim();
  const paths = a.interests;
  const interests = [...new Set([...paths, ...(a.custom ? [a.custom] : [])].map(t=>"q:"+t.replaceAll(",", " ").slice(0,80)))];
  const occasion = a.occasion.toLowerCase();
  return {
    name: name || a.relationship || "your recipient", relationship: a.relationship,
    recipientKey: name ? recipientKey(name,a.relationship) : story ? "story:"+storyId : "",
    paths, interests, custom:a.custom, notes:a.preferences, exclusions:a.exclusions, years:a.age===""?null:Number(a.age),
    budget:Number(a.budget), zip:a.delivery_zip, neededBy:a.delivery_deadline==="Flexible"?"":a.delivery_deadline,
    occasion, occasionDate:storyId==="david"?(followingYear?"2028-05-14":"2027-05-09"):"",
    shoppingDay:story?(followingYear?"2028-05-07":story.day):localDay(),
    intent:"thoughtful", age:a.age===""?"":Number(a.age)<13?"child":Number(a.age)<18?"teen":"adult",
    bundleCount:a.gift_type==="Curated bundle"?Number(a.bundle_size):a.gift_type==="Either"?3:1,
    format:a.gift_type, priority:"meaning", answers:a
  };
}

function setMode(id, answers, nextYear=false, scroll=true) {
  state.pendingSearch?.abort();
  storyId=id; followingYear=nextYear;
  const story=stories[id];
  renderQuestions(answers || story?.answers || {}, nextYear?"2028-05-07":story?.day||localDay());
  $("#remember-style").checked=false;
  $("#remember-recipient").checked=false;
  $("#source-mode").textContent=story ? story.name+" · "+story.label+" · Walmart catalog snapshot" : "Start your own gift search · live Walmart listings";
  $$("[data-story]").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.story===id)));
  $("#memory-status").textContent="";
  state.lastPreferences=null; state.lastCatalog=null; state.selectedProduct=null;
  showStep(1, scroll);
}
document.addEventListener("change",e=>{if(e.target.closest("#gift-form"))syncQuestions()});
$$("[data-story]").forEach(b=>b.addEventListener("click",()=>setMode(b.dataset.story)));
$("#start-fresh").addEventListener("click",()=>setMode(null));
async function readSnapshot(prefs, story){
  if(!snapshot){
    const r=await fetch("/team-catalog.json");
    if(!r.ok)throw Error("CATALOG_UNAVAILABLE");
    snapshot=await r.json();
  }
  return {source:"team-snapshot",products:snapshotProducts(snapshot,prefs,story)};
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
  const matchLabels = item.tags.map(tag => tag.startsWith("q:") ? tag.slice(2) : ({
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
    interests: (prefs.interests.length ? prefs.interests.slice(0,3) : ["q:gift ideas"]).join(","), zip: prefs.zip, budget: prefs.budget,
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

function researchNotes(product) {
  return product.researchReasons.map(note => `<p class="research-note">${escapeHtml(note)}</p>`).join("");
}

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
        <li><div><a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noreferrer">${escapeHtml(item.shortName)}</a>${researchNotes(item)}</div>
          <span>${formatPrice(item.price)}</span></li>`).join("")}</ul>
    </article>`).join("");
}

function renderComparison(products) {
  $("#price-comparison").hidden = products.length < 2;
  $("#comparison-rows").innerHTML = `<ul>${[...products].sort((a, b) => a.price - b.price).slice(0, 8).map(item => `
    <li><a href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noreferrer">${escapeHtml(item.shortName)}</a>
      <span>${formatPrice(item.price)}${item.wasPrice ? ` <del>${formatPrice(item.wasPrice)}</del>` : ""}</span></li>`).join("")}</ul>`;
}

function revealTitle(heading, text) {
  if (heading.textContent === text) return;
  heading.setAttribute("aria-label", text);
  let index = 0;
  const words = text.split(/(\s+)/u).map(word => {
    if (!word.trim()) return document.createTextNode(word);
    const group = document.createElement("span");
    group.className = "reveal-word";
    group.setAttribute("aria-hidden", "true");
    for (const char of word) {
      const glyph = document.createElement("span");
      glyph.style.setProperty("--delay", (index++ * 30) + "ms");
      glyph.textContent = char;
      group.append(glyph);
    }
    return group;
  });
  heading.replaceChildren(...words);
}

function renderResults(prefs, catalog, error, keepMessage = false) {
  const isSnapshot = catalog?.source === "team-snapshot";
  const products = isSnapshot ? catalog.products : (catalog?.products||[]).map(liveProduct);
  const history = loadHistory();
  const inBudget = products.filter(p=>!matchesExclusion(p,prefs.exclusions)).map(product=>{
    const ranked=scoreProduct(product,prefs);
    if(isSnapshot)ranked.rank=product.catalogScore;
    else {
      const name=tokens(product.name);
      ranked.rank=ranked.score+Array.from(tokens(prefs.notes)).filter(t=>name.has(t)).length*3;
    }
    return ranked;
  }).filter(product=>product.inBudget);
  const { eligible: candidates, excluded } = partitionGiftCandidates(inBudget, history, prefs.recipientKey);
  const eligible = applyGiftResearch(candidates, prefs, research);
  eligible.sort((a, b) => b.rank - a.rank || b.score - a.score || Number(a.sponsored === true) - Number(b.sponsored === true) || a.price - b.price);
  const selected = keepMessage && state.selectedProduct
    ? eligible.find(product => product.id === state.selectedProduct.id)
    : null;
  state.results = eligible.slice(0, 6);
  state.selectedProduct = selected || state.results[0] || null;

  revealTitle($("#results-title"), `Best matches for ${prefs.name}`);
  const budgetSummary = state.results.length
    ? `Showing ${state.results.length} of ${eligible.length} options within $${prefs.budget}.`
    : `No matching items within $${prefs.budget}. Edit your answers to widen the search.`;
  const checkedAt = catalog?.checkedAt ? new Date(catalog.checkedAt).toLocaleString() : null;
  const source = catalog?.source === "serpapi-walmart" ? "SerpApi Walmart Search" : "Walmart I/O";
  const sourceSummary = isSnapshot
    ? (error ? "Live search unavailable. " : "")+"Christine’s Walmart catalog snapshot. Recorded prices. "+(storyId?"Stock and arrival estimates are modeled for ZIP 94704.":"Confirm availability and delivery at Walmart.")
    : catalog
    ? `${source}.${checkedAt ? ` Oldest result captured ${checkedAt}.` : ""}${catalog.localized ? ` Local offers checked for ZIP ${prefs.zip} where available.` : " Check local stock at Walmart."}${catalog.partial ? " Some interests could not be searched." : ""} Confirm arrival dates at checkout.`
    : `${error === "SERPAPI_RATE_LIMITED" ? "Search quota reached." : "Live search is unavailable."} No catalog results available. Please try again.`;
  $("#refresh-prices").hidden=Boolean(storyId);
  $("#preview-reminder").hidden=storyId!=="david"||followingYear||!history.some(h=>h.recipient===prefs.recipientKey&&h.status==="purchased");
  $("#results-summary").textContent = `${budgetSummary} ${sourceSummary}`;
  const summary = $("#memory-summary");
  summary.hidden = excluded.length === 0;
  summary.textContent = excluded.length
    ? `Skipped ${excluded.length} ${excluded.length === 1 ? "gift" : "gifts"} marked as purchased for ${prefs.name}. See Gift history to review.`
    : "";
  $(".message-studio").hidden = !state.results.length;
  $("#gift-reminder").hidden = !prefs.occasionDate || !$("#remember-recipient").checked;
  renderBundles(eligible, prefs);
  if(storyId==="david" && followingYear){
    const last=history.find(h=>h.recipient===prefs.recipientKey&&h.status==="purchased");
    if(last){summary.hidden=false;summary.textContent="Last Mother's Day you chose "+last.title+". Here are new options."}
  }
  renderComparison(eligible);

  const saved = new Set(history.filter(entry => entry.recipient === prefs.recipientKey && entry.status === "saved")
    .map(entry => entry.product));
  $("#result-cards").innerHTML = state.results.map((product, index) => `
    <article class="product-card ${index === 0 ? "top-match" : ""}">
      <div class="product-visual ${product.thumbnail ? "with-photo" : isSnapshot ? "without-photo" : product.color}">
        ${index === 0 ? '<span class="match-label">Top match</span>' : ""}
        ${product.thumbnail ? `<img class="product-thumbnail" src="${escapeHtml(product.thumbnail)}" alt="" loading="${index < 2 ? "eager" : "lazy"}" referrerpolicy="no-referrer">` : isSnapshot ? `<a class="photo-link" href="${escapeHtml(product.sourceUrl)}" target="_blank" rel="noreferrer">View photo at Walmart ↗</a>` : productArt(product)}
        ${isSnapshot ? "" : `<div class="match-score"><strong>${product.score}</strong><small>match</small></div>`}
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
        ${researchNotes(product)}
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

// A missing retailer image must never leave a broken image control.
$("#result-cards").addEventListener("error", event => {
  const img = event.target;
  if (!img.matches?.("img.product-thumbnail")) return;
  const box = img.closest(".product-visual");
  box.classList.replace("with-photo", "photo-unavailable");
  const link = box.closest(".product-card").querySelector(".product-link").cloneNode(false);
  link.className = "photo-link";
  link.textContent = "View photo at Walmart ↗";
  img.replaceWith(link);
}, true);

function updateMessage() {
  const prefs = state.lastPreferences ?? readPreferences();
  const product = state.selectedProduct || state.results[0];
  if (!product) return;
  const opening = {
    birthday: "Happy birthday",
    christmas: "Merry Christmas",
    "mother's day": "Happy Mother’s Day",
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

function savePreferences() {
  if(!$("#remember-recipient").checked&&!$("#remember-style").checked)return;
  const a=readAnswers(), payload=loadPreferences();
  if($("#remember-style").checked)payload.style={answers:{budget:a.budget,gift_type:a.gift_type,bundle_size:a.bundle_size}};
  if($("#remember-recipient").checked){
    const {budget,gift_type,bundle_size,delivery_zip,delivery_deadline,...recipient}=a;
    payload.recipient={name:a.recipient_name,answers:recipient};
  }
  try{localStorage.setItem(preferenceStorage,JSON.stringify(payload))}catch{}
  $("#restore-brief").hidden=false;
  updateRememberedNames();
}

function restoreSavedBrief(){
  const previous=loadPreferences();
  if(!previous.recipient && !previous.style)return;
  const a={...previous.recipient?.answers,...previous.style?.answers};
  setMode(null,a);
  $("#remember-recipient").checked=Boolean(previous.recipient);
  $("#remember-style").checked=Boolean(previous.style);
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
    if (!validStep(state.step)) return;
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
    if (!removing && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // Unit-mass spring with stiffness 380 and damping 18.
      const omega = Math.sqrt(380 - 9 ** 2);
      const frames = Array.from({length: 33}, (_, i) => {
        const t = i * 0.02;
        const stretch = Math.exp(-9*t) * (Math.cos(omega*t) + 9/omega*Math.sin(omega*t));
        return {transform: `scale(${1 - 0.09*stretch})`};
      });
      button.animate(frames, 640);
    }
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

async function runSearch(prefs, fresh = false) {
  state.pendingSearch?.abort();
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
    catalog = storyId ? await readSnapshot(prefs,stories[storyId]) : await loadCatalog(prefs, controller.signal, fresh);
  } catch (failure) {
    error = failure.message;
    if(!storyId&&!controller.signal.aborted){
      try{catalog=await readSnapshot(prefs,null)}catch{catalog=null}
    }
  }
  finally {
    if(state.pendingSearch!==controller)return;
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
  for (const panel of $$("#results details")) panel.open = false;
  renderResults(prefs, catalog, error);
  $$(".step-panel").forEach((panel) => panel.classList.remove("active"));
  $("#results").classList.add("active");
  $("#progress-label").textContent = "Recommendations ready";
  $("#progress-name").textContent = catalog ? "Ranked by recipient fit and value" : "Demo snapshot";
  $("#progress-fill").style.width = "100%";
  $("#results").scrollIntoView({ behavior: "smooth", block: "start" });
}

$("#preview-reminder").addEventListener("click",()=>{
  const a=readAnswers();a.delivery_deadline="2028-05-13";setMode("david",a,true);
  $("#remember-recipient").checked=true;
  runSearch(readPreferences());
});
$("#restore-brief").addEventListener("click",restoreSavedBrief);
$("#gift-form").addEventListener("submit", (event) => {
  event.preventDefault();
  if(state.step<3){
    if(validStep(state.step))showStep(state.step+1);
  }else runSearch(readPreferences());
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

let copyTimer;
$("#copy-message").addEventListener("click", async () => {
  const button = $("#copy-message");
  try {
    await navigator.clipboard.writeText($("#gift-message").value);
    clearTimeout(copyTimer);
    button.textContent = "✓ Copied";
    copyTimer = setTimeout(() => { button.textContent = "Copy message"; }, 2500);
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
  $("#restore-brief").hidden=true;
  $("#remember-style").checked = false;
  $("#remember-recipient").checked = false;
  updateRememberedNames();
  rerenderMemoryResults();
  $("#memory-status").textContent = "";
  $("#clear-memory").textContent = "Preferences and gift history cleared";
  setTimeout(() => { $("#clear-memory").textContent = "Clear saved preferences and gift history"; }, 1400);
});

await initQuestions();
setMode(null, undefined, false, false);
updateRememberedNames();
$("#restore-brief").hidden=!loadPreferences().recipient&&!loadPreferences().style;
