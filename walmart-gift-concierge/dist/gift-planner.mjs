import {
  addDays, calendarDays, giftScheduleItem, isScheduleDate, localDateKey, moveMonth,
  saveScheduleItem, scheduleKinds, weekDays
} from "./gift-schedule.mjs";

const storageKey = "giftConciergeSchedule";
const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "full", timeZone: "UTC" });
const monthFormat = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const shortDateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const weekdayFormat = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
const priceFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const formatDate = (key, format) => format.format(new Date(key + "T00:00:00Z"));
const formatTime = time => time ? timeFormat.format(new Date("2000-01-01T" + time + ":00Z")) : "All day";

function readPlans() {
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey));
    return Array.isArray(entries) ? entries.map(giftScheduleItem).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function writePlans(plans, status) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(plans));
    return true;
  } catch {
    status.textContent = "This browser could not save your schedule.";
    return false;
  }
}

function button(text, classes) {
  const control = document.createElement("button");
  control.type = "button";
  control.className = classes;
  control.textContent = text;
  return control;
}

function giftPlanTitle(plan) {
  if (plan.recipientKey === "") return "Gift plan";
  const prefix = plan.items.length === 1 ? "Gift" : "Gifts";
  return `${prefix} for ${plan.recipient}`.slice(0, 100);
}

