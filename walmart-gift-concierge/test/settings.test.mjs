import assert from "node:assert/strict";
import test from "node:test";

test("manual and chat budgets preserve cents above the former cap", async () => {
  const { budgetLimits, isSupportedBudget } = await import("../dist/questionnaire.mjs");
  const { refinePreferences } = await import("../dist/refinement.mjs");
  assert.equal(budgetLimits.max, 1000);
  assert.equal(isSupportedBudget(750.25), true);
  assert.equal(isSupportedBudget(1000.01), false);
  const change = refinePreferences("Budget to $750.25", { budget: 75, interests: [], notes: "", exclusions: "" });
  assert.equal(change.preferences.budget, 750.25);
  assert.equal(change.search, true);
  const { serpapiGifts } = await import("../worker/serpapi.mjs");
  const request = new Request("https://gift.example/api/concierge/gifts?interests=food%3Atea&budget=750.25");
  const response = await serpapiGifts(request, { SERPAPI_API_KEY: "fake" }, async url => {
    assert.equal(url.searchParams.get("max_price"), "750.25");
    return Response.json({ search_metadata: { status: "Success" }, organic_results: [
      { us_item_id: "12", title: "In budget", primary_offer: { offer_price: 750.25 } },
      { us_item_id: "13", title: "Over budget", primary_offer: { offer_price: 750.26 } }
    ] });
  });
  assert.deepEqual((await response.json()).products.map(product => product.id), ["12"]);
});

test("custom weights normalize available factors and cap the trend boost", async () => {
  const { rankingScore, validRankSettings } = await import("../dist/ranking-settings.mjs");
  const weights = validRankSettings({ fit: 10, value: 80, delivery: 10, trendCap: 2 });
  const a = rankingScore({ fit: 90, value: 60, delivery: null }, weights, 4);
  const b = rankingScore({ fit: 60, value: 90, delivery: null }, weights, 4);
  assert.ok(b.score > a.score);
  assert.equal(a.trendBonus, 2);
  assert.deepEqual(rankingScore({ fit: 99, value: 99, delivery: null }, weights, 4),
    { score: 100, trendBonus: 1 });
  assert.deepEqual(rankingScore({ fit: 100, value: 100, delivery: null }, weights, 4),
    { score: 100, trendBonus: 0 });
  assert.equal(validRankSettings({ fit: 0, value: 0, delivery: 0, trendCap: 1 }), null);
});

test("key settings reject anonymous and cross-origin updates", async () => {
  const { providerSettings } = await import("../worker/provider-settings.mjs");
  const origin = "https://gift.example";
  const env = { CONCIERGE_ADMIN_EMAIL: "owner@example.test" };
  const guest = new Request(origin + "/api/concierge/settings", { headers: { "oai-authenticated-user-email": "guest@example.test" } });
  assert.equal((await providerSettings(guest, env)).status, 403);
  const crossOrigin = new Request(origin + "/api/concierge/settings", { method: "POST", headers: {
    origin: "https://outside.example", "oai-authenticated-user-email": "owner@example.test",
    "oai-authenticated-user-id": "owner-test-id", "content-type": "application/json"
  }, body: "{}" });
  assert.equal((await providerSettings(crossOrigin, env)).status, 403);
});

test("authorized provider settings encrypt values and get returns statuses only", async () => {
  const { providerSettings, activeProviderKey } = await import("../worker/provider-settings.mjs");
  const origin = "https://gift.example";
  const rows = new Map();
  const db = {
    prepare(sql) {
      return {
        all: async () => ({ results: [...rows.values()] }),
        bind: (...values) => {
          const [provider, iv, ciphertext] = values;
          return { first: async () => rows.get(provider), insert: () => rows.set(provider, { provider, iv, ciphertext }) };
        }
      };
    },
    async batch(statements) { statements.forEach(statement => statement.insert()); }
  };
  const env = { DB: db, CONCIERGE_ADMIN_EMAIL: "owner@example.test",
    CONCIERGE_SETTINGS_KEY: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
    OPENAI_API_KEY: "site-default" };
  const headers = { origin, "oai-authenticated-user-email": "owner@example.test",
    "oai-authenticated-user-id": "owner-test-id", "content-type": "application/json" };
  const testKey = "a".repeat(64);
  const change = await providerSettings(new Request(origin + "/api/concierge/settings", {
    method: "POST", headers, body: JSON.stringify({ serpapi: testKey })
  }), env);
  assert.equal(change.status, 200);
  assert.ok(rows.get("serpapi").ciphertext && !rows.get("serpapi").ciphertext.includes(testKey));
  assert.equal(await activeProviderKey(env, "serpapi"), testKey);
  assert.equal(await activeProviderKey(env, "openai"), "site-default");
  const status = await providerSettings(new Request(origin + "/api/concierge/settings", { headers }), env);
  assert.deepEqual(await status.json(), { serpapi: "settings", openai: "site" });
});
