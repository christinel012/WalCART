import assert from "node:assert/strict";
import test from "node:test";
import { applyChatPatch, refinementDiff } from "../dist/refinement.mjs";
import { matchesTrendKeyword } from "../dist/trends.mjs";

test("chat changes expose exact prior and effective values, including bundle size and cleared text", () => {
  const before = { budget: 75, interests: ["gaming"], notes: "wired", giftFormat: "individual", bundleCount: 1 };
  const { preferences } = applyChatPatch(before, { budget: 50.25, notes: "", bundleCount: 3 });
  assert.deepEqual(refinementDiff(before, preferences), [
    { label: "Budget", before: "$75.00", after: "$50.25" },
    { label: "Preferences", before: "wired", after: "None" },
    { label: "Gift format", before: "Individual gifts", after: "3-item bundle" }
  ]);
  assert.deepEqual(refinementDiff(before, before), []);
});

test("related products match curated keyword titles without requiring a ranking bonus", () => {
  assert.equal(matchesTrendKeyword({ name: "Wireless Gaming Headsets" }, "gaming headset"), true);
  assert.equal(matchesTrendKeyword({ name: "Replacement for Gaming Headset" }, "gaming headset"), false);
  assert.equal(matchesTrendKeyword({ name: "Holiday Coffee Sampler Gift Set" }, "coffee gift set"), true);
  assert.equal(matchesTrendKeyword({ name: "Wireless Gaming Mouse" }, "gaming headset"), false);
});
