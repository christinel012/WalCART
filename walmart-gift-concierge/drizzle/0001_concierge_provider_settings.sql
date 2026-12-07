CREATE TABLE IF NOT EXISTS concierge_provider_settings (
  provider TEXT PRIMARY KEY CHECK (provider IN ('serpapi', 'openai')),
  iv TEXT NOT NULL,
  ciphertext TEXT NOT NULL
);
