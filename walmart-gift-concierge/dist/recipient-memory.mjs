import { recipientKey } from "./gift-logic.mjs";
import { giftPlanTitle } from "./gift-schedule.mjs";
import { interestLabel } from "./questionnaire.mjs";

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" });
const priorities = { meaning: "Personal fit", value: "Best value", speed: "Fast arrival" };
export const cardDesignsKey = "giftConciergeCardDesigns";

function loadCardDesigns() {
  try {
    const value = JSON.parse(localStorage.getItem(cardDesignsKey));
    return new Map(Object.entries(value ?? {}));
  } catch { return new Map(); }
}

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

export function renameRecipientRecords({ plans, preferences, history, designs }, recipient, rawName) {
  const name = rawName.trim();
  if (!name || name.length > 40) return { error: "Enter a name up to 40 characters." };
  const previousKey = recipient.key;
  const relationship = recipient.relationship || "Other";
  const key = recipientKey(name, relationship);
  const groups = groupRecipientMemory(plans.filter(plan => plan.giftPlan), preferences, history);
  if (!groups.some(group => group.key === previousKey)) return { error: "This recipient is no longer in memory." };
  if (key !== previousKey && groups.some(group => group.key === key)) {
    return { error: "A recipient with this name and relationship already exists." };
  }

  const updatedPlans = plans.map(plan => {
    const old = plan.giftPlan;
    if (!old || (old.recipientKey ?? recipientKey(old.recipient, "")) !== previousKey) return plan;
    const giftPlan = { ...old, recipient: name, recipientKey: key, relationship };
    const autoTitle = plan.title === giftPlanTitle(old) ||
      previousKey === "" && ["Gift for your recipient", "Gifts for your recipient"].includes(plan.title);
    return { ...plan, giftPlan, title: autoTitle ? giftPlanTitle(giftPlan) : plan.title };
  });
  const updatedHistory = history.map(entry => entry.recipient === previousKey
    ? { ...entry, name, relationship, recipient: key } : entry);

  const profile = preferences.recipient;
  const updatedPreferences = { ...preferences };
  if (profile?.name && recipientKey(profile.name, profile.relationship) === previousKey) {
    updatedPreferences.recipient = { ...profile, name, relationship };
  }
  if (Object.hasOwn(preferences.recipientStyles ?? {}, previousKey)) {
    const styles = { ...preferences.recipientStyles };
    const style = styles[previousKey];
    delete styles[previousKey];
    styles[key] = { ...style, name };
    updatedPreferences.recipientStyles = styles;
  }
  const updatedDesigns = { ...designs };
  if (Object.hasOwn(updatedDesigns, previousKey)) {
    const design = updatedDesigns[previousKey];
    delete updatedDesigns[previousKey];
    updatedDesigns[key] = design;
  }
  return { key, name, relationship, plans: updatedPlans, history: updatedHistory, preferences: updatedPreferences, designs: updatedDesigns };
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
}

