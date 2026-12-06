export function suggestBundles(products, { budget, count, interests }) {
  if (![2, 3].includes(count)) return [];
  const maximum = Math.round(budget * 100);
  const candidates = [...new Map(products.slice(0, 28).map(item => [item.id, item])).values()];
  const ranked = [];

  function choose(start, items, totalCents) {
    if (items.length === count) {
      const covered = new Set(items.flatMap(item => item.tags).filter(tag => interests.includes(tag)));
      ranked.push({ items, totalCents, coverage: covered.size, score: items.reduce((sum, item) => sum + item.score, 0) });
      return;
    }
    for (let index = start; index <= candidates.length - (count - items.length); index++) {
      const item = candidates[index];
      const sum = totalCents + Math.round(item.price * 100);
      if (sum <= maximum) choose(index + 1, [...items, item], sum);
    }
  }
  choose(0, [], 0);
  return ranked.sort((a, b) => b.coverage - a.coverage || b.score - a.score || a.totalCents - b.totalCents).slice(0, 3);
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
