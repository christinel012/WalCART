import assert from "node:assert/strict";
import test from "node:test";
import * as logic from "../dist/gift-logic.mjs";

test("purchase memory is scoped to the recipient and survives catalog changes", () => {
  const sister = logic.recipientKey(" Maya ", "sister");
  const friend = logic.recipientKey("maya", "friend");
  assert.equal(logic.recipientKey("maya", "sister"), sister);
  assert.equal(logic.recipientKey("", "friend"), "");
  const coffee = { id: "coffee-set", sourceUrl: "https://business.walmart.com/ip/Coffee-Gift/123" };
  const liveCoffee = { id: "123", sourceUrl: "https://www.walmart.com/ip/123" };
  const tea = { id: "456" };
  const history = [{ recipient: sister, product: logic.giftKey(coffee), status: "purchased" },
    { recipient: sister, product: logic.giftKey(tea), status: "saved" }];
  assert.deepEqual(logic.partitionGiftCandidates([liveCoffee, tea], history, sister), {
    eligible: [tea], excluded: [liveCoffee]
  });
  assert.deepEqual(logic.partitionGiftCandidates([liveCoffee, tea], history, friend), {
    eligible: [liveCoffee, tea], excluded: []
  });
  assert.deepEqual(logic.partitionGiftCandidates([liveCoffee, tea], [], sister), {
    eligible: [liveCoffee, tea], excluded: []
  });
});
