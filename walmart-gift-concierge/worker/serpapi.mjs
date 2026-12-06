const serpGiftQueries = new Map(Object.entries({
  music: "portable bluetooth speaker",
  gaming: "LEGO video game building set",
  sports: "sports fan gifts",
  memories: "digital photo frame",
  coffee: "coffee sampler gift set",
  wellness: "spa gift basket",
  food: "gourmet food gift basket",
  flexible: "Walmart eGift Card"
}));

function serpGiftTerm(tag) {
  if (tag.startsWith("q:") && tag.length > 2 && tag.length <= 82) {
    return tag.slice(2).replaceAll("/", " ").replace(/[\x00-\x1f]/g," ").trim();
  }
  return serpGiftQueries.get(tag);
}


const serpOccasions = new Map([["birthday", "birthday"], ["holiday", "holiday"], ["thank-you", "thank you"]]);
const serpAgeQueries = new Map([["gaming", "LEGO building set for kids"], ["sports", "sports gifts for kids"]]);

function serpMoney(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
}

function serpText(value, key, limit) {
  return typeof value === "string" && !value.includes(key)
    ? value.replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#39;", "'").trim().slice(0, limit)
    : "";
}

function serpThumbnail(value, key) {
  const text = serpText(value, key, 1000);
  try {
    const url = new URL(text);
    if (url.protocol === "https:" && !url.username && !url.password &&
        ["walmartimages.com", "walmartimages.net"].some(host => url.hostname === host || url.hostname.endsWith("." + host))) {
      return url.href;
    }
  } catch { /* Some listings omit a thumbnail. */ }
  return null;
}

function serpItem(raw, tag, budgetCents, key, checkedAt) {
  if (!raw || raw.out_of_stock === true) return null;
  const id = String(raw.us_item_id ?? "");
  const name = serpText(raw.title, key, 180);
  const offer = raw.primary_offer;
  const price = serpMoney(offer?.offer_price);
  if (!/^\d{1,20}$/.test(id) || !name || price == null || price > budgetCents ||
      (offer.currency && offer.currency !== "USD")) return null;
  const was = serpMoney(offer.was_price);
  return {
    id, name, price: price / 100,
    wasPrice: was != null && was > price ? was / 100 : null,
    rating: typeof raw.rating === "number" && raw.rating > 0 && raw.rating <= 5 ? raw.rating : null,
    reviews: Number.isSafeInteger(raw.reviews) && raw.reviews >= 0 ? raw.reviews : null,
    seller: serpText(raw.seller_name, key, 80),
    sponsored: raw.sponsored === true,
    twoDayShipping: raw.two_day_shipping === true,
    availability: raw.out_of_stock === false ? "search-in-stock" : "unknown",
    thumbnail: serpThumbnail(raw.thumbnail, key),
    sourceUrl: "https://www.walmart.com/ip/" + id, tags: [tag], checkedAt
  };
}

function serpTime(value) {
  if (typeof value !== "string") return null;
  const time = Date.parse(value.replace(" UTC", "Z").replace(" ", "T"));
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function serpResponse(body, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function serpapiGifts(request, env, fetchUpstream = (url, options) => globalThis.fetch(url, options)) {
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { allow: "GET", "cache-control": "no-store" } });
  }
  const key = env.SERPAPI_API_KEY?.trim();
  if (!key) return serpResponse({ code: "SERPAPI_NOT_CONFIGURED" }, 503);
  const params = new URL(request.url).searchParams;
  const interests = [...new Set((params.get("interests") ?? "").split(","))].filter(tag => serpGiftTerm(tag));
  const budgetCents = serpMoney(Number(params.get("budget")));
  if (!interests.length || interests.length > 3 || budgetCents == null || budgetCents < 1) {
    return serpResponse({ code: "INVALID_SEARCH" }, 400);
  }
  const occasion = serpOccasions.get(params.get("occasion"));
  const age = params.get("age");
  const intent = params.get("intent");
  const results = await Promise.allSettled(interests.map(async tag => {
    const base = (age === "child" && serpAgeQueries.get(tag)) || serpGiftTerm(tag);
    const suffix = occasion || (intent === "sharing" ? "sampler" : "");
    const url = new URL("https://serpapi.com/search.json");
    url.search = new URLSearchParams({
      engine: "walmart", walmart_domain: "walmart.com",
      query: [base, suffix].filter(Boolean).join(" "),
      max_price: (budgetCents / 100).toString(), page: "1",
      include_filters: "false", no_cache: params.get("fresh") === "1" ? "true" : "false",
      api_key: key
    });
    let response;
    try {
      response = await fetchUpstream(url, {
        redirect: "manual", signal: AbortSignal.timeout(11000), headers: { accept: "application/json" }
      });
    } catch (error) {
      console.warn("SerpApi request failed", {
        kind: error?.name === "TimeoutError" ? "timeout" : "network"
      });
      throw new Error("SERPAPI_UNAVAILABLE");
    }
    if (response.status === 429) throw new Error("SERPAPI_RATE_LIMITED");
    if (!response.ok) {
      console.warn("SerpApi returned an error", { status: response.status });
      throw new Error("SERPAPI_UNAVAILABLE");
    }
    const data = await response.json();
    if (data.search_metadata?.status !== "Success" || !Array.isArray(data.organic_results)) {
      console.warn("SerpApi returned an unexpected Walmart catalog format");
      throw new Error("SERPAPI_UNAVAILABLE");
    }
    const checkedAt = serpTime(data.search_metadata.created_at ?? data.search_metadata.processed_at);
    return {
      checkedAt,
      products: data.organic_results.map(item => serpItem(item, tag, budgetCents, key, checkedAt)).filter(Boolean)
    };
  }));
  const successful = results.filter(result => result.status === "fulfilled");
  if (!successful.length) {
    const limited = results.some(result => result.reason?.message === "SERPAPI_RATE_LIMITED");
    return serpResponse({ code: limited ? "SERPAPI_RATE_LIMITED" : "SERPAPI_UNAVAILABLE" }, limited ? 503 : 502);
  }
  const unique = new Map();
  for (const result of successful) {
    for (const item of result.value.products) {
      const prev = unique.get(item.id);
      if (!prev) {
        unique.set(item.id, item);
      } else {
        const preferred = prev.sponsored && !item.sponsored ? item : prev;
        unique.set(item.id, { ...preferred, tags: [...new Set([...prev.tags, ...item.tags])] });
      }
    }
  }
  const timestamps = successful.map(result => result.value.checkedAt).filter(Boolean).sort();
  return serpResponse({
    source: "serpapi-walmart", checkedAt: timestamps[0] ?? null,
    lastCheckedAt: timestamps.at(-1) ?? null, retrievedAt: new Date().toISOString(),
    localized: false, partial: successful.length !== results.length, products: [...unique.values()]
  });
}
