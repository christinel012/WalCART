// Preference cards: what we remember about a recipient (or, with no recipient, the shopper's own gifting style).
// Entries the shopper stated are active at once; entries the agent inferred wait as "pending" until confirmed.
import { interestLabel } from "./brief.mjs";
import { MONTH_NAMES, parseDateText } from "./calendar.mjs";

export const RECIPIENT_SECTIONS = ["likes", "dislikes", "owns", "dates", "notes"];
export const SHOPPER_SECTIONS = ["style", "message_sample"];
const SOURCES = new Set(["questionnaire", "shopper_said", "inferred", "button", "gift"]);
const clean = value => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 160);

export function listEntries(db, userId, recipientId, { includePending = true } = {}) {
  const statuses = includePending ? "('active','pending')" : "('active')";
  const rows = recipientId == null
    ? db.prepare(`SELECT * FROM card_entries WHERE user_id = ? AND recipient_id IS NULL AND status IN ${statuses} ORDER BY id`).all(userId)
    : db.prepare(`SELECT * FROM card_entries WHERE user_id = ? AND recipient_id = ? AND status IN ${statuses} ORDER BY id`).all(userId, recipientId);
  return rows.map(r => ({ id: r.id, section: r.section, value: r.value, source: r.source, status: r.status, date: r.created_at }));  // UTC date and time; the page shows it in the shopper's own time zone
}

