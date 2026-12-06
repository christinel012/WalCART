"""Export Christine's checked-in SQLite catalog for the self-contained Sites worker."""
import json
import sqlite3
from pathlib import Path

source = Path(__file__).resolve().parents[2] / "catalog/catalog.sqlite"
# Exact Walmart item IDs keep similar-looking variants from sharing a photo.
photos = json.loads(Path(__file__).with_name("story-photos.json").read_text())
with sqlite3.connect(source.as_uri() + "?mode=ro", uri=True) as conn:
    conn.row_factory = sqlite3.Row
    records = conn.execute("""SELECT product_id AS id, title AS name, category, price_cents,
        was_price_cents, rating, review_count AS reviews, product_url AS sourceUrl,
        observed_at AS observedAt FROM products ORDER BY product_id""")
    products = [dict(row) for row in records]
    for product in products:
        if product["id"] in photos:
            product["thumbnail"] = photos[product["id"]]
    print(json.dumps(products, ensure_ascii=False))
