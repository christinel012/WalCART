import { interestOptions } from "./interest-options.mjs";

const legacyInterests = { coffee: "food:coffee", memories: "home:room-decor", wellness: "beauty" };

export const bundleSizes = [2, 3, 5, 7, 10];
export const budgetLimits = { min: 15, max: 1000 };

export function isSupportedBudget(amount) {
  return Number.isFinite(amount) && amount >= budgetLimits.min && amount <= budgetLimits.max &&
    Math.abs(amount * 100 - Math.round(amount * 100)) < 0.000001;
}

export const occasionKeywords = {
  birthday: "birthday", holiday: "holiday", anniversary: "anniversary", christmas: "christmas",
  "mothers-day": "mother's day", "fathers-day": "father's day", "valentines-day": "valentine's day",
  graduation: "graduation", wedding: "wedding", "thank-you": "thank you"
};

const broadQueries = {
  gaming: "gaming accessories", technology: "electronics gifts", fashion: "fashion accessories gifts",
  jewelry: "jewelry gifts", beauty: "spa gift basket", sports: "sports fan gifts", outdoors: "camping gifts",
  arts: "arts and crafts kits", cooking: "cooking and baking gifts", food: "gourmet food gift basket",
  home: "home decor gifts", movies: "movie night gifts", books: "book lover gifts",
  music: "portable bluetooth speaker", toys: "toy gifts", games: "board games",
  collectibles: "collectible figurines blind box", travel: "travel accessories gifts", gardening: "gardening gifts",
  pets: "pet accessories gifts", automotive: "car accessories gifts", flexible: "Walmart eGift Card"
};

const specificQueries = {
  "gaming:accessories": "gaming headset", "gaming:console-gaming": "console gaming controller",
  "gaming:pc-gaming": "PC gaming keyboard mouse", "technology:audio": "gaming headset",
  "technology:photography": "digital photo frame", "beauty:fragrances": "perfume gift set",
  "food:coffee": "coffee sampler gift set", "food:tea": "tea sampler gift set", "home:room-decor": "home decor gifts",
  "toys:plushies": "plush toys", "games:card-games": "card games"
};

export function normalizeInterest(interest) {
  return Object.hasOwn(legacyInterests, interest) ? legacyInterests[interest] : interest;
}

export function interestParts(interest) {
  const [parent, child, extra] = normalizeInterest(interest).split(":");
  if (extra !== undefined || !Object.hasOwn(interestOptions, parent)) return null;
  if (child !== undefined && !Object.hasOwn(interestOptions[parent][1], child)) return null;
  return { parent, child };
}

export function interestLabel(interest) {
  const parts = interestParts(interest);
  if (!parts) return "";
  const [label, choices] = interestOptions[parts.parent];
  return parts.child ? choices[parts.child] : label;
}

export function searchTermForInterest(interest, age) {
  const parts = interestParts(interest);
  if (!parts) return null;
  if (interest === "memories") return "digital photo frame";
  const key = normalizeInterest(interest);
  const query = Object.hasOwn(specificQueries, key) ? specificQueries[key]
    : parts.child ? interestLabel(key).toLowerCase() + " gifts" : broadQueries[parts.parent];
  return age === "child" && ["gaming", "sports", "arts", "toys", "games"].includes(parts.parent)
    ? query + " for kids" : query;
}

export function interestsOverlap(left, right) {
  const a = interestParts(left);
  const b = interestParts(right);
  return Boolean(a && b && a.parent === b.parent && (!a.child || !b.child || a.child === b.child));
}