/** keepRemoved: an entry the shopper removed from this card is not added back (a story's replay keeps their changes). */
export function addEntry(db, { userId, recipientId = null, section, value, source, status, sessionId = null, keepRemoved = false }) {
  const sections = recipientId == null ? SHOPPER_SECTIONS : RECIPIENT_SECTIONS;
  value = clean(value);
  if (!sections.includes(section)) return { error: `section must be one of: ${sections.join(", ")}` };
  if (!value) return { error: "value is empty" };
  if (!SOURCES.has(source)) source = "inferred";
  const same = listEntries(db, userId, recipientId).find(e => e.section === section && e.value.toLowerCase() === value.toLowerCase());
  if (same) return { entry: same, duplicate: true };
  if (keepRemoved && recipientId != null && db.prepare("SELECT 1 FROM card_entries WHERE user_id = ? AND recipient_id = ? AND section = ? AND lower(value) = lower(?) AND status = 'removed' LIMIT 1")
    .get(userId, recipientId, section, value)) return { removed: true };
  // A date's kind, month and day are read from its words, for the gift calendar.
  const date = section === "dates" ? parseDateText(value) : { kind: null, month: null, day: null };
  const info = db.prepare("INSERT INTO card_entries (user_id, recipient_id, section, value, source, status, session_id, date_kind, date_month, date_day) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(userId, recipientId, section, value, source, status ?? (source === "inferred" ? "pending" : "active"), sessionId, date.kind, date.month, date.day);
  return { entry: { id: Number(info.lastInsertRowid), section, value, source, status: status ?? (source === "inferred" ? "pending" : "active") } };
}

/**
 * A date added on the calendar: on a recipient's card (or, with no one chosen, the shopper's own), with its kind and
 * month and day as given. The words say it too, so the card reads well: "Our anniversary, March 3".
 */
export function addDateEntry(db, { userId, recipientId = null, label, kind, month, day }) {
  const value = clean(`${label}, ${MONTH_NAMES[month - 1]} ${day}`);
  const info = db.prepare(`INSERT INTO card_entries (user_id, recipient_id, section, value, source, status, date_kind, date_month, date_day)
    VALUES (?, ?, 'dates', ?, 'shopper_said', 'active', ?, ?, ?)`).run(userId, recipientId, value, kind, month, day);
  return { id: Number(info.lastInsertRowid), value };
}

function ownEntry(db, userId, entryId) {
  return db.prepare("SELECT * FROM card_entries WHERE id = ? AND user_id = ?").get(entryId, userId);
}

export function setEntryStatus(db, userId, entryId, status) {
  const row = ownEntry(db, userId, entryId);
  if (!row) return { error: "entry not found" };
  db.prepare("UPDATE card_entries SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, entryId);
  return { entry: { ...row, status } };
}

export function editEntry(db, userId, entryId, value) {
  const row = ownEntry(db, userId, entryId);
  value = clean(value);
  if (!row) return { error: "entry not found" };
  if (!value) return { error: "value is empty" };
  db.prepare("UPDATE card_entries SET value = ?, updated_at = datetime('now') WHERE id = ?").run(value, entryId);
  if (row.section === "dates") {
    const date = parseDateText(value);
    db.prepare("UPDATE card_entries SET date_kind = ?, date_month = ?, date_day = ? WHERE id = ?").run(date.kind, date.month, date.day, entryId);
  }
  return { entry: { ...row, value } };
}

/** Apply a batch of changes from the agent. Returns what happened to each, for the UI and for the model. */
export function applyChanges(db, { userId, recipientId, sessionId, changes }) {
  return (Array.isArray(changes) ? changes : []).slice(0, 12).map(change => {
    const source = change.source === "shopper_said" ? "shopper_said" : "inferred";
    if (change.op === "add") {
      const result = addEntry(db, { userId, recipientId, section: change.section, value: change.value, source, sessionId });
      return result.error ? { op: "add", error: result.error } : { op: "add", ...result.entry, duplicate: Boolean(result.duplicate) };
    }
    const entryId = Number(change.entry_id);
    const row = Number.isInteger(entryId) ? ownEntry(db, userId, entryId) : null;
    if (!row || (row.recipient_id ?? null) !== (recipientId ?? null)) return { op: change.op, error: "entry_id not found on this card" };
    if (change.op === "remove") {
      setEntryStatus(db, userId, entryId, "removed");
      return { op: "remove", id: entryId, section: row.section, value: row.value };
    }
    if (change.op === "edit") {
      const result = editEntry(db, userId, entryId, change.value);
      return result.error ? { op: "edit", error: result.error } : { op: "edit", id: entryId, section: row.section, value: result.entry.value, previous: row.value };
    }
    return { op: change.op, error: "op must be add, remove or edit" };
  });
}

export function giftHistory(db, userId, recipientId) {
  if (recipientId == null) return [];
  return db.prepare("SELECT item_id, title, price, occasion, image, url, chosen_at FROM gifts WHERE user_id = ? AND recipient_id = ? ORDER BY chosen_at DESC").all(userId, recipientId)
    .map(g => ({ itemId: g.item_id, title: g.title, price: g.price, occasion: g.occasion, image: g.image, url: g.url, date: g.chosen_at }));
}

/** Age is stored with the day it was recorded, so the card stays right next year. */
export function currentAge(recipient, today = new Date()) {
  if (recipient?.age == null) return null;
  const recorded = recipient.age_recorded_on ? new Date(recipient.age_recorded_on) : today;
  return recipient.age + Math.max(0, Math.floor((today - recorded) / (365.25 * 24 * 3600 * 1000)));
}

/** The card as the model sees it: no name, grouped by section, with entry ids so it can edit them. */
export function cardForModel(db, userId, recipientId) {
  // The shopper's own card goes only as their gifting style: dates they keep for themselves on the calendar stay here.
  const entries = listEntries(db, userId, recipientId).filter(e => recipientId != null || SHOPPER_SECTIONS.includes(e.section));
  const card = {};
  for (const entry of entries) {
    (card[entry.section] ??= []).push({ entry_id: entry.id, value: entry.value, ...(entry.status === "pending" ? { unconfirmed: true } : {}) });
  }
  return card;
}

/**
 * First draft of a recipient card from the questionnaire. Everything starts pending until the shopper saves it. A story's
 * own card (story: true) takes them at once, and never adds back what the shopper removed from it; owns is what the
 * story says the recipient already has (only a story gives it; an ordinary chat's free text is not read for it).
 */
export function draftFromAnswers(db, { userId, recipientId, sessionId, answers, story = false, owns = [] }) {
  const add = (section, value, source = "questionnaire") =>
    addEntry(db, { userId, recipientId, section, value, source, status: story ? "active" : "pending", sessionId, keepRemoved: story });
  for (const thing of owns) add("owns", thing);
  for (const path of answers.interests ?? []) add("likes", interestLabel(path) === path ? path : `${interestLabel(path)} (${path.split("/")[0]})`);
  if (answers.custom_interest) add("likes", answers.custom_interest);
  if (answers.preferences) add("notes", answers.preferences);
  if (answers.exclusions) add("dislikes", answers.exclusions);
  if (answers.occasion === "Birthday" && /^\d{4}-\d{2}-\d{2}$/.test(answers.delivery_deadline ?? "")) {
    add("dates", `Birthday around ${new Date(answers.delivery_deadline + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}`);
  }
}

/** A product's short name, as card entries use it: the part before the first comma or dash, at most 70 characters. */
export const productShortName = name => String(name ?? "").split(/,| - | – /)[0].slice(0, 70);

/**
 * What a chat gave goes under "Already has": one entry per chosen product (source "gift"), in place of what this chat
 * added before. Pending until the shopper saves the card; a story's own card takes them at once and keeps removals.
 */
export function draftFromGifts(db, { userId, recipientId, sessionId, names, story = false }) {
  forgetGiftEntries(db, sessionId);
  for (const name of names) addEntry(db, { userId, recipientId, section: "owns", value: name, source: "gift", status: story ? "active" : "pending", sessionId, keepRemoved: story });
}
/** A chat's "gift" entries go with it (chosen again, replaced or deleted). One the shopper removed stays as a removal. */
export function forgetGiftEntries(db, sessionId) {
  db.prepare("DELETE FROM card_entries WHERE session_id = ? AND source = 'gift' AND status != 'removed'").run(sessionId);
}

/** Turn card-button clicks from the session into card entries. */
export function draftFromFeedback(db, { userId, recipientId, sessionId }) {
  const rows = db.prepare(`SELECT f.signal, p.product_json FROM item_feedback f
    JOIN session_products p ON p.session_id = f.session_id AND p.item_id = f.item_id WHERE f.session_id = ? ORDER BY f.id`).all(sessionId);
  for (const row of rows) {
    const product = JSON.parse(row.product_json);
    const short = productShortName(product.name);
    if (row.signal === "owns") addEntry(db, { userId, recipientId, section: "owns", value: short, source: "button", status: "pending", sessionId });
    if (row.signal === "like" && product.category) addEntry(db, { userId, recipientId, section: "likes", value: product.category, source: "button", status: "pending", sessionId });
  }
}

export function confirmPending(db, userId, recipientId) {
  db.prepare("UPDATE card_entries SET status = 'active', updated_at = datetime('now') WHERE user_id = ? AND recipient_id IS ? AND status = 'pending'").run(userId, recipientId);
  if (recipientId != null) db.prepare("UPDATE recipients SET has_card = 1, updated_at = datetime('now') WHERE id = ? AND user_id = ?").run(recipientId, userId);
}
