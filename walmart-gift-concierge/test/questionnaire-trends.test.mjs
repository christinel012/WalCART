import assert from "node:assert/strict";
import test from "node:test";
import * as logic from "../dist/gift-logic.mjs";

test("preference and exclusion phrases match complete words in a product title", () => {
  assert.equal(logic.matchesGiftNotes("Dark-roast coffee sampler", "dark roast, wireless"), true);
  assert.equal(logic.matchesGiftNotes("Wireless gaming headset", "wired"), false);
  assert.equal(logic.matchesGiftNotes("Wireless gaming headset", " ,  "), false);
});

test("bundle sizes from the questionnaire honor the combined budget", () => {
  const products = Array.from({ length: 35 }, (_, i) => ({
    id: String(i), price: i < 25 ? 25 : 5, score: 99 - i, tags: ["gaming"]
  }));
  const bundles = logic.suggestBundles(products, { budget: 50, count: 10, interests: ["gaming"] });
  assert.ok(bundles.length);
  assert.ok(bundles.every(bundle => bundle.items.length === 10 && bundle.totalCents === 5000));
  assert.ok(bundles.every(bundle => new Set(bundle.items.map(item => item.id)).size === 10));
});

test("trend research affects close matches only when the interest, product and dates qualify", async () => {
  const { productTrend } = await import("../dist/trends.mjs");
  const item = { id: "734018666", name: "ASTRO A10 Gaming Headset Gen 2", tags: ["gaming:accessories"] };
  const preferences = { interests: ["gaming:accessories"] };
  const date = "2026-12-06";
  const match = productTrend(item, preferences, date);
  assert.equal(match.term, "gaming headset");
  assert.equal(match.score, 60.87);
  assert.ok(match.bonus > 0 && match.bonus <= 4);
  assert.equal(productTrend(item, { interests: ["gaming:pc-gaming"] }, date), null);
  assert.equal(productTrend({ ...item, id: "42", name: "Gaming Headset Stand" }, preferences, date), null);
  assert.equal(productTrend({ ...item, id: "42", name: "Wireless Gaming Headset with USB-A Adapter" }, preferences, date)?.term, "gaming headset");
  assert.equal(productTrend(item, preferences, "2027-01-04"), null);
  assert.equal(productTrend({ id: "42", name: "Birthstone necklace", tags: ["jewelry:necklaces"] },
    { interests: ["jewelry:necklaces"] }, date), null);
});

test("public search accepts a known subinterest and keeps interest tags traceable", async () => {
  const { serpapiGifts } = await import("../worker/serpapi.mjs");
  const request = new Request("https://site.example/api/concierge/gifts?interests=gaming%3Aaccessories&budget=80&occasion=christmas&name=Private&preferences=Secret");
  const result = await serpapiGifts(request, { SERPAPI_API_KEY: "test-only" }, async url => {
    assert.equal(url.searchParams.get("query"), "gaming headset christmas");
    assert.equal(url.searchParams.has("name"), false);
    assert.equal(url.searchParams.has("preferences"), false);
    return Response.json({
      search_metadata: { status: "Success" },
      organic_results: [{ us_item_id: "1", title: "Gaming Headset", primary_offer: { offer_price: 35 } }]
    });
  });
  assert.equal(result.status, 200);
  assert.deepEqual((await result.json()).products[0].tags, ["gaming:accessories"]);
});
