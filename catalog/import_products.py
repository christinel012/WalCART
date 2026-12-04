import argparse
import csv
import sqlite3
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("csv_path", type=Path)
parser.add_argument("db_path", type=Path)
args = parser.parse_args()

with args.csv_path.open(encoding="utf-8-sig", newline="") as file:
    products = list(csv.DictReader(file))

if not products:
    raise SystemExit("The CSV has no product rows.")

with sqlite3.connect(args.db_path) as db:
    db.execute("""
        CREATE TABLE IF NOT EXISTS products (
            product_id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            category TEXT NOT NULL,
            price_cents INTEGER NOT NULL CHECK (price_cents > 0),
            was_price_cents INTEGER,
            rating REAL,
            review_count INTEGER,
            product_url TEXT NOT NULL,
            source TEXT,
            observed_at TEXT
        )
    """)
    db.executemany("""
        INSERT OR REPLACE INTO products VALUES (
            :product_id, :title, :category, :price_cents, :was_price_cents,
            :rating, :review_count, :product_url, :source, :observed_at
        )
    """, [
        {field: value if value != "" else None for field, value in row.items()}
        for row in products
    ])
    counts = db.execute("""
        SELECT category, COUNT(*) FROM products
        GROUP BY category ORDER BY category
    """).fetchall()

for category, count in counts:
    print(f"{category}: {count}")
print(f"Total: {sum(count for _, count in counts)} products")
