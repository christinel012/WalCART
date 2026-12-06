export function suggestBundles(products, { budget, count, interests }) {
  if (![2,3,5,7,10].includes(count)) return [];
  const maximum=Math.round(budget*100);
  const candidates=[...new Map(products.map(item=>[item.id,item])).values()];
  const levels=Array.from({length:count+1},()=>[]);
  levels[0]=[{items:[],families:[],totalCents:0,score:0,coverage:0}];
  const sort=(a,b)=>b.coverage-a.coverage || b.score-a.score || a.totalCents-b.totalCents;
  for(const item of candidates){
    const price=Math.round(item.price*100);
    const family=item.family||item.id;
    for(let n=count;n>=1;n--){
      const added=[];
      for(const prior of levels[n-1]){
        if(prior.families.includes(family)||prior.totalCents+price>maximum)continue;
        const items=[...prior.items,item];
        const coverage=new Set(items.flatMap(i=>i.tags).filter(t=>interests.includes(t))).size;
        added.push({items,families:[...prior.families,family],totalCents:prior.totalCents+price,
          score:prior.score+(item.rank??item.score),coverage});
      }
      if(!added.length)continue;
      const pool=levels[n].concat(added).sort(sort);
      // Retain inexpensive partial baskets as well as high-scoring ones for tight budgets.
      levels[n]=pool.slice(0,36);
      if(pool.length>36)levels[n].push(...pool.slice(36).sort((a,b)=>a.totalCents-b.totalCents).slice(0,8));
    }
  }
  return levels[count].sort(sort).slice(0,3);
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
