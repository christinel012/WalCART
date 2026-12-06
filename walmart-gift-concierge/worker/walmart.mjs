const api = "https://developer.api.walmart.com/api-proxy/service";
const searches = new Map(Object.entries({
  music: "portable bluetooth speaker",
  gaming: "LEGO video game building set",
  sports: "sports fan gifts",
  memories: "digital photo frame",
  coffee: "coffee sampler gift set",
  wellness: "spa gift basket",
  food: "gourmet food gift basket",
  flexible: "Walmart eGift Card"
}));

function walmartGiftTerm(tag) {
  if (tag.startsWith("q:") && tag.length > 2 && tag.length <= 82) {
    return tag.slice(2).replaceAll("/", " ").replace(/[\x00-\x1f]/g," ").trim();
  }
  return searches.get(tag);
}


function json(body, status = 200) {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

function apiError(code) {
  return Object.assign(new Error(code), { code });
}

async function walmartJson(fetchUpstream, url, options) {
  const response = await fetchUpstream(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(4500)
  });
  if (response.status === 401 || response.status === 403) {
    throw apiError("WALMART_ACCESS_REJECTED");
  }
  if (!response.ok) throw apiError("WALMART_UNAVAILABLE");
  return response.json();
}

async function signedHeaders(env) {
  const consumerId = env.WALMART_CONSUMER_ID.trim();
  const version = env.WALMART_KEY_VERSION.trim();
  const timestamp = String(Date.now());
  const pem = env.WALMART_PRIVATE_KEY.replaceAll("\\n", "\n").trim();
  if (!pem.startsWith("-----BEGIN PRIVATE KEY-----")) throw apiError("WALMART_INVALID_KEY");
  const base64 = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const keyBytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "pkcs8", keyBytes, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]
  );
  const message = new TextEncoder().encode([consumerId, timestamp, version, ""].join("\n"));
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, message));
  return new Headers({
    accept: "application/json",
    "WM_CONSUMER.ID": consumerId,
    "WM_CONSUMER.INTIMESTAMP": timestamp,
    "WM_SEC.KEY_VERSION": version,
    "WM_SEC.AUTH_SIGNATURE": btoa(String.fromCharCode(...signature))
  });
}

function numberOrNull(value) {
  if (value == null || (typeof value !== "number" && typeof value !== "string") ||
      String(value).trim() === "") return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function stockValue(value) {
  const stock = String(value ?? "").trim().toUpperCase().replace(/[ -]+/g, "_");
  if (["NOT_AVAILABLE", "OUT_OF_STOCK", "UNAVAILABLE"].includes(stock)) return false;
  if (["AVAILABLE", "IN_STOCK"].includes(stock)) return true;
  return null;
}

function normalizeItem(item, tag) {
  if (!/^\d+$/.test(String(item?.itemId)) || typeof item.name !== "string" || !item.name.trim()) return null;
  const stock = stockValue(item.stock);
  if (stock === false || item.availableOnline === false) return null;
  const id = String(item.itemId);
  const price = numberOrNull(item.salePrice);
  if (price == null) return null;
  const rating = numberOrNull(item.customerRating);
  let sourceUrl = "https://www.walmart.com/ip/" + id;
  try {
    const url = new URL(item.productUrl);
    if (url.protocol === "https:" && !url.username && !url.password &&
        ["www.walmart.com", "walmart.com", "goto.walmart.com"].includes(url.hostname)) {
      sourceUrl = url.href;
    }
  } catch { /* Use the canonical product URL when Walmart omits a link. */ }
  return {
    id,
    offerId: typeof item.offerId === "string" && /^[a-z\d-]{1,80}$/i.test(item.offerId) ? item.offerId : null,
    name: item.name.trim().slice(0, 180),
    price,
    rating: rating > 0 && rating <= 5 ? rating : null,
    reviews: numberOrNull(item.numReviews),
    availability: stock === true || item.availableOnline === true ? "online" : "unknown",
    sourceUrl,
    tags: [tag]
  };
}

async function localOffers(fetchUpstream, env, offerIds, zipCode) {
  const consumerId = env.WALMART_OPD_CONSUMER_ID;
  const token = await walmartJson(fetchUpstream, api + "/identity/oauth/v1/token", {
    method: "POST",
    headers: {
      "cache-control": "no-cache",
      "content-type": "application/x-www-form-urlencoded",
      "wm_consumer.id": consumerId
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: consumerId,
      client_secret: env.WALMART_OPD_CLIENT_SECRET
    })
  });
  if (typeof token.access_token !== "string" || !token.access_token) throw apiError("WALMART_UNAVAILABLE");
  const response = await walmartJson(fetchUpstream, api + "/affil/catalog-api/v2/product/items/price-availability/", {
    method: "POST",
    headers: {
      authorization: "Bearer " + token.access_token,
      "wm_consumer.id": consumerId,
      "content-type": "application/json",
      "cache-control": "no-cache"
    },
    body: JSON.stringify({ offerIds, zipCode })
  });
  if (!["OK", "PARTIAL"].includes(response.status) || !Array.isArray(response.payload)) {
    throw apiError("WALMART_UNAVAILABLE");
  }
  return new Map(response.payload.map(entry => [entry?.offerId, entry]));
}

