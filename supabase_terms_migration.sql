-- ==============================================================================
-- MADRASA ISLAMIA BASATPUR - GUARDIAN TERMS & DECLARATION COLUMNS MIGRATION
-- ==============================================================================
-- Purpose: Add persistent boolean & ISO timestamp columns on public.admissions
--          for mandatory guardian agreement audit tracking.
-- Run once in Supabase Dashboard -> SQL Editor -> Run.
-- ==============================================================================

ALTER TABLE public.admissions
  ADD COLUMN IF NOT EXISTS terms_accepted BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;
