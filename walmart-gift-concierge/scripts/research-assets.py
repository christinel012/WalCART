"""Compile approved rows from the team's December 2026 research handoff."""
import csv
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "research"
APPROVED = {"mapped", "parent_only"}


def rows(name):
    with (ROOT / (name + ".csv")).open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def interest(row):
    return "/".join(filter(None, [row["main_interest"], row["specific_interest"]]))


concepts = {}
for row in rows("mia_research_aligned"):
    if row["mapping_status"] not in APPROVED:
        continue
    age = re.fullmatch(r"Ages (\d+)(?: to (\d+)| and older)", row["age_group"])
    entry = concepts.setdefault(row["source_entry_id"], {
        "id": row["source_entry_id"], "name": row["category"], "minAge": int(age[1]),
        "maxAge": int(age[2]) if age[2] else None, "paths": [],
    })
    entry["paths"].append(interest(row))

keywords = {}
for row in rows("trend_scores"):
    if row["quality_status"] == "valid" and row["trend_score"]:
        start, end = row["observation_window"].split("..")
        keywords[row["keyword_id"]] = {
            "term": row["search_term"], "direction": row["classification"],
            "score": float(row["trend_score"]), "start": start, "end": end, "paths": [],
        }
for row in rows("keyword_interest_mapping"):
    key = row["keyword_id"]
    if key in keywords and row["mapping_status"] in APPROVED:
        keywords[key]["paths"].append(interest(row))

products = {}
for row in rows("product_trend_mapping"):
    key = row["matched_trend_keyword_id"]
    if (key in keywords and keywords[key]["paths"] and float(row["match_strength"]) == 1
            and row["questionnaire_mapping_status"] in APPROVED):
        products[row["walmart_item_id"]] = key

print(json.dumps({"concepts": list(concepts.values()), "products": products,
                  "keywords": {key: keywords[key] for key in sorted(set(products.values()))}}))
