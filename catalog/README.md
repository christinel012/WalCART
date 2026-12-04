# WalCART product catalog

Run from the repo root with Python 3.10 or newer. Create a demo database
from the synthetic sample CSV:

```sh
python3 catalog/import_products.py catalog/sample_products.csv /tmp/walcart-demo.sqlite
```

Call the query function from Python:

```python
import sqlite3
from contextlib import closing

from catalog.candidates import get_candidates

with closing(sqlite3.connect("/tmp/walcart-demo.sqlite")) as conn:
    gifts = get_candidates(conn, budget_cents=3000, category="Baking", limit=5)
    print(gifts)
```

Budget is in USD cents and includes items priced exactly at the limit.
Category is optional and matches case-insensitively. Results are sorted
by review count, then rating, then price.

To use a real catalog, pass its CSV path and a different SQLite output
path to the importer. The local catalog has 427 products across 21
categories. The full dataset lives outside this repository.
