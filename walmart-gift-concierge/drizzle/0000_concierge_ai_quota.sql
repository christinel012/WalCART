CREATE TABLE IF NOT EXISTS concierge_ai_quota (
  utc_date TEXT PRIMARY KEY,
  calls INTEGER NOT NULL CHECK (calls > 0)
);
