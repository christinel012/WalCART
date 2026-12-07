import assert from "node:assert/strict";
import test from "node:test";
import { trendBatches, trendWeeks } from "../dist/trend-observations.mjs";
import { galaxyReading, historyPoints } from "../dist/trend-galaxy.mjs";

test("galaxy data uses every complete week and keeps batches separate", () => {
  assert.equal(trendWeeks.length, 51);
  assert.equal(trendWeeks[0], "2025-12-07");
  assert.equal(trendWeeks.at(-1), "2026-11-22");
  assert.equal(trendBatches.length, 8);
  for (const batch of trendBatches) {
    assert.equal(batch.series.length, 4);
    for (const { values } of batch.series) {
      assert.equal(values.length, trendWeeks.length);
      assert(values.every(value => Number.isInteger(value) && value >= 0 && value <= 100));
    }
  }
  assert.equal(trendBatches.find(batch => batch.id === "gaming").series[1].values[0], 10);
});

test("nodes encode the exact interest and the change from the previous archived week", () => {
  const values = [0, 25, 100, 25, 25];
  assert.deepEqual(galaxyReading(values, 0), { value: 0, delta: null, direction: "unavailable", size: 0 });
  assert.deepEqual(galaxyReading(values, 1), { value: 25, delta: 25, direction: "up", size: 0.5 });
  assert.deepEqual(galaxyReading(values, 2), { value: 100, delta: 75, direction: "up", size: 1 });
  assert.deepEqual(galaxyReading(values, 3), { value: 25, delta: -75, direction: "down", size: 0.5 });
  assert.deepEqual(galaxyReading(values, 4), { value: 25, delta: 0, direction: "flat", size: 0.5 });
});

test("the history chart draws one point per week on a fixed 0–100 scale", () => {
  assert.deepEqual(historyPoints([0, 25, 100]), [[32, 106], [191, 82], [350, 10]]);
  const gaming = trendBatches.find(batch => batch.id === "gaming").series[1];
  assert.equal(historyPoints(gaming.values).length, trendWeeks.length);
});