export async function walmartGifts(request, env, fetchUpstream = fetch) {
  if (request.method !== "GET") {
    return new Response(null, { status: 405, headers: { allow: "GET", "cache-control": "no-store" } });
  }
  const params = new URL(request.url).searchParams;
  const interestedTags = [...new Set((params.get("interests") ?? "").split(","))].filter(tag => walmartGiftTerm(tag));
  const tags = interestedTags.slice(0, 4);
  const zip = params.get("zip") ?? "";
  if (!tags.length || (zip && !/^\d{5}$/.test(zip))) return json({ code: "INVALID_SEARCH" }, 400);
  if (!env.WALMART_CONSUMER_ID?.trim() || !env.WALMART_KEY_VERSION?.trim() || !env.WALMART_PRIVATE_KEY?.trim()) {
    return json({ code: "WALMART_NOT_CONFIGURED" }, 503);
  }
  let headers;
  try {
    headers = await signedHeaders(env);
  } catch {
    return json({ code: "WALMART_INVALID_KEY" }, 503);
  }
  const batches = await Promise.allSettled(tags.map(async tag => {
    const url = new URL(api + "/affil/product/v2/search");
    url.searchParams.set("query", walmartGiftTerm(tag));
    url.searchParams.set("numItems", "10");
    if (env.WALMART_PUBLISHER_ID) url.searchParams.set("publisherId", env.WALMART_PUBLISHER_ID);
    const result = await walmartJson(fetchUpstream, url, { headers });
    if (result?.totalResults === 0 && result.items == null) return [];
    if (!Array.isArray(result?.items)) throw apiError("WALMART_UNAVAILABLE");
    return result.items.map(item => normalizeItem(item, tag)).filter(Boolean);
  }));
  const fulfilled = batches.filter(batch => batch.status === "fulfilled");
  if (!fulfilled.length) {
    const code = batches.some(batch => batch.reason?.code === "WALMART_ACCESS_REJECTED")
      ? "WALMART_ACCESS_REJECTED" : "WALMART_UNAVAILABLE";
    return json({ code }, 502);
  }
  const items = new Map();
  // Interleave query results so each selected interest can reach the OPD batch.
  for (let index = 0; index < 10; index++) {
    for (const batch of fulfilled) {
      const item = batch.value[index];
      if (!item) continue;
      const previous = items.get(item.id);
      if (previous) {
        if (!previous.tags.includes(item.tags[0])) previous.tags.push(item.tags[0]);
      } else {
        items.set(item.id, item);
      }
    }
  }
  let products = [...items.values()].slice(0, 20);
  const offerIds = [...new Set(products.map(item => item.offerId).filter(Boolean))];
  let localized = false;
  if (zip && offerIds.length && env.WALMART_OPD_CONSUMER_ID && env.WALMART_OPD_CLIENT_SECRET) {
    try {
      const responses = await localOffers(fetchUpstream, env, offerIds, zip);
      products = products.filter(item => {
        const offer = responses.get(item.offerId);
        const available = stockValue(offer?.availability);
        if (available == null) return true;
        localized = true;
        if (available === false) return false;
        item.availability = "local";
        const current = offer.currentPrice?.currentValue;
        const price = numberOrNull(current?.currencyAmount);
        if (current?.currencyUnit === "USD" && price != null) {
          item.price = price;
          item.priceLocalized = true;
        }
        return true;
      });
    } catch { /* Keep clearly labeled online catalog data when local access fails. */ }
  }
  return json({
    source: "walmart-io",
    checkedAt: new Date().toISOString(),
    localized,
    partial: fulfilled.length !== batches.length || tags.length < interestedTags.length,
    products: products.map(({ offerId, ...item }) => item)
  });
}
