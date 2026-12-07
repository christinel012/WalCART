import { recipientKey } from "./gift-logic.mjs";
import { interestLabel } from "./questionnaire.mjs";

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const priorities = { meaning: "Personal fit", value: "Best value", speed: "Fast arrival" };

export function groupRecipientMemory(plans, preferences, history) {
  const groups = new Map();
  function group(key, name, relationship = "") {
    if (!groups.has(key)) groups.set(key, { key, name, relationship, plans: [], history: [] });
    const entry = groups.get(key);
    if (relationship) entry.relationship = relationship;
    return entry;
  }
  for (const [key, profile] of Object.entries(preferences.recipientStyles ?? {})) {
    if (profile?.name) group(key, profile.name).style = profile.style;
  }
  const profile = preferences.recipient;
  if (profile?.name) {
    group(recipientKey(profile.name, profile.relationship), profile.name, profile.relationship).profile = profile;
  }
  for (const entry of history) {
    group(entry.recipient, entry.name, entry.relationship).history.push(entry);
  }
  for (const plan of plans) {
    const { recipient, relationship, recipientKey: key } = plan.giftPlan;
    const groupKey = key ?? recipientKey(recipient, "");
    group(groupKey, groupKey === "" ? "Unnamed recipient" : recipient, relationship).plans.unshift(plan);
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

export function createRecipientMemory({ load, formatPrice, relationshipLabel, showCalendar, openPlan }) {
  const get = id => document.getElementById(id);
  const picker = get("memory-recipient");

  function planCard(plan) {
    const { items, message } = plan.giftPlan;
    const card = element("article");
    card.className = "memory-plan";
    const title = element("h3", plan.title);
    const date = plan.date ? `Needed by ${dateFormat.format(new Date(plan.date + "T00:00:00Z"))}` : "No planning date";
    const dateLine = element("p", date + (plan.completed ? " · Complete" : ""));
    dateLine.className = "field-help";
    const list = element("ul");
    list.replaceChildren(...items.map(item => element("li", `${item.name} · ${formatPrice(item.priceCents / 100)}`)));
    const subtotal = items.reduce((sum, item) => sum + item.priceCents, 0);
    card.append(title, dateLine, list, element("strong", `Item subtotal ${formatPrice(subtotal / 100)}`));
    if (message) {
      const note = element("p", message);
      note.className = "memory-gift-message";
      card.append(note);
    }
    const actions = element("div");
    actions.className = "confirmation-actions";
    const edit = element("button", "Edit plan details");
    edit.type = "button";
    edit.className = "secondary-button";
    edit.dataset.planId = plan.id;
    edit.addEventListener("click", () => openPlan(plan));
    actions.append(edit);
    if (plan.date) {
      const calendar = element("button", "View in Calendar");
      calendar.type = "button";
      calendar.className = "secondary-button";
      calendar.addEventListener("click", () => showCalendar(plan.date));
      actions.append(calendar);
    }
    card.append(actions);
    return card;
  }

  function render(planId) {
    const { plans, preferences, history } = load();
    const groups = groupRecipientMemory(plans, preferences, history);
    const focusedPlan = document.activeElement?.dataset.planId;
    const group = groups.find(entry => planId && entry.plans.some(plan => plan.id === planId))
      ?? groups.find(entry => entry.key === picker.value) ?? groups[0];
    get("recipient-memory-empty").hidden = Boolean(group);
    get("recipient-memory-content").hidden = !group;
    if (!group) return;

    const options = groups.map(({ key, name, relationship }) => {
      const label = relationshipLabel(relationship, key);
      const option = element("option", label ? `${name} · ${label}` : name);
      option.value = key;
      return option;
    });
    picker.replaceChildren(...options);
    picker.value = group.key;
    get("memory-plans-empty").hidden = Boolean(group.plans.length);
    get("memory-plans").replaceChildren(...group.plans.map(planCard));

    const style = group.style;
    const interests = Array.isArray(group.profile?.interests) ? group.profile.interests.map(interestLabel).filter(Boolean) : [];
    const preferencesList = [
      interests.length ? ["Interests", interests.join(", ")] : null,
      group.profile?.notes ? ["Preferences", group.profile.notes] : null,
      group.profile?.exclusions ? ["Avoid", group.profile.exclusions] : null,
      Number.isFinite(style?.budget) ? ["Budget", formatPrice(style.budget)] : null,
      priorities[style?.priority] ? ["Priority", priorities[style.priority]] : null
    ].filter(Boolean);
    const preferenceRows = element("dl");
    for (const [label, value] of preferencesList) {
      preferenceRows.append(element("dt", label), element("dd", value));
    }
    get("memory-style").replaceChildren(preferencesList.length
      ? preferenceRows : element("p", "No questionnaire preferences saved for this recipient."));
    const list = element("ul");
    list.replaceChildren(...group.history.map(entry =>
      element("li", `${entry.title} · ${entry.status === "purchased" ? "Purchased" : "Saved"}`)));
    get("memory-history").replaceChildren(group.history.length ? list : element("p", "No saved or purchased gifts yet."));
    if (focusedPlan) {
      const focus = [...get("memory-plans").querySelectorAll("[data-plan-id]")].find(button => button.dataset.planId === focusedPlan);
      (focus ?? picker).focus({ preventScroll: true });
    }
  }

  picker.addEventListener("change", () => render());
  return { render };
}