export function createRecipientMemory({ load, formatPrice, relationshipLabel, showCalendar, openPlan, shopFor, rename }) {
  const get = id => document.getElementById(id);
  const picker = get("memory-recipient");
  const cover = get("memory-greeting-card");
  const details = get("memory-card-details");
  const editName = get("memory-edit-name");
  const nameForm = get("memory-rename-form");
  const nameInput = get("memory-rename-input");
  const nameStatus = get("memory-rename-status");
  const designButtons = [...document.querySelectorAll("[data-card-design]")];
  const validDesigns = new Set(designButtons.map(button => button.dataset.cardDesign));
  let activeRecipient;

  function showRename(open) {
    nameForm.hidden = !open;
    editName.setAttribute("aria-expanded", String(open));
    nameInput.removeAttribute("aria-invalid");
    nameStatus.textContent = "";
  }

  function setDetails(open) {
    details.hidden = !open;
    cover.setAttribute("aria-expanded", String(open));
    const action = open ? "Hide details" : "View details";
    get("memory-card-action").textContent = action;
    if (activeRecipient) cover.setAttribute("aria-label", `${action} for ${activeRecipient.name}`);
    if (!open) showRename(false);
  }

  function showDesign(design) {
    cover.dataset.design = validDesigns.has(design) ? design : "ribbon";
    for (const button of designButtons) {
      button.setAttribute("aria-pressed", String(button.dataset.cardDesign === cover.dataset.design));
    }
  }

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
      const note = element("blockquote", message);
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

  function render(planId, selectedKey = picker.value) {
    const { plans, preferences, history } = load();
    const groups = groupRecipientMemory(plans, preferences, history);
    const focusedPlan = document.activeElement?.dataset.planId;
    const group = groups.find(entry => planId && entry.plans.some(plan => plan.id === planId))
      ?? groups.find(entry => entry.key === selectedKey) ?? groups[0];
    activeRecipient = group;
    get("recipient-memory-empty").hidden = Boolean(group);
    get("recipient-memory-content").hidden = !group;
    if (!group) {
      setDetails(false);
      return;
    }
    get("memory-recipient-field").hidden = groups.length === 1;

    const options = groups.map(({ key, name, relationship }) => {
      const label = relationshipLabel(relationship, key);
      const option = element("option", label ? `${name} · ${label}` : name);
      option.value = key;
      return option;
    });
    picker.replaceChildren(...options);
    picker.value = group.key;
    cover.setAttribute("aria-label", `${details.hidden ? "View details" : "Hide details"} for ${group.name}`);
    get("memory-card-name").textContent = group.name;
    get("memory-card-meta").textContent = [
      relationshipLabel(group.relationship, group.key),
      Number.isInteger(group.profile?.ageYears) ? `Age ${group.profile.ageYears}` : ""
    ].filter(Boolean).join(" · ");
    showDesign(loadCardDesigns().get(group.key));
    get("memory-shop").textContent = group.key ? `Find a gift for ${group.name}` : "Start a gift search";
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
      (focus ?? (groups.length > 1 ? picker : cover)).focus({ preventScroll: true });
    }
  }

  for (const button of designButtons) {
    button.addEventListener("click", () => {
      if (!activeRecipient) return;
      showDesign(button.dataset.cardDesign);
      const designs = loadCardDesigns();
      designs.set(activeRecipient.key, cover.dataset.design);
      try { localStorage.setItem(cardDesignsKey, JSON.stringify(Object.fromEntries(designs))); }
      catch { /* Card design remains selected for the open view. */ }
    });
  }
  get("memory-shop").addEventListener("click", () => {
    if (activeRecipient) shopFor(activeRecipient);
  });
  cover.addEventListener("click", () => setDetails(details.hidden));
  get("memory-close-details").addEventListener("click", () => {
    setDetails(false);
    cover.focus({ preventScroll: true });
  });
  editName.addEventListener("click", () => {
    if (!activeRecipient) return;
    const open = nameForm.hidden;
    showRename(open);
    if (!open) return;
    nameInput.value = activeRecipient.key ? activeRecipient.name : "";
    nameInput.focus();
    nameInput.select();
  });
  nameInput.addEventListener("input", () => {
    nameInput.removeAttribute("aria-invalid");
    nameStatus.textContent = "";
  });
  get("memory-cancel-rename").addEventListener("click", () => {
    showRename(false);
    editName.focus();
  });
  nameForm.addEventListener("submit", event => {
    event.preventDefault();
    if (!activeRecipient) return;
    const result = rename(activeRecipient, nameInput.value);
    if (result.error) {
      nameStatus.textContent = result.error;
      nameInput.setAttribute("aria-invalid", "true");
      nameInput.focus();
      return;
    }
    showRename(false);
    render(undefined, result.key);
    nameStatus.textContent = "Recipient name updated.";
    editName.focus({ preventScroll: true });
  });
  picker.addEventListener("change", () => {
    setDetails(false);
    render();
  });
  return { render, collapse: () => setDetails(false) };
}
