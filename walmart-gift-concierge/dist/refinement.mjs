import { interestOptions } from "./interest-options.mjs";
import { bundleSizes, interestLabel, interestParts, isSupportedBudget, occasionKeywords } from "./questionnaire.mjs";

const interestNames = new Map([
  ...Object.entries(interestOptions).map(([id, [label]]) => [label.toLowerCase(), id]),
  ...Object.entries(interestOptions).flatMap(([id, [, children]]) =>
    Object.entries(children).map(([key, label]) => [label.toLowerCase(), id + ":" + key])),
  ["gaming headset", "gaming:accessories"], ["gaming accessories", "gaming:accessories"],
  ["headphones", "technology:audio"], ["coffee", "food:coffee"], ["tea", "food:tea"],
  ["咖啡", "food:coffee"], ["茶", "food:tea"], ["游戏", "gaming"], ["游戏耳机", "gaming:accessories"],
  ["香水", "beauty:fragrances"], ["珠宝", "jewelry"], ["玩具", "toys"], ["桌游", "games:board-games"],
  ["书", "books:reading"], ["书籍", "books:reading"], ["运动", "sports"], ["乐高", "toys"]
]);

const occasionNames = new Map([
  ...Object.entries(occasionKeywords).map(([id, label]) => [label, id]),
  ["just because", "any"], ["生日", "birthday"], ["圣诞节", "christmas"],
  ["母亲节", "mothers-day"], ["父亲节", "fathers-day"], ["周年纪念", "anniversary"]
]);
const terms = new Map([
  ["有线", "wired"], ["有线耳机", "wired"], ["无线", "wireless"], ["无线耳机", "wireless"],
  ["蓝牙", "bluetooth"], ["香水", "perfume"], ["咖啡胶囊", "coffee pods"]
]);
const numberWords = { two: 2, three: 3, five: 5, seven: 7, ten: 10, 两: 2, 二: 2, 三: 3, 五: 5, 七: 7, 十: 10 };

