# WalCART product catalog

The repo includes `catalog/catalog.sqlite`, a snapshot of 427 Walmart products
across 21 categories. Run the example below from the repo root with Python
3.10 or newer. The included database is ready to query without an API key
or a CSV import.

```python
import sqlite3
from contextlib import closing

from catalog.candidates import get_candidates

with closing(sqlite3.connect("catalog/catalog.sqlite")) as conn:
    gifts = get_candidates(conn, budget_cents=3000, category="Baking", limit=3)
    print(gifts)
```

The budget is in USD cents and includes products priced exactly at the limit.
Category is optional and matches case-insensitively. Results are sorted by
review count, then rating, then price. Prices reflect the catalog snapshot.
ZIP-specific delivery estimates are unavailable.

## Try the importer

Use the three-product synthetic CSV to test the import workflow in a separate
database:

```sh
python3 catalog/import_products.py catalog/sample_products.csv /tmp/walcart-demo.sqlite
```