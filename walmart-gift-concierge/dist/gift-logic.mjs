import { bundleSizes, interestsOverlap } from "./questionnaire.mjs";

export function suggestBundles(products, { budget, count, interests }) {
  if (!bundleSizes.includes(count)) return [];
  const maximum = Math.round(budget * 100);
  const cheapest = count > 3 ? [...products].sort((a, b) => a.price - b.price).slice(0, count) : [];
  const candidates = [...new Map([...products.slice(0, 28), ...cheapest].map(item => [item.id, item])).values()];
  const compare = (a, b) => b.coverage - a.coverage || b.score - a.score || a.totalCents - b.totalCents;
  const rank = (items, totalCents, start) => ({
    items, totalCents, start,
    coverage: interests.filter(interest => items.some(item => item.tags.some(tag => interestsOverlap(tag, interest)))).length,
    score: items.reduce((sum, item) => sum + item.score, 0)
  });
  if (count > 3) {
    const minimum = candidates.map((_, start) => candidates.slice(start).map(item => Math.round(item.price * 100)).sort((a, b) => a - b));
    minimum.push([]);
    let best = [rank([], 0, 0)];
    for (let depth = 1; depth <= count; depth++) {
      const remaining = count - depth;
      const next = [];
      for (const bundle of best) {
        for (let i = bundle.start; i < candidates.length - remaining; i++) {
          const item = candidates[i];
          const sum = bundle.totalCents + Math.round(item.price * 100);
          const reserve = minimum[i + 1].slice(0, remaining).reduce((total, price) => total + price, 0);
          if (sum + reserve <= maximum) next.push(rank([...bundle.items, item], sum, i + 1));
        }
      }
      best = next.sort(compare).slice(0, 80);
    }
    return best.slice(0, 3);
  }
  const ranked = [];

  function choose(start, items, totalCents) {
    if (items.length === count) {
      ranked.push(rank(items, totalCents, start));
      return;
    }
    for (let index = start; index <= candidates.length - (count - items.length); index++) {
      const item = candidates[index];
      const sum = totalCents + Math.round(item.price * 100);
      if (sum <= maximum) choose(index + 1, [...items, item], sum);
    }
  }
  choose(0, [], 0);
  return ranked.sort(compare).slice(0, 3);
}

function textKey(value) {
  return String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function matchesGiftNotes(title, notes) {
  const name = " " + textKey(title) + " ";
  return notes.split(",").map(textKey).filter(Boolean).some(phrase => name.includes(" " + phrase + " "));
}

export function recipientKey(name, relationship) {
  const normalized = name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  return normalized ? JSON.stringify([normalized, relationship]) : "";
}

export function giftKey(product) {
  const listing = product.sourceUrl?.match(/^https:\/\/(?:www\.|business\.)?walmart\.com\/ip\/(?:[^/?#]+\/)?(\d+)(?:[/?#]|$)/i);
  return listing?.[1] ?? String(product.id);
}

export function partitionGiftCandidates(products, history, recipient) {
  const purchased = new Set(history
    .filter(entry => entry.recipient === recipient && entry.status === "purchased")
    .map(entry => entry.product));
  const eligible = [];
  const excluded = [];
  for (const product of products) {
    (purchased.has(giftKey(product)) ? excluded : eligible).push(product);
  }
  return { eligible, excluded };
}
