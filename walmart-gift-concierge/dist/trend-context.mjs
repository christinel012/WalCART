import { interestLabel, interestParts, normalizeInterest } from "./questionnaire.mjs";
import { trendBatches } from "./trend-observations.mjs";

const batchNames = {
  gaming: "Gaming", jewelry: "Jewelry", fragrance: "Fragrance", children: "Kids’ gifts",
  collectibles: "Collectibles & toys", creative_hobbies: "Creative hobbies",
  fashion: "Fashion", lifestyle: "Everyday gifts"
};

// WalCART handoff keyword_interest_mapping.csv; omit conditional product-only
// routes and unmapped terms. A parent-only route does not cover a specific answer.
const routesByTerm = {
  "gaming mouse": ["gaming:pc-gaming", "gaming:accessories"],
  "gaming headset": ["gaming:accessories", "technology:audio"],
  "gaming controller": ["gaming:console-gaming", "gaming:accessories"],
  "gaming keyboard": ["gaming:pc-gaming", "gaming:accessories"],
  "gold necklace": ["jewelry:necklaces"],
  "birthstone necklace": ["jewelry:necklaces"],
  "tennis bracelet": ["jewelry:bracelets"],
  "personalized jewelry": ["jewelry"],
  "cologne gift set": ["beauty:fragrances"],
  "perfume gift set": ["beauty:fragrances"],
  "fragrance sampler": ["beauty:fragrances"],
  "body mist": ["beauty:fragrances"],
  "unicorn toys": ["toys"],
  "unicorn craft kit": ["arts:diy"],
  "unicorn plush": ["toys:plushies"],
  "rainbow toys": ["toys"],
  "Pokemon cards": ["collectibles:trading-cards"],
  "NeeDoh": ["toys"],
  "blind box": ["collectibles"],
  "Funko Pop": ["collectibles:figurines"],
  "crochet kit": ["arts"],
  "LEGO Botanicals": ["toys"],
  "scrapbook kit": ["arts:diy"],
  "paint by numbers": ["arts:painting"],
  "utility jacket": ["fashion"],
  "retro sneakers": ["fashion:shoes"],
  "crossbody bag": ["fashion:bags"],
  "bag charm": ["fashion"],
  "digital photo frame": ["technology:photography", "home:room-decor"],
  "coffee gift set": ["food:coffee"],
  "cozy blanket": ["home"]
};

export function trendViewsFor(interests, rankedTerms = []) {
  const answers = [...new Set(interests.map(normalizeInterest))].map(key => ({
    key, parts: interestParts(key)
  })).filter(answer => answer.parts);
  const charts = [];

  for (const { id, series } of trendBatches) {
    const matchedAnswers = new Set();
    const matchedSeries = series.filter(({ term }) => {
      const routes = routesByTerm[term] ?? [];
      const matching = answers.filter(({ key, parts }) => routes.some(route =>
        parts.child ? route === key : route.split(":")[0] === parts.parent));
      matching.forEach(answer => matchedAnswers.add(answer.key));
      return matching.length > 0;
    });
    if (!matchedSeries.length) continue;
    const orderedAnswers = answers.filter(answer => matchedAnswers.has(answer.key));
    const featured = rankedTerms.find(term => matchedSeries.some(series => series.term === term)) ?? matchedSeries[0].term;
    charts.push({
      batchId: id,
      title: batchNames[id],
      interests: orderedAnswers.map(({ key }) => interestLabel(key)),
      series: matchedSeries,
      featured,
      order: answers.indexOf(orderedAnswers[0])
    });
  }
  return charts.sort((a, b) => a.order - b.order);
}
