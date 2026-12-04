import sqlite3


def get_candidates(
    conn: sqlite3.Connection,
    *,
    budget_cents: int,
    category: str | None = None,
    limit: int = 10,
) -> list[dict]:
    """Return products within budget, sorted by review count then rating."""
    if budget_cents < 0 or limit < 1:
        raise ValueError("Budget must be nonnegative and limit must be positive.")

    cursor = conn.execute(
        """
        SELECT product_id, title, category, price_cents,
               rating, review_count, product_url
        FROM products
        WHERE price_cents <= ?
          AND (? IS NULL OR category = ? COLLATE NOCASE)
        ORDER BY review_count DESC, rating DESC, price_cents ASC, product_id ASC
        LIMIT ?
        """,
        (budget_cents, category, category, limit),
    )
    columns = [column[0] for column in cursor.description]
    return [dict(zip(columns, row)) for row in cursor.fetchall()]
