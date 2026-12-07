-- Company File migration.
-- This SQL file is the migration. scripts/db-sync.mjs checks that the journal lists it.
-- The journal does not store a schema snapshot.
-- Timestamps are epoch milliseconds. The caller sets updated_at. This file sets no default.

CREATE TABLE company (
  id TEXT PRIMARY KEY NOT NULL,
  legal_name TEXT NOT NULL,
  common_name TEXT NOT NULL,
  cik TEXT NOT NULL,
  status TEXT NOT NULL,
  failure_reason TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE fact (
  id TEXT PRIMARY KEY NOT NULL,
  company_id TEXT NOT NULL,
  tag TEXT NOT NULL,
  period TEXT NOT NULL,
  kind TEXT NOT NULL,
  unit TEXT NOT NULL,
  value TEXT NOT NULL,
  form TEXT NOT NULL,
  filing_date TEXT NOT NULL,
  archive_url TEXT NOT NULL
);

CREATE TABLE chunk (
  id TEXT PRIMARY KEY NOT NULL,
  company_id TEXT NOT NULL,
  file_type TEXT NOT NULL,
  form TEXT NOT NULL,
  filing_date TEXT NOT NULL,
  location TEXT NOT NULL,
  text TEXT NOT NULL,
  archive_url TEXT NOT NULL,
  embedding TEXT
);

INSERT INTO company (id, legal_name, common_name, cik, status, failure_reason, updated_at) VALUES
  ('apple', 'Apple Inc.', 'Apple', '', 'pending', '', 0),
  ('microsoft', 'Microsoft Corporation', 'Microsoft', '', 'pending', '', 0),
  ('alphabet', 'Alphabet Inc.', 'Alphabet', '', 'pending', '', 0),
  ('amazon', 'Amazon.com, Inc.', 'Amazon', '', 'pending', '', 0),
  ('nvidia', 'NVIDIA Corporation', 'NVIDIA', '', 'pending', '', 0),
  ('meta', 'Meta Platforms, Inc.', 'Meta', '', 'pending', '', 0),
  ('tesla', 'Tesla, Inc.', 'Tesla', '', 'pending', '', 0),
  ('jpmorgan', 'JPMorgan Chase & Co.', 'JPMorgan', '', 'pending', '', 0),
  ('johnson-johnson', 'Johnson & Johnson', 'Johnson & Johnson', '', 'pending', '', 0),
  ('procter-gamble', 'The Procter & Gamble Company', 'Procter & Gamble', '', 'pending', '', 0),
  ('coca-cola', 'The Coca-Cola Company', 'Coca-Cola', '', 'pending', '', 0),
  ('pepsico', 'PepsiCo, Inc.', 'PepsiCo', '', 'pending', '', 0),
  ('walmart', 'Walmart Inc.', 'Walmart', '', 'pending', '', 0),
  ('exxon-mobil', 'Exxon Mobil Corporation', 'Exxon Mobil', '', 'pending', '', 0),
  ('northern-trust', 'Northern Trust Corporation', 'Northern Trust', '', 'pending', '', 0);
