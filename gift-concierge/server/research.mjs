// The team's research, read straight from the files in research/ (copied unchanged from the
// walmart-gift-concierge prototype on branch feat/gift-concierge-integration):
//   trend_scores.csv, keyword_interest_mapping.csv, product_trend_mapping.csv  -> the trend table
//   mia_research_aligned.csv                                                    -> gift ideas by age group
//   stories.json                                                                -> the three demo stories
//   demo-people.json                                                            -> the demo recipient (Alex)
// Optionally data/product_trend_mapping_supplement.csv (scripts/build-demo-data.mjs), which links products in our
// own Walmart snapshot to the same trend keywords by the team's rule.
// Only rows the team marked "mapped" or "parent_only" are used, as in their own build script.
import fs from "node:fs";
import path from "node:path";

const APPROVED = new Set(["mapped", "parent_only"]);
const DAY = 86_400_000;

/** A small CSV reader: quoted fields, doubled quotes, commas and line breaks inside quotes. */
export function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  const source = text.replace(/^﻿/, "");
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c === '"' && source[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && source[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some(value => value !== "")) rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); if (row.some(value => value !== "")) rows.push(row); }
  const [header, ...body] = rows;
  return body.map(values => Object.fromEntries(header.map((name, i) => [name, values[i] ?? ""])));
}

const interestPath = row => [row.main_interest, row.specific_interest].filter(Boolean).join("/");
const fitsPath = (selected, researchPath) => selected === researchPath || researchPath.startsWith(selected + "/") || selected.startsWith(researchPath + "/");

export function loadResearch(dir, { trendSupplement = null } = {}) {
  const read = name => { try { return parseCsv(fs.readFileSync(path.join(dir, `${name}.csv`), "utf8")); } catch { return []; } };
  const readFile = file => { try { return parseCsv(fs.readFileSync(file, "utf8")); } catch { return []; } };

  // Trend keywords the team scored as valid, with the questionnaire interests they map to.
  const keywords = new Map();
  for (const row of read("trend_scores")) {
    if (row.quality_status !== "valid" || !row.trend_score) continue;
    const [start, end] = row.observation_window.split("..");
    keywords.set(row.keyword_id, { term: row.search_term, direction: row.classification, score: Math.round(Number(row.trend_score)),
      growthPct: Math.round(Number(row.relative_growth_pct)), start, end, collectedOn: row.collection_date, interests: [], itemIds: [] });
  }
  for (const row of read("keyword_interest_mapping")) {
    if (keywords.has(row.keyword_id) && APPROVED.has(row.mapping_status)) keywords.get(row.keyword_id).interests.push(interestPath(row));
  }
  // Walmart items whose title names the trend keyword directly.
  // The team's links first, then ours for products only our snapshot has.
  for (const row of [...read("product_trend_mapping"), ...(trendSupplement ? readFile(trendSupplement) : [])]) {
    const keyword = keywords.get(row.matched_trend_keyword_id);
    if (keyword && Number(row.match_strength) === 1 && APPROVED.has(row.questionnaire_mapping_status) && !keyword.itemIds.includes(row.walmart_item_id)) keyword.itemIds.push(row.walmart_item_id);
  }
  const verb = { rising: "rose", stable: "was stable", falling: "fell" };
  const trends = [...keywords.values()].filter(k => k.interests.length && verb[k.direction]).map(k => ({
    topic: k.term,
    why: `US search interest in "${k.term}" ${verb[k.direction]} between ${k.start} and ${k.end}${k.direction === "rising" && k.growthPct > 0 ? ` (up about ${k.growthPct}% on the weeks before)` : ""}.`,
    direction: k.direction, score: k.score, interests: [...new Set(k.interests)], occasions: [],
    source: "Team research: Google Trends, US web search", collected_on: k.collectedOn, window_end: k.end, region: "US",
    walmart: k.itemIds.length ? { item_ids: k.itemIds.slice(0, 6) } : null,
    // For the page's Trending flag (step 17): the growth figure. Never sent to the model.
    growthPct: Number.isFinite(k.growthPct) ? k.growthPct : null
  }));

  // Gift ideas by age group. An idea can map to more than one interest.
  const concepts = new Map();
  for (const row of read("mia_research_aligned")) {
    if (!APPROVED.has(row.mapping_status) || !row.main_interest) continue;
    const age = /^Ages (\d+)(?: to (\d+)| and older)$/.exec(row.age_group);
    if (!age) continue;
    const entry = concepts.get(row.source_entry_id) ?? { idea: row.category, minAge: Number(age[1]), maxAge: age[2] ? Number(age[2]) : null,
      // Source marks such as [W1], [W1, W18] or [W22–W23] point into the team's notes, not anything a shopper can use.
      examples: row.walmart_examples.replace(/\s*\[[A-Z]?\d+(?:\s*[,–-]\s*[A-Z]?\d+)*\]/g, "").trim(), check: row.matching_fields_and_checks, budget: row.budget_target, interests: [] };
    entry.interests.push(interestPath(row));
    concepts.set(row.source_entry_id, entry);
  }

  const json = (name, key) => { try { return JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"))[key] ?? []; } catch { return []; } };
  return { trends, concepts: [...concepts.values()], stories: json("stories.json", "stories").map(storyWithDemo), people: json("demo-people.json", "people"),
    holidays: json("holidays.json", "holidays") };
}

/**
 * A story's `demo` block (ours, not the team's): who the gift is for, which gift the story chooses and how the card is
 * finished. The name joins the answers, so the acted-out questionnaire fills in the name question too; like any name it
 * is a private field and never reaches the model.
 */
export function storyWithDemo(story) {
  const demo = story.demo ?? null;
  const name = story.answers?.recipient_name ?? demo?.recipient_name;
  return {
    ...story,
    answers: { ...story.answers, ...(name ? { recipient_name: name } : {}) },
    demo: demo ? { recipient_name: name ?? null, choose: demo.choose === "single" ? "single" : "bundle",
      // The design of the recipient's preference card the story makes (a key from recipient-styles.json).
      card_style: /^[a-z0-9-]+$/.test(demo.card_style ?? "") ? demo.card_style : null,
      // What the story says the recipient already has; it goes on the story's card under "Already has".
      owns: (Array.isArray(demo.owns) ? demo.owns : []).map(v => String(v ?? "").trim()).filter(Boolean),
      card: { picture: demo.card?.picture ?? null, from: demo.card?.from ?? "", to: demo.card?.to ?? "" } } : null
  };
}

/** Gift ideas from the team's guide for this age and these interests. Empty when the age is unknown. */
export function giftGuide(research, { age, interests = [] } = {}) {
  if (!Number.isInteger(age) || !research?.concepts?.length) return [];
  const fits = research.concepts.filter(c => age >= c.minAge && (c.maxAge == null || age <= c.maxAge));
  const matched = fits.filter(c => interests.some(selected => c.interests.some(route => fitsPath(selected, route))));
  return matched.slice(0, 8).map(c => ({ idea: c.idea, for_ages: c.maxAge == null ? `${c.minAge}+` : `${c.minAge}-${c.maxAge}`,
    examples: c.examples || undefined, check: c.check || undefined, usual_budget: c.budget || undefined, interests: [...new Set(c.interests)] }));
}

/** A trend observation is shown for four weeks after its window ends, the same horizon the team's prototype uses. */
export function trendIsCurrent(entry, todayIso) {
  if (!entry.window_end) return true;
  const age = (Date.parse(todayIso) - Date.parse(entry.window_end)) / DAY;
  return age >= 0 && age <= 28;
}
