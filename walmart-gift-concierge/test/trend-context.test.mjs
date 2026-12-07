import assert from "node:assert/strict";
import test from "node:test";
import { trendViewsFor } from "../dist/trend-context.mjs";

test("coffee answers select the archived coffee series without quiet fallbacks", () => {
  const views = trendViewsFor(["food:coffee"]);
  assert.equal(views.length, 1);
  assert.equal(views[0].batchId, "lifestyle");
  assert.deepEqual(views[0].series.map(row => row.term), ["coffee gift set"]);
  assert.deepEqual(views[0].interests, ["Coffee"]);
  assert.deepEqual(trendViewsFor(["food:tea"]), []);
  assert.deepEqual(trendViewsFor(["flexible"]), []);
});

test("multiple interests keep independent Google Trends batches separate", () => {
  const views = trendViewsFor(["food:coffee", "gaming:pc-gaming"]);
  assert.deepEqual(views.map(view => view.batchId), ["lifestyle", "gaming"]);
  assert.deepEqual(views[1].series.map(row => row.term), ["gaming mouse", "gaming keyboard"]);
  assert.equal(views[1].featured, "gaming mouse");
});

test("a ranked keyword can highlight a matching series but cannot override answers", () => {
  const [view] = trendViewsFor(["gaming"], ["coffee gift set", "gaming headset"]);
  assert.equal(view.featured, "gaming headset");
  assert.equal(view.series.length, 4);
  assert.deepEqual(trendViewsFor(["pets"], ["gaming headset"]), []);
});
