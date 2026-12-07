"""Build the browser's weekly series from the original WalCART handoff exports."""

import argparse
import csv
import hashlib
import io
import json
from datetime import date, timedelta
from pathlib import Path
from zipfile import ZipFile


def read_csv(payload):
    return csv.reader(io.StringIO(payload.decode("utf-8-sig")))


def import_batches(archive):
    root = "WalCART_Team_Handoff/"
    manifest = archive.read(root + "02_Integration_Datasets/collection_manifest.csv")
    batches = []
    shared_weeks = None
    for entry in csv.DictReader(io.StringIO(manifest.decode("utf-8-sig"))):
        batch_id = entry["batch_id"]
        raw_name = Path(entry["raw_file"]).name
        raw = archive.read(root + "06_Raw_Data_and_Methodology/Raw_Google_Trends/" + raw_name)
        if hashlib.sha256(raw).hexdigest() != entry["sha256"]:
            raise ValueError(f"Unexpected source hash: {raw_name}")
        if (entry["geo"], entry["search_type"], entry["collection_date"]) != ("US", "Web Search", "2026-12-05"):
            raise ValueError(f"Unexpected source settings: {raw_name}")

        rows = read_csv(raw)
        _, *terms = next(rows)
        if terms != entry["terms"].split(";"):
            raise ValueError(f"Unexpected terms: {raw_name}")
        observations = [(week, [int(value) for value in values])
                        for week, *values in rows if week <= entry["last_complete_week"]]
        weeks = [week for week, _ in observations]
        if len(weeks) != int(entry["complete_weeks"]):
            raise ValueError(f"Unexpected complete week count: {raw_name}")
        if any(date.fromisoformat(second) - date.fromisoformat(first) != timedelta(days=7)
               for first, second in zip(weeks, weeks[1:])):
            raise ValueError(f"Missing or duplicate weeks: {raw_name}")
        if shared_weeks is not None and shared_weeks != weeks:
            raise ValueError(f"Week ranges differ: {raw_name}")
        shared_weeks = weeks
        if any(len(values) != len(terms) or any(not 0 <= value <= 100 for value in values)
               for _, values in observations):
            raise ValueError(f"Invalid index values: {raw_name}")
        series = [{"term": term, "values": [values[index] for _, values in observations]}
                  for index, term in enumerate(terms)]
        batches.append({"id": batch_id, "series": series})
    if not shared_weeks or not batches:
        raise ValueError("The handoff did not contain any complete observations")
    return shared_weeks, batches


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("handoff", type=Path)
    args = parser.parse_args()
    with ZipFile(args.handoff) as archive:
        weeks, batches = import_batches(archive)
    output = Path(__file__).resolve().parents[1] / "dist" / "trend-observations.mjs"
    # Keep data compact and one series per line for readable diffs.
    rows = [
        "// U.S. Google Web Search · WalCART team handoff, collected 2026-12-05.",
        "// Complete weeks only. Weekly indices are normalized separately by batch.",
        "export const trendWeeks = " + json.dumps(weeks, separators=(",", ":")) + ";",
        "export const trendBatches = [",
    ]
    for batch in batches:
        rows.append("  { id: " + json.dumps(batch["id"]) + ", series: [")
        rows.extend("    " + json.dumps(series, separators=(",", ":")) + "," for series in batch["series"])
        rows.append("  ] },")
    rows.append("];")
    output.write_text("\n".join(rows) + "\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
