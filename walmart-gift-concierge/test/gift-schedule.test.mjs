import assert from "node:assert/strict";
import test from "node:test";
import { addDays, calendarDays, giftScheduleItem, moveMonth, saveScheduleItem, weekDays } from "../dist/gift-schedule.mjs";
import { groupRecipientMemory } from "../dist/recipient-memory.mjs";

test("calendar and schedule use local date keys through leap-day and year boundaries", () => {
  assert.equal(moveMonth("2028-01-31", 1), "2028-02-29");
  assert.equal(moveMonth("2026-01-31", 1), "2026-02-28");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(calendarDays("2026-12-06").at(0), "2026-11-29");
  assert.equal(calendarDays("2026-12-06").length, 42);
  assert.deepEqual(weekDays("2026-12-31").slice(-2), ["2027-01-01", "2027-01-02"]);
});

test("a new schedule item can be edited in place and retains its completion state", () => {
  const entry = giftScheduleItem({ id: "sample", title: "  Buy coffee ", date: "2026-12-15", time: "09:30", kind: "purchase" });
  assert.equal(entry.title, "Buy coffee");
  const updated = saveScheduleItem([entry], { ...entry, date: "2026-12-16", completed: true });
  assert.deepEqual(updated, [{ ...entry, date: "2026-12-16", completed: true }]);
});

test("invalid dates, times and unchecked event kinds cannot enter the schedule", () => {
  const base = { id: "sample", title: "Gift", date: "2026-02-28", time: "", kind: "occasion" };
  assert.equal(giftScheduleItem({ ...base, date: "2026-02-29" }), null);
  assert.equal(giftScheduleItem({ ...base, time: "24:00" }), null);
  assert.equal(giftScheduleItem({ ...base, kind: "other" }), null);
  assert.equal(giftScheduleItem(base).time, "");
});

test("saving a gift plan again updates one entry and keeps the selected gifts and message", () => {
  const giftPlan = {
    recipient: "Maya",
    items: [{ name: "Tea sampler", priceCents: 1234 }, { name: "Mug", priceCents: 1999 }],
    message: "Happy birthday!"
  };
  const draft = { id: "gift-1", title: "Gifts for Maya", date: "2026-12-15", kind: "gift-plan", giftPlan };
  const purchase = giftScheduleItem({ id: "old", title: "Buy tape", date: "2026-12-13", kind: "purchase" });
  const first = saveScheduleItem([purchase], draft);
  const updated = saveScheduleItem(first, { ...draft, date: "2026-12-16" });
  assert.deepEqual(updated, [purchase, { ...draft, date: "2026-12-16", time: "", completed: false }]);
  assert.equal(giftScheduleItem({ ...draft, giftPlan: { ...giftPlan, items: [] } }), null);
  assert.equal(giftScheduleItem({ ...draft, giftPlan: { ...giftPlan, items: [{ name: "Mug", priceCents: -1 }] } }), null);
});

test("only gift plans may omit a date and keep their recipient identity on reschedule", () => {
  const draft = {
    id: "no-date", title: "Gift for Maya", date: "", kind: "gift-plan",
    giftPlan: { recipient: "Maya", recipientKey: '["maya","friend"]', relationship: "friend",
      items: [{ name: "Book", priceCents: 1299 }], message: "" }
  };
  assert.deepEqual(giftScheduleItem(draft), { ...draft, time: "", completed: false });
  assert.equal(giftScheduleItem({ ...draft, time: "12:00" }), null);
  assert.equal(giftScheduleItem({ ...draft, date: "2026-02-29" }), null);
  assert.equal(giftScheduleItem({ ...draft, kind: "purchase" }), null);
  assert.equal(saveScheduleItem([giftScheduleItem(draft)], { ...draft, date: "2026-12-25" })[0].giftPlan.recipientKey,
    draft.giftPlan.recipientKey);
});

test("memory groups plans, preferences and history by recipient identity and keeps legacy plans", () => {
  const friend = '["maya","friend"]';
  const parent = '["maya","parent"]';
  const makePlan = (id, key) => ({ id, giftPlan: { recipient: "Maya", ...(key ? { recipientKey: key } : {}) } });
  const plans = [makePlan("friend-plan", friend), makePlan("parent-plan", parent), makePlan("legacy")];
  const preferences = { recipient: { name: "Maya", relationship: "friend" }, recipientStyles: { [friend]: { name: "Maya", style: { budget: 42 } } } };
  const history = [{ recipient: parent, name: "Maya", relationship: "parent", title: "Tea", status: "purchased" }];
  const byKey = new Map(groupRecipientMemory(plans, preferences, history).map(group => [group.key, group]));
  assert.equal(byKey.size, 3);
  assert.deepEqual(byKey.get(friend).plans.map(plan => plan.id), ["friend-plan"]);
  assert.equal(byKey.get(friend).style.budget, 42);
  assert.equal(byKey.get(friend).history.length, 0);
  assert.equal(byKey.get(parent).history[0].title, "Tea");
  assert.equal(byKey.get('["maya",""]').plans[0].id, "legacy");
});
