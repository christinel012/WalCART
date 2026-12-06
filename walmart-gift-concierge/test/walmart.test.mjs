import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";
import test from "node:test";

const worker = await import("../worker/walmart.mjs").catch(error => {
  if (error.code !== "ERR_MODULE_NOT_FOUND") throw error;
  return {};
});
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const env = {
  WALMART_CONSUMER_ID: "test-consumer",
  WALMART_KEY_VERSION: "2",
  WALMART_PRIVATE_KEY: privateKey.export({ type: "pkcs8", format: "pem" })
};

function request(query = "interests=music&zip=94105") {
  return new Request("https://site.example/api/walmart/gifts?" + query);
}

test("missing credentials return an explicit unavailable result", async () => {
  assert.equal(typeof worker.walmartGifts, "function", "the Walmart endpoint is required");
  const response = await worker.walmartGifts(request(), {});
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal((await response.json()).code, "WALMART_NOT_CONFIGURED");
});

test("signed search returns fresh product data and drops known out-of-stock products", async () => {
  assert.equal(typeof worker.walmartGifts, "function");
  const upstream = async (url, { headers }) => {
    assert.equal(url.origin, "https://developer.api.walmart.com");
    assert.equal(url.pathname, "/api-proxy/service/affil/product/v2/search");
    assert.equal(url.searchParams.get("query"), "portable bluetooth speaker");
    assert.equal(url.searchParams.has("zip"), false);
    const timestamp = headers.get("WM_CONSUMER.INTIMESTAMP");
    const signedMessage = Buffer.from("test-consumer\n" + timestamp + "\n2\n");
    assert.ok(Math.abs(Date.now() - Number(timestamp)) < 60000);
    assert.ok(verify("sha256", signedMessage, publicKey, Buffer.from(headers.get("WM_SEC.AUTH_SIGNATURE"), "base64")));
    return Response.json({ items: [
      { itemId: 123, name: "Portable speaker", salePrice: 29.95, stock: "Available", customerRating: "4.5", numReviews: 20 },
      { itemId: 124, name: "Unavailable speaker", salePrice: 19.95, stock: "Not available" }
    ] });
  };
  const response = await worker.walmartGifts(request(), env, upstream);
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.source, "walmart-io");
  assert.equal(result.localized, false);
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].price, 29.95);
  assert.equal(result.products[0].rating, 4.5);
  assert.equal(result.products[0].availability, "online");
  assert.equal(result.products[0].sourceUrl, "https://www.walmart.com/ip/123");
});

test("OPD refreshes local price and drops a locally unavailable offer", async () => {
  assert.equal(typeof worker.walmartGifts, "function");
  const credentials = { ...env, WALMART_OPD_CONSUMER_ID: "opd-consumer", WALMART_OPD_CLIENT_SECRET: "test-secret" };
  const upstream = async (url, options) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/search")) {
      return Response.json({ items: [
        { itemId: 123, offerId: "ABC123", name: "Local speaker", salePrice: 29.95, stock: "Available" },
        { itemId: 124, offerId: "DEF456", name: "Unavailable nearby", salePrice: 19.95, stock: "Available" }
      ] });
    }
    if (path.endsWith("/token")) {
      assert.equal(options.body.get("client_id"), "opd-consumer");
      return Response.json({ access_token: "test-token", expires_in: 3600 });
    }
    assert.equal(path, "/api-proxy/service/affil/catalog-api/v2/product/items/price-availability/");
    assert.equal(options.headers.authorization, "Bearer test-token");
    assert.deepEqual(JSON.parse(options.body), { offerIds: ["ABC123", "DEF456"], zipCode: "94105" });
    return Response.json({ status: "OK", payload: [
      { offerId: "ABC123", availability: "AVAILABLE", currentPrice: { currentValue: { currencyUnit: "USD", currencyAmount: 24.95 } } },
      { offerId: "DEF456", availability: "NOT_AVAILABLE" }
    ] });
  };
  const response = await worker.walmartGifts(request(), credentials, upstream);
  const result = await response.json();
  assert.equal(response.status, 200);
  assert.equal(result.localized, true);
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].price, 24.95);
  assert.equal(result.products[0].availability, "local");
});

test("an upstream error is distinguished from a successful empty search", async () => {
  assert.equal(typeof worker.walmartGifts, "function");
  const failed = await worker.walmartGifts(request(), env, async () => new Response("private upstream details", { status: 401 }));
  assert.equal(failed.status, 502);
  assert.equal((await failed.json()).code, "WALMART_ACCESS_REJECTED");
  const empty = await worker.walmartGifts(request(), env, async () => Response.json({ items: [] }));
  assert.equal(empty.status, 200);
  assert.deepEqual((await empty.json()).products, []);
});