export function createGiftPlanner({ showPlanner, onGiftPlansChange }) {
  const get = id => document.getElementById(id);
  const dialog = get("planner-editor");
  const form = get("planner-editor-form");
  const editorStatus = get("planner-editor-status");
  const status = get("planner-status");
  const add = get("planner-add");
  let selected = localDateKey();
  let editing = null;
  let fromResults = false;
  let returnFocus = null;

  function changeDate(date, focusDay = false) {
    if (!date) return;
    const monthChanged = selected.slice(0, 7) !== date.slice(0, 7);
    const entryOffset = date > selected ? 8 : -8;
    selected = date;
    status.textContent = "";
    render();
    if (monthChanged && matchMedia("(prefers-reduced-motion: no-preference)").matches) {
      get("planner-days").animate(
        [{ transform: `translateX(${entryOffset}px)`, opacity: .55 }, { transform: "translateX(0)", opacity: 1 }],
        { duration: 180, easing: "cubic-bezier(.16, 1, .3, 1)" }
      );
    }
    if (focusDay) get("planner-days").querySelector(`[data-day="${date}"]`)?.focus();
  }

  function renderCalendar(plans) {
    const today = localDateKey();
    const month = selected.slice(0, 7);
    get("planner-month").textContent = formatDate(selected, monthFormat);
    get("planner-prev-month").disabled = !moveMonth(selected, -1);
    get("planner-next-month").disabled = !moveMonth(selected, 1);
    const days = calendarDays(selected);
    const grid = get("planner-days");
    const counts = new Map();
    for (const plan of plans) counts.set(plan.date, (counts.get(plan.date) ?? 0) + 1);
    grid.replaceChildren();
    for (let offset = 0; offset < days.length; offset += 7) {
      const row = grid.insertRow();
      for (const day of days.slice(offset, offset + 7)) {
        const cell = row.insertCell();
        if (!day) continue;
        const control = button(String(Number(day.slice(8))), "planner-day");
        const count = counts.get(day) ?? 0;
        control.dataset.day = day;
        control.tabIndex = day === selected ? 0 : -1;
        control.classList.toggle("outside-month", !day.startsWith(month));
        control.setAttribute("aria-pressed", String(day === selected));
        control.setAttribute("aria-label", formatDate(day, dateFormat) + (count ? `, ${count} ${count === 1 ? "plan" : "plans"}` : ""));
        if (day === today) control.setAttribute("aria-current", "date");
        if (count) {
          const marker = document.createElement("span");
          marker.className = "planner-day-count";
          marker.textContent = String(count);
          marker.setAttribute("aria-hidden", "true");
          control.append(marker);
        }
        cell.append(control);
      }
    }
  }

  function renderAgenda(plans) {
    const list = get("planner-day-list");
    const dayPlans = plans.filter(plan => plan.date === selected);
    get("planner-day-title").textContent = formatDate(selected, dateFormat);
    get("planner-empty").hidden = dayPlans.length > 0;
    list.replaceChildren();
    for (const plan of dayPlans) {
      const item = document.createElement("li");
      const main = document.createElement("div");
      const title = document.createElement("strong");
      const metadata = document.createElement("small");
      const actions = document.createElement("div");
      title.textContent = plan.title;
      metadata.textContent = [scheduleKinds[plan.kind], formatTime(plan.time), plan.completed ? "Complete" : ""].filter(Boolean).join(" · ");
      main.append(title, metadata);
      const edit = button("Edit", "secondary-button agenda-action");
      edit.setAttribute("aria-label", "Edit " + plan.title);
      edit.addEventListener("click", () => openEditor(plan));
      const complete = button(plan.completed ? "Reopen" : "Mark done", "secondary-button agenda-action");
      complete.setAttribute("aria-label", (plan.completed ? "Reopen " : "Mark done: ") + plan.title);
      complete.addEventListener("click", () => {
        const entries = readPlans();
        const current = entries.find(entry => entry.id === plan.id);
        if (!current) { render(); add.focus(); return; }
        if (!writePlans(saveScheduleItem(entries, { ...current, completed: !current.completed }), status)) return;
        render();
        list.querySelectorAll("li")[dayPlans.indexOf(plan)]?.querySelector("button:last-child")?.focus();
        status.textContent = current.completed ? "Plan reopened." : "Plan completed.";
      });
      actions.append(edit, complete);
      item.classList.toggle("plan-done", plan.completed);
      item.append(main, actions);
      list.append(item);
    }
  }

  function renderTimeline(plans) {
    const dates = weekDays(selected);
    const visibleDates = dates.filter(Boolean);
    const head = get("planner-week-head");
    const lanes = get("planner-week-lanes");
    const today = localDateKey();
    get("planner-week-range").textContent = formatDate(visibleDates[0], shortDateFormat) + " – " + formatDate(visibleDates.at(-1), shortDateFormat);
    get("planner-prev-week").disabled = !addDays(selected, -7);
    get("planner-next-week").disabled = !addDays(selected, 7);
    head.replaceChildren();
    lanes.replaceChildren();
    const headings = head.insertRow();
    const stage = document.createElement("th");
    stage.scope = "col";
    stage.textContent = "Stage";
    headings.append(stage);
    for (const date of dates) {
      const cell = document.createElement("th");
      cell.scope = "col";
      if (date) {
        const control = button(formatDate(date, weekdayFormat) + " " + formatDate(date, shortDateFormat), "timeline-date");
        control.setAttribute("aria-pressed", String(date === selected));
        if (date === today) control.setAttribute("aria-current", "date");
        control.addEventListener("click", () => {
          changeDate(date);
          head.querySelector("[aria-pressed=true]")?.focus();
        });
        cell.append(control);
      }
      headings.append(cell);
    }
    for (const [kind, name] of Object.entries(scheduleKinds)) {
      const lane = lanes.insertRow();
      const heading = document.createElement("th");
      heading.scope = "row";
      heading.textContent = name;
      lane.append(heading);
      for (const date of dates) {
        const cell = lane.insertCell();
        cell.classList.toggle("timeline-selected", date === selected);
        for (const plan of plans.filter(entry => entry.kind === kind && entry.date === date)) {
          const event = button(plan.title, "timeline-event");
          const eventTime = document.createElement("small");
          eventTime.textContent = formatTime(plan.time) + (plan.completed ? " · Complete" : "");
          event.classList.toggle("plan-done", plan.completed);
          event.append(eventTime);
          event.addEventListener("click", () => openEditor(plan));
          cell.append(event);
        }
      }
    }
  }

  function render() {
    const plans = readPlans().sort((a, b) => a.date.localeCompare(b.date) ||
      a.time.localeCompare(b.time) || a.title.localeCompare(b.title));
    renderCalendar(plans);
    renderAgenda(plans);
    renderTimeline(plans);
  }

  function saveGiftPlan({ id, date, giftPlan }, feedback) {
    const plans = readPlans();
    const old = plans.find(plan => plan.id === id);
    const customTitle = old?.giftPlan && old.title !== giftPlanTitle(old.giftPlan);
    const item = giftScheduleItem({
      id, title: customTitle ? old.title : giftPlanTitle(giftPlan), date, time: date ? old?.time : "",
      kind: "gift-plan", completed: old?.completed, giftPlan
    });
    if (!item) {
      feedback.textContent = "Enter a valid date and check the gift details.";
      return false;
    }
    return writePlans(saveScheduleItem(plans, item), feedback);
  }

  function showDate(date) {
    showPlanner();
    changeDate(date);
    get("planner-title").focus({ preventScroll: true });
  }

  function openEditor(draft = {}, routeToPlanner = false) {
    editing = draft.id ?? null;
    fromResults = routeToPlanner;
    returnFocus = document.activeElement;
    get("planner-editor-title").textContent = editing ? "Edit plan" : "Add to schedule";
    get("planner-remove").hidden = !editing;
    editorStatus.textContent = "";
    form.elements.title.value = (draft.title ?? "").slice(0, 100);
    form.elements.date.required = !draft.giftPlan;
    form.elements.date.value = draft.giftPlan ? draft.date : isScheduleDate(draft.date) ? draft.date : selected;
    get("planner-editor-optional-date").hidden = !draft.giftPlan;
    form.elements.time.value = draft.time ?? "";
    form.elements.time.disabled = Boolean(draft.giftPlan && !form.elements.date.value);
    form.elements.kind.value = draft.kind ?? "purchase";
    form.elements.kind.disabled = Boolean(draft.giftPlan);
    const details = get("planner-gift-details");
    details.hidden = !draft.giftPlan;
    if (draft.giftPlan) {
      const { recipient, items, message } = draft.giftPlan;
      get("planner-gift-recipient").textContent = recipient;
      get("planner-gift-items").replaceChildren(...items.map(({ name, priceCents }) => {
        const row = document.createElement("li");
        row.textContent = `${name} · ${priceFormat.format(priceCents / 100)}`;
        return row;
      }));
      const subtotal = items.reduce((sum, item) => sum + item.priceCents, 0);
      get("planner-gift-subtotal").textContent = `Item subtotal: ${priceFormat.format(subtotal / 100)}`;
      get("planner-gift-note").textContent = message;
      get("planner-gift-note").hidden = !message;
    }
    dialog.showModal();
    form.elements.title.focus();
  }

  get("planner-days").addEventListener("click", event => {
    const control = event.target.closest("[data-day]");
    if (control) changeDate(control.dataset.day, true);
  });
  get("planner-days").addEventListener("keydown", event => {
    const day = event.target.dataset.day;
    if (!day) return;
    const offsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const week = weekDays(day);
    const target = Object.hasOwn(offsets, event.key) ? addDays(day, offsets[event.key])
      : event.key === "Home" ? week[0]
      : event.key === "End" ? week.at(-1)
      : event.key === "PageUp" ? moveMonth(day, -1)
      : event.key === "PageDown" ? moveMonth(day, 1)
      : null;
    if (target === null) return;
    event.preventDefault();
    changeDate(target, true);
  });
  get("planner-prev-month").addEventListener("click", () => changeDate(moveMonth(selected, -1)));
  get("planner-next-month").addEventListener("click", () => changeDate(moveMonth(selected, 1)));
  get("planner-prev-week").addEventListener("click", () => changeDate(addDays(selected, -7)));
  get("planner-next-week").addEventListener("click", () => changeDate(addDays(selected, 7)));
  get("planner-today").addEventListener("click", () => changeDate(localDateKey()));
  add.addEventListener("click", () => openEditor());
  get("planner-editor-close").addEventListener("click", () => dialog.close());
  form.elements.date.addEventListener("input", () => {
    form.elements.time.disabled = !form.elements.date.required && !form.elements.date.value;
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    const plans = readPlans();
    const old = plans.find(plan => plan.id === editing);
    if (editing && !old) {
      editorStatus.textContent = "This plan was removed in another tab.";
      return;
    }
    const item = giftScheduleItem({
      id: old?.id ?? crypto.randomUUID(), title: form.elements.title.value,
      date: form.elements.date.value, time: form.elements.time.disabled ? "" : form.elements.time.value,
      kind: old?.giftPlan ? old.kind : form.elements.kind.value,
      completed: old?.completed, giftPlan: old?.giftPlan
    });
    if (!item) {
      editorStatus.textContent = "Enter a title, valid date, and time if needed.";
      return;
    }
    if (!writePlans(saveScheduleItem(plans, item), editorStatus)) return;
    dialog.close();
    if (item.date) changeDate(item.date);
    else render();
    status.textContent = editing ? "Plan updated." : "Plan added to your calendar.";
    if (fromResults) {
      showPlanner();
      get("planner-title").focus({ preventScroll: true });
    } else if (returnFocus?.isConnected && !get("planner").classList.contains("active")) {
      returnFocus.focus({ preventScroll: true });
    } else {
      add.focus();
    }
    if (item.giftPlan) onGiftPlansChange(item.id);
  });
  get("planner-remove").addEventListener("click", () => {
    const plans = readPlans();
    if (!editing || !writePlans(plans.filter(plan => plan.id !== editing), editorStatus)) return;
    dialog.close();
    render();
    status.textContent = "Plan removed.";
    if (get("planner").classList.contains("active")) add.focus();
    if (plans.some(plan => plan.id === editing && plan.giftPlan)) onGiftPlansChange();
  });
  window.addEventListener("storage", event => {
    if (event.key === storageKey || event.key === null) {
      render();
      onGiftPlansChange();
    }
  });

  return { render, openEditor, saveGiftPlan, showDate, giftPlans: () => readPlans().filter(plan => plan.giftPlan) };
}
