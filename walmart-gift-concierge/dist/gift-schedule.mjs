export const scheduleKinds = { purchase: "Purchase", delivery: "Delivery", occasion: "Occasion", task: "Other task", "gift-plan": "Gift plan" };
export const giftScheduleStorageKey = "giftConciergeSchedule";

export function giftPlanTitle(plan) {
  if (plan.recipientKey === "") return "Gift plan";
  const prefix = plan.items.length === 1 ? "Gift" : "Gifts";
  return `${prefix} for ${plan.recipient}`.slice(0, 100);
}

export function localDateKey(now = new Date()) {
  return [String(now.getFullYear()).padStart(4, "0"), now.getMonth() + 1, now.getDate()]
    .map(part => String(part).padStart(2, "0")).join("-");
}

function dateKey(date) {
  return date.getUTCFullYear() >= 1 && date.getUTCFullYear() <= 9999 ? date.toISOString().slice(0, 10) : "";
}

export function isScheduleDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return dateKey(new Date(value + "T00:00:00Z")) === value;
}

function asDate(value) {
  return new Date(value + "T00:00:00Z");
}

export function addDays(value, amount) {
  const date = asDate(value);
  date.setUTCDate(date.getUTCDate() + amount);
  return dateKey(date);
}

export function moveMonth(value, amount) {
  const date = asDate(value);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + amount + 1, 0);
  date.setUTCDate(Math.min(day, date.getUTCDate()));
  return dateKey(date);
}

export function weekDays(value) {
  const day = asDate(value).getUTCDay();
  return Array.from({ length: 7 }, (_, index) => addDays(value, index - day));
}

export function calendarDays(value) {
  const first = value.slice(0, 7) + "-01";
  const day = asDate(first).getUTCDay();
  return Array.from({ length: 42 }, (_, index) => addDays(first, index - day));
}

function normalizeGiftPlan(value) {
  if (!value || typeof value.recipient !== "string" || !value.recipient.trim() ||
      typeof value.message !== "string" || value.message.length > 400 ||
      !Array.isArray(value.items) || !value.items.length) return null;
  const { recipient, message, items } = value;
  if (!items.every(item => item && typeof item.name === "string" && item.name.trim() &&
      Number.isSafeInteger(item.priceCents) && item.priceCents >= 0)) return null;
  const plan = { recipient: recipient.trim(), message, items: items.map(({ name, priceCents }) => ({ name: name.trim(), priceCents })) };
  if (typeof value.recipientKey === "string") plan.recipientKey = value.recipientKey;
  if (typeof value.relationship === "string") plan.relationship = value.relationship;
  return plan;
}

export function giftScheduleItem(value) {
  if (!value || typeof value.id !== "string" || !value.id || typeof value.title !== "string") return null;
  const title = value.title.trim();
  const time = value.time ?? "";
  const date = value.date ?? "";
  const undatedGift = value.kind === "gift-plan" && date === "" && time === "";
  if (!title || title.length > 100 || (!isScheduleDate(date) && !undatedGift) ||
      typeof time !== "string" || (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) ||
      !Object.hasOwn(scheduleKinds, value.kind)) return null;
  const entry = { id: value.id, title, date, time, kind: value.kind, completed: value.completed === true };
  if (value.kind === "gift-plan") {
    const giftPlan = normalizeGiftPlan(value.giftPlan);
    if (!giftPlan) return null;
    entry.giftPlan = giftPlan;
  }
  return entry;
}

export function saveScheduleItem(items, value) {
  const item = giftScheduleItem(value);
  if (!item) return items;
  return [...items.filter(entry => entry.id !== item.id), item];
}