function parseClause(text) {
  const clause = text.toLowerCase().replace(/^(?:(?:please|can you|could you|i want|i'd like|keep it|make it|set my|set the|set|change my|change the|change|i)\s+|请)+/, "");
  const budget = clause.match(/^(?:(?:under|below|less than|up to|at most|max(?:imum)?(?: budget)?|budget(?: to| of| is)?|cap at)\s*|(?:预算(?:上限|改为|改到|改成|是)?|不超过|控制在|低于|最多)\s*[:：]?\s*)(?:usd\s*)?\$?\s*(\d+(?:\.\d{1,2})?)(?:\s*(?:dollars|usd|美元|美金|块|元))?\s*(?:以内)?$/i)
    ?? clause.match(/^\$\s*(\d+(?:\.\d{1,2})?)(?:\s*(?:max|budget|or less))?$/);
  if (budget) {
    const amount = Number(budget[1]);
    return isSupportedBudget(amount) ? { budget: amount } : null;
  }

  if (/^(?:allow everything|clear exclusions|remove all exclusions|清除排除项|取消排除)$/.test(clause)) return { exclusions: "" };
  if (/^(?:clear preferences|清除偏好)$/.test(clause)) return { notes: "" };
  if (/^(?:(?:prioritize|prefer) (?:best )?value|best value|more affordable|cheaper(?: gifts| options)?|更划算|优先性价比|更便宜)$/.test(clause)) return { priority: "value" };
  if (/^(?:(?:(?:prioritize|prefer) )?fast arrival|faster (?:arrival|shipping)|arrives? sooner|更快送达|尽快到货)$/.test(clause)) return { priority: "speed" };
  if (/^(?:(?:(?:prioritize|prefer) )?personal fit|more thoughtful|更贴合兴趣|优先兴趣)$/.test(clause)) return { priority: "meaning" };
  const notes = clause.match(/^(?:(prefer|prioritize|favor|avoid|exclude|no|don't show|remove|include preference)\s+|(优先|偏好|不要|排除|避开))(.+)$/);
  if (notes) {
    const term = notes[3].trim().replace(/\s+items?$/, "");
    const excluding = /^(?:avoid|exclude|no|don't show|remove|不要|排除|避开)$/.test(notes[1] ?? notes[2]);
    return { [excluding ? "exclusions" : "notes"]: terms.get(term) ?? term };
  }
  if (/^(?:(?:show|switch to) (?:a )?)?(?:single|individual) gifts?$|^(?:换成)?(?:单件礼物|单品)$/.test(clause)) {
    return { giftFormat: "individual", bundleCount: 1 };
  }
  const bundle = clause.match(/^(?:(?:show|switch to|use) (?:a )?)?(?:bundle of (\d+|two|three|five|seven|ten)(?: items)?|(\d+|two|three|five|seven|ten)[- ]item bundle|(?:换成|改成)?([两二三五七十\d]+)件(?:套|组合))$/);
  if (bundle) {
    const size = bundle[1] ?? bundle[2] ?? bundle[3];
    const count = Number(size) || numberWords[size];
    return bundleSizes.includes(count) ? { giftFormat: "bundle", bundleCount: count } : null;
  }

  const occasion = clause.match(/^(?:occasion(?: to| is)?[ :]+|switch occasion to |for |场合(?:改为|改成)?\s*[:：]?)(.+)$/);
  if (occasion && occasionNames.has(occasion[1])) return { occasion: occasionNames.get(occasion[1]) };
  const interest = clause.match(/^(?:(show me|focus on|switch to|more|add)\s+|(?:改成|换成|想看|加上))(.+)$/);
  const name = (interest?.[2] ?? clause).replace(/\s+(?:gifts?|options)$/, "").trim();
  if (interestNames.has(name)) {
    return { interest: interestNames.get(name), add: interest?.[1] === "add" || clause.startsWith("加上") };
  }
  return null;
}

function appendNote(previous, value) {
  if (!value) return "";
  const notes = previous.split(",").map(text => text.trim()).filter(Boolean);
  const updated = [...notes, value].join(", ");
  return updated.length > 150 || notes.some(note => note.toLowerCase() === value) ? previous : updated;
}

const descriptions = {
  budget: value => "budget $" + value,
  priority: value => "priority " + ({ meaning: "personal fit", value: "best value", speed: "fast arrival" })[value],
  interests: value => "interests " + value.map(interestLabel).join(", "),
  occasion: value => "occasion " + (occasionKeywords[value] ?? "just because"),
  notes: value => value ? "preferences " + value : "preferences cleared",
  exclusions: value => value ? "excluded title phrases " + value : "exclusions cleared",
  bundleCount: value => value === 1 ? "individual gifts" : value + "-item bundles",
  intent: value => "gift intent " + value
};

function comparePreferences(prior, preferences, unhandled = []) {
  const keys = [...Object.keys(descriptions), "giftFormat"];
  const changed = new Set(keys.filter(key => JSON.stringify(prior[key]) !== JSON.stringify(preferences[key])));
  const changes = Object.entries(descriptions).filter(([key]) => changed.has(key))
    .map(([key, describe]) => describe(preferences[key]));
  if (changed.has("giftFormat") && !changed.has("bundleCount")) changes.push(descriptions.bundleCount(preferences.bundleCount));
  return { preferences, changes, unhandled, search: ["interests", "budget", "occasion", "intent"].some(key => changed.has(key)) };
}

const budgetFormatter = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const giftFormatLabel = ({ giftFormat, bundleCount }) => giftFormat === "individual" ? "Individual gifts"
  : giftFormat === "either" ? "Individual gifts or " + bundleCount + "-item bundle" : bundleCount + "-item bundle";
const sentenceCase = value => value ? value[0].toUpperCase() + value.slice(1) : "None";
const refinementFields = [
  ["Budget", prefs => prefs.budget == null ? "None" : budgetFormatter.format(prefs.budget)],
  ["Interests", prefs => prefs.interests?.map(interestLabel).join(", ") || "None"],
  ["Occasion", prefs => sentenceCase(occasionKeywords[prefs.occasion] ?? prefs.occasion?.replaceAll("-", " "))],
  ["Gift intent", prefs => sentenceCase(prefs.intent)],
  ["Priority", prefs => ({ meaning: "Personal fit", value: "Best value", speed: "Fast arrival" })[prefs.priority] ?? "None"],
  ["Preferences", prefs => prefs.notes || "None"],
  ["Exclusions", prefs => prefs.exclusions || "None"],
  ["Gift format", prefs => prefs.giftFormat ? giftFormatLabel(prefs) : "None"]
];

export function refinementDiff(prior, preferences) {
  return refinementFields.map(([label, describe]) => ({
    label, before: describe(prior), after: describe(preferences)
  })).filter(({ before, after }) => before !== after);
}

export function validatedChatOptions(input) {
  if (!input || typeof input !== "object") return {};
  const { budget, interests, occasion, priority, giftFormat, bundleCount, intent, notes, exclusions } = input;
  return {
    ...(isSupportedBudget(budget) && { budget }),
    ...(Array.isArray(interests) && interests.length > 0 && interests.length <= 3 &&
      interests.every(tag => typeof tag === "string" && interestParts(tag)) && { interests: [...new Set(interests)] }),
    ...(typeof occasion === "string" &&
      (["any", "other"].includes(occasion) || Object.hasOwn(occasionKeywords, occasion)) && { occasion }),
    ...(["meaning", "value", "speed"].includes(priority) && { priority }),
    ...(["individual", "bundle", "either"].includes(giftFormat) && { giftFormat }),
    ...([1, ...bundleSizes].includes(bundleCount) && { bundleCount }),
    ...(["thoughtful", "practical", "sharing"].includes(intent) && { intent }),
    ...(typeof notes === "string" && notes.length <= 150 && { notes: notes.trim() }),
    ...(typeof exclusions === "string" && exclusions.length <= 150 && { exclusions: exclusions.trim() })
  };
}

export function applyChatPatch(prior, patch) {
  const allowed = validatedChatOptions(patch);
  const next = { ...prior, ...allowed };
  if (allowed.bundleCount >= 2 && !allowed.giftFormat && prior.giftFormat === "individual") next.giftFormat = "bundle";
  if (next.giftFormat === "individual") next.bundleCount = 1;
  else if (!bundleSizes.includes(next.bundleCount)) next.bundleCount = 3;
  return comparePreferences(prior, next);
}

export function refinePreferences(message, prior) {
  const preferences = { ...prior };
  const unhandled = [];
  const clauses = message.normalize("NFKC").replace(/[’‘]/g, "'").replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, "")
    .split(/\s*(?:[,;，；。!?！？\n]|\.(?!\d)|\band(?=\s+(?:avoid|exclude|prefer|under|switch|show|budget|prioritize|add|no|don't show)\b))\s*/i)
    .map(value => value.trim()).filter(Boolean);
  for (const clause of clauses) {
    const patch = parseClause(clause);
    if (!patch) {
      unhandled.push(clause);
      continue;
    }
    if (patch.interest) {
      const interests = patch.add ? preferences.interests.filter(interest => interest !== "flexible") : [];
      if (!interests.includes(patch.interest)) interests.push(patch.interest);
      if (interests.length > 3) unhandled.push(clause);
      else preferences.interests = interests;
      continue;
    }
    for (const [key, value] of Object.entries(patch)) {
      preferences[key] = ["notes", "exclusions"].includes(key) ? appendNote(preferences[key], value) : value;
    }
  }
  return comparePreferences(prior, preferences, unhandled);
}
