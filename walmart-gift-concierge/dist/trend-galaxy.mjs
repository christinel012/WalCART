export function galaxyReading(values, week) {
  const value = values[week];
  const delta = week === 0 ? null : value - values[week - 1];
  const direction = delta === null ? "unavailable" : delta === 0 ? "flat" : delta > 0 ? "up" : "down";
  return { value, delta, direction, size: Math.sqrt(value / 100) };
}

export function historyPoints(values) {
  const steps = Math.max(1, values.length - 1);
  // The SVG axes span x=32–350 and y=10–106. Keep the full 0–100 scale.
  return values.map((value, week) => [32 + week / steps * 318, 106 - value / 100 * 96]);
}
