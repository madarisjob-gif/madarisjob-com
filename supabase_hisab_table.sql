-- Optional dedicated PostgreSQL table for Monthly Hisab (Income & Expense Ledger)
-- Run in Supabase SQL Editor if you also want row-level relational reporting.
-- Note: The live portal already syncs all accounts live via `site_collections` ('donations').

CREATE TABLE IF NOT EXISTS public.madrasa_hisab (
  id TEXT PRIMARY KEY,
  entry_date DATE NOT NULL DEFAULT CURRENT_DATE,
  type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
  source_or_reason TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'متفرق',
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  status TEXT NOT NULL DEFAULT 'Verified' CHECK (status IN ('Verified', 'Pending')),
  txn_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_madrasa_hisab_date
  ON public.madrasa_hisab (entry_date DESC);

CREATE INDEX IF NOT EXISTS idx_madrasa_hisab_type
  ON public.madrasa_hisab (type);

ALTER TABLE public.madrasa_hisab ENABLE ROW LEVEL SECURITY;

-- Public Read-Only access for verified transparent monthly accounts
DROP POLICY IF EXISTS "Public read verified hisab" ON public.madrasa_hisab;
CREATE POLICY "Public read verified hisab"
  ON public.madrasa_hisab
  FOR SELECT
  USING (status = 'Verified');

-- Authenticated Admin full write access
DROP POLICY IF EXISTS "Authenticated manage hisab" ON public.madrasa_hisab;
CREATE POLICY "Authenticated manage hisab"
  ON public.madrasa_hisab
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);
