-- ChekTahlil PostgreSQL Schema (Cloud SQL / Drizzle ORM reference)

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  display_name TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS receipts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  store_name TEXT NOT NULL,
  receipt_date TEXT NOT NULL,
  receipt_number TEXT,
  currency TEXT NOT NULL DEFAULT 'UZS',
  total_amount DOUBLE PRECISION NOT NULL DEFAULT 0,
  primary_category TEXT NOT NULL DEFAULT 'Boshqa',
  raw_ocr_text TEXT,
  preprocessing_summary TEXT,
  source_type TEXT NOT NULL DEFAULT 'ocr',
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS receipt_items (
  id SERIAL PRIMARY KEY,
  receipt_id INTEGER NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  quantity DOUBLE PRECISION NOT NULL DEFAULT 1,
  unit_price DOUBLE PRECISION NOT NULL DEFAULT 0,
  total_price DOUBLE PRECISION NOT NULL DEFAULT 0,
  category TEXT NOT NULL DEFAULT 'Boshqa',
  classification_method TEXT NOT NULL DEFAULT 'rule'
);
