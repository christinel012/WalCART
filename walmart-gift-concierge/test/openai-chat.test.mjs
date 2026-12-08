import assert from "node:assert/strict";
import test from "node:test";

const origin = "https://gift.example";
const options = { budget: 75, interests: ["gaming:accessories"], occasion: "any",
  priority: "meaning", giftFormat: "individual", bundleCount: 1, notes: "", exclusions: "", intent: "thoughtful" };
const emptyPatch = Object.fromEntries(Object.keys(options).map(key => [key, null]));

function request(body, caller = origin) {
  return new Request(origin + "/api/concierge/refine", {
    method: "POST", headers: { origin: caller, "content-type": "application/json" }, body: JSON.stringify(body)
  });
}

function quota(calls) {
  return { prepare: () => ({ bind: () => ({ first: async () => calls }) }) };
}

test("chat connects to OpenAI server-side with bounded data and applies a validated change", async () => {
  const { openaiRefinement } = await import("../worker/openai-chat.mjs");
  const response = await openaiRefinement(request({
    message: "She plays PlayStation late, so something quiet please. No cables.",
    stage: "questionnaire",
    preferences: { ...options, name: "PrivateTestName", zip: "95000", occasionDate: "2030-12-25" },
    products: [{ name: "Wireless headset", price: 34.99, sourceUrl: "https://example.net" }]
  }), { OPENAI_API_KEY: "fake-server-token", DB: quota({ calls: 1 }) }, async (url, init) => {
    assert.equal(String(url), "https://api.openai.com/v1/responses");
    assert.equal(init.headers.authorization, "Bearer fake-server-token");
    const body = JSON.parse(init.body);
    assert.equal(body.store, false);
    assert.equal(JSON.parse(body.input).stage, "questionnaire");
    assert.equal(body.text.format.strict, true);
    assert.ok(body.text.format.schema.properties.patch.properties.interests.items.enum.includes("food:tea"));
    assert.ok(!init.body.includes("PrivateTestName") && !init.body.includes("95000") && !init.body.includes("example.net"));
    return Response.json({ status: "completed", output: [{ type: "message", content: [{
      type: "output_text", text: JSON.stringify({ reply: "I’ll look for quieter wireless picks.",
        patch: { ...emptyPatch, interests: ["gaming:console-gaming"], notes: "wireless, quiet", exclusions: "wired" } })
    }] }] });
  });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.deepEqual(payload.patch, { interests: ["gaming:console-gaming"], notes: "wireless, quiet", exclusions: "wired" });
  assert.ok(!JSON.stringify(payload).includes("fake-server-token"));
});

test("public chat grants no model call to cross-origin, malformed, or over-quota requests", async () => {
  const { openaiRefinement } = await import("../worker/openai-chat.mjs");
  const rejectVendorCall = () => { throw new Error("unexpected model call"); };
  const env = { OPENAI_API_KEY: "fake-server-token", DB: quota(null) };
  assert.equal((await openaiRefinement(request({ message: "gift", preferences: options }, "https://outside.example"), env, rejectVendorCall)).status, 403);
  assert.equal((await openaiRefinement(request({ message: "x".repeat(560), preferences: options }), env, rejectVendorCall)).status, 400);
  assert.equal((await openaiRefinement(request({ message: "gift", preferences: options }), env, rejectVendorCall)).status, 429);
});

test("model output cannot change recipient identity or place unsupported constraints", async () => {
  const { applyChatPatch } = await import("../dist/refinement.mjs");
  const result = applyChatPatch(options, {
    name: "New recipient", budget: 1500, interests: ["internal-token"], notes: "quiet",
    giftFormat: "bundle", bundleCount: 30, priority: "value"
  });
  assert.equal(result.preferences.budget, 75);
  assert.deepEqual(result.preferences.interests, options.interests);
  assert.equal(result.preferences.name, undefined);
  assert.equal(result.preferences.bundleCount, 3);
  assert.equal(result.preferences.priority, "value");
  assert.equal(result.preferences.notes, "quiet");
  assert.equal(result.search, false);
});

test("tea is a specific product search instead of a broad food category", async () => {
  const { searchTermForInterest } = await import("../dist/questionnaire.mjs");
  assert.equal(searchTermForInterest("food:tea"), "tea sampler gift set");
});
