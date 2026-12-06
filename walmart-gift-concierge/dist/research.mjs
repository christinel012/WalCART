import { giftKey } from "./gift-logic.mjs";

// Broad words can describe many products; only concrete, whole terms narrow a route.
const broad = new Set("a an or and with for from their them all loves likes love like favorite into making doing beginner art arts craft crafts accessory accessories gift gifts set sets kit kits starter tools supplies creative hobby hobbies themed age at to of existing basic small her him them themself they has have the this that really enjoy enjoys home day days".split(" "));
function terms(text) {
  return new Set((text.toLowerCase().match(/[a-z0-9]+/g) || [])
    .filter(word => word.length >= 3 && !broad.has(word))
    .map(word => word.endsWith("ies") ? word.slice(0, -3) + "y" : word.replace(/s$/, "")));
}
function fitsPath(selected, researchPath) {
  return selected === researchPath || researchPath.startsWith(selected + "/");
}

function trendReason(product, prefs, data) {
  const keyword = data.keywords[data.products[giftKey(product)]];
  if (!keyword || !prefs.paths.some(path => keyword.paths.some(route => fitsPath(path, route)))) return "";
  const daysSince = (Date.parse(prefs.shoppingDay) - Date.parse(keyword.end)) / 86400000;
  // Keep the display horizon as long as the four-week observation window.
  if (!(daysSince >= 0 && daysSince <= 28)) return "";
  const verb = {rising: "rose", stable: "was stable", falling: "fell"}[keyword.direction];
  return verb ? `Google Trends · US search interest in “${keyword.term}” ${verb} during ${keyword.start} – ${keyword.end}.` : "";
}

// Operate only on already eligible products. Preserve order, weights, prices and bundle constraints.
export function applyGiftResearch(products, prefs, data) {
  const concepts = data.concepts.filter(c => Number.isInteger(prefs.years) && prefs.years >= c.minAge &&
    (c.maxAge === null || prefs.years <= c.maxAge) && prefs.paths.some(p => c.paths.some(r => fitsPath(p, r))));
  // Free-text dislikes belong in exclusions. Avoid interpreting negated notes as positive preferences.
  const notes = /\b(no|not|avoid|without|dislikes?|hates?|doesn.t|don.t)\b/i.test(prefs.notes) ? new Set() : terms(prefs.notes);
  const routeTerms = new Map();
  for (const path of prefs.paths) {
    const requested = new Set();
    const pathWords = terms(path);
    const childWords = terms(path.split("/")[1] || "");
    for (const concept of concepts.filter(c => c.paths.some(r => fitsPath(path, r)))) {
      for (const term of terms(concept.name)) {
        if (childWords.has(term) || (notes.has(term) && !pathWords.has(term))) requested.add(term);
      }
    }
    if (requested.size) routeTerms.set("q:" + path.replaceAll(",", " ").slice(0,80), requested);
  }
  const entries = products.map(product => ({product, title: terms(product.name)}));
  // A category stays broad if the available offers cannot substantiate the more specific concept.
  const narrowed = new Map([...routeTerms].filter(([tag, desired]) => entries.some(({product, title}) =>
    product.tags.includes(tag) && [...desired].some(t => title.has(t)))));
  return entries.filter(({product, title}) => !product.tags.length || product.tags.some(tag =>
    !narrowed.has(tag) || [...narrowed.get(tag)].some(term => title.has(term)))).map(({product, title}) => {
    const concept = concepts.find(c => c.paths.some(route => product.tags.some(tag =>
      tag.startsWith("q:") && fitsPath(tag.slice(2), route))) && [...terms(c.name)].some(t => title.has(t)));
    const theme = [...notes].find(t => title.has(t) && !prefs.paths.some(path => terms(path).has(t)));
    const reasons = [];
    if (concept) {
      const ageBand = concept.maxAge === null ? `${concept.minAge}+` : `${concept.minAge}–${concept.maxAge}`;
      reasons.push(`Mia’s gift guide includes ${concept.name.toLowerCase()} for ages ${ageBand}.`);
    }
    if (theme) reasons.push(`Matches “${theme}” in your recipient notes.`);
    const trend = trendReason(product, prefs, data);
    if (trend) reasons.push(trend);
    return {...product, researchReasons: reasons};
  });
}
