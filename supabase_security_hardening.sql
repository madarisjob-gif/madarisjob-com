-- ==============================================================================
-- MADRASA ISLAMIA BASATPUR - SUPABASE SECURITY HARDENING MIGRATION
-- ==============================================================================
-- Purpose:
--  1. Move Admin PIN hash out of public.admissions into a locked private table
--     (`public.app_admin_secrets`) with ZERO anon SELECT access.
--  2. Provide PostgreSQL SECURITY DEFINER RPCs (`verify_admin_pin`, `change_admin_pin`)
--     so password verification runs inside PostgreSQL without exposing hashes to clients.
--  3. Move public non-secret collections (`SYSTEM_COLLECTION_*`) out of `admissions`
--     into a dedicated `public.site_collections` table.
--  4. Hide any residual `SYSTEM_%` rows from public `admissions` SELECT queries.
--
-- Run this once in Supabase Dashboard -> SQL Editor -> Run.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Dedicated private Admin Secrets table (RLS enabled, ZERO policies = no REST read/write)
CREATE TABLE IF NOT EXISTS public.app_admin_secrets (
    key TEXT PRIMARY KEY,
    pin_hash TEXT NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.app_admin_secrets ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  existing_pin TEXT;
BEGIN
  SELECT aadhaar INTO existing_pin
  FROM public.admissions
  WHERE reg_id = 'SYSTEM_ADMIN_CONFIG'
  LIMIT 1;

  IF existing_pin IS NOT NULL AND length(trim(existing_pin)) > 0 AND trim(existing_pin) <> '1234' THEN
    IF existing_pin LIKE 'sha256$%' THEN
      INSERT INTO public.app_admin_secrets (key, pin_hash)
      VALUES ('admin_pin', trim(existing_pin))
      ON CONFLICT (key) DO UPDATE SET pin_hash = EXCLUDED.pin_hash, updated_at = NOW();
    ELSE
      INSERT INTO public.app_admin_secrets (key, pin_hash)
      VALUES ('admin_pin', 'sha256$' || encode(digest('MIB_BASATPUR_V1:' || trim(existing_pin), 'sha256'), 'hex'))
      ON CONFLICT (key) DO UPDATE SET pin_hash = EXCLUDED.pin_hash, updated_at = NOW();
    END IF;
  END IF;
END $$;

-- 2. Dedicated Public Site Collections table (notices, videos, prayerTimes, stats, etc.)
CREATE TABLE IF NOT EXISTS public.site_collections (
    key TEXT PRIMARY KEY,
    data JSONB NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.site_collections ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public read site_collections" ON public.site_collections;
CREATE POLICY "Public read site_collections"
ON public.site_collections FOR SELECT
USING (true);

DROP POLICY IF EXISTS "Public upsert site_collections" ON public.site_collections;
CREATE POLICY "Public upsert site_collections"
ON public.site_collections FOR INSERT
WITH CHECK (true);

DROP POLICY IF EXISTS "Public update site_collections" ON public.site_collections;
CREATE POLICY "Public update site_collections"
ON public.site_collections FOR UPDATE
USING (true)
WITH CHECK (true);

-- Migrate existing SYSTEM_COLLECTION_* rows into public.site_collections safely
INSERT INTO public.site_collections (key, data, updated_at)
SELECT
  replace(reg_id, 'SYSTEM_COLLECTION_', '') AS key,
  address::jsonb AS data,
  COALESCE(updated_at, NOW()) AS updated_at
FROM public.admissions
WHERE reg_id LIKE 'SYSTEM_COLLECTION_%'
  AND address IS NOT NULL
  AND trim(address) <> ''
ON CONFLICT (key) DO UPDATE
SET data = EXCLUDED.data,
    updated_at = EXCLUDED.updated_at;

-- 3. Remove SYSTEM_ADMIN_CONFIG from public.admissions now that it lives safely in app_admin_secrets
DELETE FROM public.admissions WHERE reg_id = 'SYSTEM_ADMIN_CONFIG';

-- 4. Restrict public.admissions SELECT so no SYSTEM_* row can ever be queried via REST API
DROP POLICY IF EXISTS "Allow public read on admissions" ON public.admissions;
CREATE POLICY "Allow public read on admissions"
ON public.admissions FOR SELECT
USING (reg_id NOT LIKE 'SYSTEM_%');

-- 5. Server-side SECURITY DEFINER RPC for Admin Login Verification
CREATE OR REPLACE FUNCTION public.verify_admin_pin(p_pin TEXT DEFAULT '', p_hash TEXT DEFAULT '')
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  stored_hash TEXT;
  computed_hash TEXT;
BEGIN
  SELECT pin_hash INTO stored_hash FROM public.app_admin_secrets WHERE key = 'admin_pin' LIMIT 1;
  IF stored_hash IS NULL OR length(trim(stored_hash)) = 0 THEN
    RETURN FALSE;
  END IF;

  IF p_hash IS NOT NULL AND length(trim(p_hash)) > 0 THEN
    IF trim(p_hash) = stored_hash THEN
      RETURN TRUE;
    END IF;
  END IF;

  IF p_pin IS NOT NULL AND length(trim(p_pin)) > 0 THEN
    computed_hash := 'sha256$' || encode(digest('MIB_BASATPUR_V1:' || trim(p_pin), 'sha256'), 'hex');
    IF computed_hash = stored_hash OR trim(p_pin) = stored_hash THEN
      RETURN TRUE;
    END IF;
  END IF;

  RETURN FALSE;
END;
$$;

-- 6. Server-side SECURITY DEFINER RPC to Change Admin PIN safely
CREATE OR REPLACE FUNCTION public.change_admin_pin(p_current_pin TEXT, p_new_pin TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  is_valid BOOLEAN;
  new_hash TEXT;
BEGIN
  IF p_new_pin IS NULL OR length(trim(p_new_pin)) < 4 THEN
    RETURN FALSE;
  END IF;

  SELECT public.verify_admin_pin(p_current_pin, '') INTO is_valid;
  IF NOT COALESCE(is_valid, FALSE) THEN
    RETURN FALSE;
  END IF;

  new_hash := 'sha256$' || encode(digest('MIB_BASATPUR_V1:' || trim(p_new_pin), 'sha256'), 'hex');
  INSERT INTO public.app_admin_secrets (key, pin_hash, updated_at)
  VALUES ('admin_pin', new_hash, NOW())
  ON CONFLICT (key) DO UPDATE SET pin_hash = EXCLUDED.pin_hash, updated_at = NOW();

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_admin_pin(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_admin_pin(TEXT, TEXT) TO anon, authenticated;
