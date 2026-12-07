import assert from "node:assert/strict";
import test from "node:test";

const original = {
  budget: 75, interests: ["gaming:accessories"], occasion: "any", priority: "meaning",
  exclusions: "", notes: "", giftFormat: "individual", bundleCount: 1
};

test("a chat message merges budget, exclusions and preferences without changing the original", async () => {
  const { refinePreferences } = await import("../dist/refinement.mjs");
  const result = refinePreferences("Keep it under $50 and avoid wired, prefer wireless", original);
  assert.equal(result.preferences.budget, 50);
  assert.equal(result.preferences.exclusions, "wired");
  assert.equal(result.preferences.notes, "wireless");
  assert.equal(result.unhandled.length, 0);
  assert.equal(result.search, true);
  assert.equal(original.budget, 75);
  assert.equal(refinePreferences("Could you keep it below $42?", original).preferences.budget, 42);
});

test("refinements distinguish new searches from local reranking and support common Chinese requests", async () => {
  const { refinePreferences } = await import("../dist/refinement.mjs");
  const next = refinePreferences("不要有线，优先无线，换成五件套", original);
  assert.equal(next.preferences.notes, "wireless");
  assert.equal(next.preferences.exclusions, "wired");
  assert.equal(next.preferences.bundleCount, 5);
  assert.equal(next.search, false);
  const interest = refinePreferences("Switch to Coffee", original);
  assert.deepEqual(interest.preferences.interests, ["food:coffee"]);
  assert.equal(interest.search, true);
});

test("unknown or negated requests never silently change filters", async () => {
  const { refinePreferences } = await import("../dist/refinement.mjs");
  const result = refinePreferences("Can you guarantee delivery tomorrow?", original);
  assert.deepEqual(result.preferences, original);
  assert.equal(result.unhandled.length, 1);
  assert.equal(result.search, false);
  const excluded = refinePreferences("Don't show coffee", original);
  assert.deepEqual(excluded.preferences.interests, original.interests);
  assert.equal(excluded.preferences.exclusions, "coffee");
  assert.deepEqual(refinePreferences("Don't change my budget to $10", original).preferences, original);
  assert.deepEqual(refinePreferences("Under $5", original).preferences, original);
});
