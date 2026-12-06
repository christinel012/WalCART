import assert from "node:assert/strict";
import test from "node:test";

const { serpapiGifts } = await import("../worker/serpapi.mjs").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND") return {};
  throw error;
});
const { suggestBundles } = await import("../dist/gift-logic.mjs").catch(error => {
  if (error.code === "ERR_MODULE_NOT_FOUND") return {};
  throw error;
});

test("Walmart search passes budget and allowed interests to SerpApi and sanitizes results", async () => {
  assert.equal(typeof serpapiGifts, "function");
  const item = { us_item_id: "123", title: "Coffee &amp; mug set", rating: 4.8, reviews: 23,
    seller_name: "Walmart.com", out_of_stock: false, sponsored: true,
    primary_offer: { offer_price: 19.99, was_price: 22.99, currency: "USD" },
    thumbnail: "https://i5.walmartimages.com/example.jpeg?size=300" };
  const req = new Request("https://site.example/api/concierge/gifts?interests=coffee&budget=25&occasion=birthday&zip=94105&name=Private");
  const result = await serpapiGifts(req, { SERPAPI_API_KEY: "server-test-secret" }, async (url, options) => {
    assert.equal(url.origin, "https://serpapi.com");
    assert.equal(options.redirect, "manual");
    assert.equal(url.searchParams.get("engine"), "walmart");
    assert.equal(url.searchParams.get("max_price"), "25");
    assert.equal(url.searchParams.get("query"), "coffee sampler gift set birthday");
    assert.equal(url.searchParams.has("zip"), false);
    assert.equal(url.searchParams.has("name"), false);
    return Response.json({
      search_metadata: { status: "Success", created_at: "2026-12-06 01:51:24 UTC" },
      organic_results: [
        item, { ...item, sponsored: false },
        { ...item, us_item_id: "456", out_of_stock: true },
        { ...item, us_item_id: "789", primary_offer: { offer_price: 25.01 } }
      ]
    });
  });
  assert.equal(result.status, 200);
  const data = await result.json();
  assert.equal(data.source, "serpapi-walmart");
  assert.equal(data.checkedAt, "2026-12-06T01:51:24.000Z");
  assert.ok(!JSON.stringify(data).includes("server-test-secret"));
  assert.equal(data.products.length, 1);
  const [gift] = data.products;
  assert.equal(gift.name, "Coffee & mug set");
  assert.equal(gift.price, 19.99);
  assert.equal(gift.wasPrice, 22.99);
  assert.equal(gift.sponsored, false);
  assert.equal(gift.availability, "search-in-stock");
  assert.equal(gift.sourceUrl, "https://www.walmart.com/ip/123");
});

test("an empty live search is separate from quota errors", async () => {
  assert.equal(typeof serpapiGifts, "function");
  const req = new Request("https://site.example/api/concierge/gifts?interests=coffee&budget=25");
  const env = { SERPAPI_API_KEY: "server-test-secret" };
  const empty = await serpapiGifts(req, env, async () => Response.json({
    search_metadata: { status: "Success" }, organic_results: []
  }));
  assert.deepEqual((await empty.json()).products, []);
  const quota = await serpapiGifts(req, env, async () => new Response("vendor detail", { status: 429 }));
  assert.equal(quota.status, 503);
  assert.deepEqual(await quota.json(), { code: "SERPAPI_RATE_LIMITED" });
});

test("the default request keeps the Worker fetch receiver", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async function () {
    assert.equal(this === globalThis, true);
    return Response.json({ search_metadata: { status: "Success" }, organic_results: [] });
  };
  try {
    const request = new Request("https://site.example/api/concierge/gifts?interests=coffee&budget=25");
    const response = await serpapiGifts(request, { SERPAPI_API_KEY: "server-test-secret" });
    assert.equal(response.status, 200);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("bundles honor the total budget to the cent and prefer distinct interest coverage", () => {
  assert.equal(typeof suggestBundles, "function");
  const items = [
    { id: "a", price: 12.95, tags: ["coffee"], score: 98 },
    { id: "b", price: 7.05, tags: ["music"], score: 90 },
    { id: "c", price: 7.04, tags: ["coffee"], score: 96 },
    { id: "d", price: 20.01, tags: ["music"], score: 100 }
  ];
  const ranked = suggestBundles(items, { budget: 20, count: 2, interests: ["coffee", "music"] });
  assert.deepEqual(ranked[0].items.map(item => item.id), ["a", "b"]);
  assert.equal(ranked[0].totalCents, 2000);
  assert.ok(ranked.every(bundle => bundle.totalCents <= 2000 && new Set(bundle.items.map(i => i.id)).size === 2));
  assert.deepEqual(suggestBundles(items, { budget: 10, count: 3, interests: ["coffee"] }), []);
});
