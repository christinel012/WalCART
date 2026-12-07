import { interestsOverlap, interestParts } from "./questionnaire.mjs";
import { matchesGiftNotes } from "./gift-logic.mjs";
import { researchConcepts } from "./trend-research.mjs";

export const researchWindow = {
  label: "Nov 1–22, 2026",
  collected: "2026-12-05",
  validThrough: "2027-01-03",
  source: "https://support.google.com/trends/answer/4365533"
};

const accessoryTitle = /\b(?:stands?|covers?|cases?|skins?|mounts?|replacement) (?:for|compatible with)\b|\b(?:headset|controller|keyboard|frame|necklace) (?:stands?|cases?|covers?|mounts?|chargers?)\b/i;
const titleVariants = {
  coffee_gift_set: /\bcoffee (?:sampler gift set|gift (?:set|basket))\b/i,
  lego_botanicals: /\blego botanical(?:s| collection)?\b/i,
  cozy_blanket: /\b(?:cozy blanket|cozy throw blanket)\b/i,
  unicorn_toys: /\bunicorn toys?\b/i,
  rainbow_toys: /\brainbow toys?\b/i
};

const concepts = Object.entries(researchConcepts).map(([id, evidence]) => ({
  ...evidence,
  pattern: titleVariants[id] ?? new RegExp("\\b" + evidence.term + "s?\\b", "i")
}));
const conceptsByTerm = new Map(concepts.map(concept => [concept.term, concept]));
const normalizedTitle = product => String(product.name ?? "").normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ");
const matchesConcept = (concept, product, title) => concept.itemIds.includes(String(product.id)) || concept.pattern.test(title);

export function matchesTrendKeyword(product, term) {
  const title = normalizedTitle(product);
  if (accessoryTitle.test(title)) return false;
  const concept = conceptsByTerm.get(term);
  return concept ? matchesConcept(concept, product, title) : matchesGiftNotes(title, term);
}

function qualifiesForTrend(selected, route) {
  const answer = interestParts(selected);
  const mapped = interestParts(route);
  return Boolean(answer && mapped && interestsOverlap(selected, route) && (!answer.child || mapped.child));
}

export function productTrend(product, preferences, date = new Date().toISOString().slice(0, 10)) {
  if (date < researchWindow.collected || date > researchWindow.validThrough) return null;
  const title = normalizedTitle(product);
  if (accessoryTitle.test(title)) return null;
  let closest = null;
  for (const concept of concepts) {
    if (!concept.interests.some(route => preferences.interests.some(selected => qualifiesForTrend(selected, route)))) continue;
    if (!matchesConcept(concept, product, title)) continue;
    if (!closest || concept.score > closest.score) closest = concept;
  }
  if (!closest) return null;
  return { term: closest.term, score: closest.score,
    bonus: Math.min(4, Math.round((closest.score - 50) * 1.6) / 10) };
}
