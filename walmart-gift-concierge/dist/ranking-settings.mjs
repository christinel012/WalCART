export const rankingDefaults = {
  meaning: { fit: 48, value: 18, delivery: 12, trendCap: 4 },
  value: { fit: 32, value: 35, delivery: 15, trendCap: 4 },
  speed: { fit: 32, value: 18, delivery: 32, trendCap: 4 }
};

export function validRankSettings(input) {
  if (!input || typeof input !== "object") return null;
  const { fit, value, delivery, trendCap } = input;
  if (![fit, value, delivery].every(weight => Number.isInteger(weight) && weight >= 0 && weight <= 100) ||
      fit + value + delivery === 0 || !Number.isFinite(trendCap) || trendCap < 0 || trendCap > 8) return null;
  return { fit, value, delivery, trendCap };
}

export function rankingScore(factors, weights, defaultTrendBonus = 0) {
  let availableWeight = 0;
  let weightedTotal = 0;
  for (const [factor, score] of Object.entries(factors)) {
    if (!Number.isFinite(score)) continue;
    weightedTotal += score * weights[factor];
    availableWeight += weights[factor];
  }
  const base = availableWeight ? weightedTotal / availableWeight : factors.fit;
  const trendBonus = Math.round(defaultTrendBonus * weights.trendCap * 2.5) / 10;
  return { score: Math.min(100, base + trendBonus), trendBonus: Math.min(trendBonus, Math.max(0, 100 - base)) };
}
