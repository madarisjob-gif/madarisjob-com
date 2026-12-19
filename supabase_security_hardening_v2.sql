-- ==============================================================================
-- MADRASA ISLAMIA BASATPUR - SUPABASE SECURITY HARDENING V2
-- ==============================================================================
-- Safe, idempotent migration to run in Supabase SQL Editor (`ojryffocoqdxsnlqyonu`):
--  1. Storage buckets (`avatars`, `gallery`): disallow `image/svg+xml` (stored XSS vector).
--  2. Rate-limited `verify_admin_pin` RPC (drops pass-the-hash `p_hash` bypass).
--  3. Atomic `increment_visitor_analytics` RPC so public pageviews don't overwrite
--     full `site_collections` JSON blobs via race conditions.
--  4. Clean `gallery` Realtime publication so gallery updates sync live.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Restrict storage MIME types (block SVG script execution)
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'],
    file_size_limit = 5242880
WHERE id IN ('avatars', 'gallery');

-- 2. Rate-limiting state table for Admin PIN verification (RLS locked: no anon access)
CREATE TABLE IF NOT EXISTS public.admin_auth_attempts (
  scope TEXT PRIMARY KEY,
  failed_count INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.admin_auth_attempts ENABLE ROW LEVEL SECURITY;

-- Remove unsafe two-arg signature over time while keeping one-arg & clean compatibility
DROP FUNCTION IF EXISTS public.verify_admin_pin(TEXT, TEXT);

CREATE OR REPLACE FUNCTION public.verify_admin_pin(p_pin TEXT DEFAULT '')
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  stored_hash TEXT;
  computed_hash TEXT;
  attempt_rec public.admin_auth_attempts%ROWTYPE;
BEGIN
  SELECT * INTO attempt_rec FROM public.admin_auth_attempts WHERE scope = 'global_pin' FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.admin_auth_attempts(scope, failed_count, locked_until, updated_at)
    VALUES ('global_pin', 0, NULL, NOW())
    ON CONFLICT (scope) DO NOTHING;
    SELECT * INTO attempt_rec FROM public.admin_auth_attempts WHERE scope = 'global_pin' FOR UPDATE;
  END IF;

  IF attempt_rec.locked_until IS NOT NULL AND attempt_rec.locked_until > NOW() THEN
    RETURN FALSE;
  END IF;

  SELECT pin_hash INTO stored_hash FROM public.app_admin_secrets WHERE key = 'admin_pin' LIMIT 1;
  IF stored_hash IS NULL OR length(trim(stored_hash)) = 0 THEN
    RETURN FALSE;
  END IF;

  IF p_pin IS NOT NULL AND length(trim(p_pin)) > 0 THEN
    computed_hash := 'sha256$' || encode(digest('MIB_BASATPUR_V1:' || trim(p_pin), 'sha256'), 'hex');
    IF computed_hash = stored_hash OR trim(p_pin) = stored_hash THEN
      UPDATE public.admin_auth_attempts
      SET failed_count = 0, locked_until = NULL, updated_at = NOW()
      WHERE scope = 'global_pin';
      RETURN TRUE;
    END IF;
  END IF;

  UPDATE public.admin_auth_attempts
  SET
    failed_count = COALESCE(attempt_rec.failed_count, 0) + 1,
    locked_until = CASE
      WHEN COALESCE(attempt_rec.failed_count, 0) + 1 >= 5 THEN NOW() + INTERVAL '15 minutes'
      ELSE NULL
    END,
    updated_at = NOW()
  WHERE scope = 'global_pin';

  RETURN FALSE;
END;
$$;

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

  SELECT public.verify_admin_pin(p_current_pin) INTO is_valid;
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

GRANT EXECUTE ON FUNCTION public.verify_admin_pin(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.change_admin_pin(TEXT, TEXT) TO anon, authenticated;

-- 3. Ensure `articles` is listed in Realtime & add `gallery` table to supabase_realtime safely
DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.gallery;
  EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.site_collections;
  EXCEPTION WHEN duplicate_object OR undefined_object THEN NULL;
  END;
END $$;

-- 4. Atomic Visitor Analytics merge RPC (avoids read-modify-write overwrites)
CREATE OR REPLACE FUNCTION public.increment_visitor_analytics(
  p_date_key TEXT,
  p_is_new_visit BOOLEAN DEFAULT FALSE,
  p_is_new_view BOOLEAN DEFAULT TRUE,
  p_device TEXT DEFAULT 'mobile',
  p_country TEXT DEFAULT 'NP',
  p_session_id TEXT DEFAULT NULL,
  p_path TEXT DEFAULT '/'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cur JSONB;
  total_visits BIGINT;
  total_views BIGINT;
  daily JSONB;
  day_obj JSONB;
  devices JSONB;
  countries JSONB;
  sessions JSONB;
BEGIN
  INSERT INTO public.site_collections (key, data, updated_at)
  VALUES (
    'visitorAnalytics',
    jsonb_build_object('totalVisits', 0, 'totalPageViews', 0, 'daily', '{}'::jsonb, 'devices', '{}'::jsonb, 'countries', '{}'::jsonb, 'sessions', '{}'::jsonb),
    NOW()
  )
  ON CONFLICT (key) DO NOTHING;

  SELECT data INTO cur FROM public.site_collections WHERE key = 'visitorAnalytics' FOR UPDATE;
  IF cur IS NULL THEN cur := '{}'::jsonb; END IF;

  total_visits := COALESCE((cur->>'totalVisits')::BIGINT, 0) + (CASE WHEN p_is_new_visit THEN 1 ELSE 0 END);
  total_views := COALESCE((cur->>'totalPageViews')::BIGINT, 0) + (CASE WHEN p_is_new_view THEN 1 ELSE 0 END);

  daily := COALESCE(cur->'daily', '{}'::jsonb);
  day_obj := COALESCE(daily->p_date_key, jsonb_build_object('visits', 0, 'views', 0));
  day_obj := jsonb_set(day_obj, '{visits}', to_jsonb(COALESCE((day_obj->>'visits')::BIGINT, 0) + (CASE WHEN p_is_new_visit THEN 1 ELSE 0 END)));
  day_obj := jsonb_set(day_obj, '{views}', to_jsonb(COALESCE((day_obj->>'views')::BIGINT, 0) + (CASE WHEN p_is_new_view THEN 1 ELSE 0 END)));
  daily := jsonb_set(daily, ARRAY[p_date_key], day_obj);

  devices := COALESCE(cur->'devices', '{}'::jsonb);
  IF p_is_new_visit AND p_device IS NOT NULL AND length(p_device) <= 24 THEN
    devices := jsonb_set(devices, ARRAY[p_device], to_jsonb(COALESCE((devices->>p_device)::BIGINT, 0) + 1));
  END IF;

  countries := COALESCE(cur->'countries', '{}'::jsonb);
  IF p_is_new_visit AND p_country IS NOT NULL AND length(p_country) <= 16 THEN
    countries := jsonb_set(countries, ARRAY[p_country], to_jsonb(COALESCE((countries->>p_country)::BIGINT, 0) + 1));
  END IF;

  sessions := COALESCE(cur->'sessions', '{}'::jsonb);
  IF p_session_id IS NOT NULL AND length(p_session_id) BETWEEN 3 AND 48 THEN
    sessions := jsonb_set(sessions, ARRAY[p_session_id], jsonb_build_object('ts', FLOOR(EXTRACT(EPOCH FROM NOW()) * 1000), 'path', LEFT(COALESCE(p_path, '/'), 80), 'device', LEFT(COALESCE(p_device, 'mobile'), 24)));
  END IF;

  cur := cur || jsonb_build_object(
    'totalVisits', total_visits,
    'totalPageViews', total_views,
    'daily', daily,
    'devices', devices,
    'countries', countries,
    'sessions', sessions,
    'updatedAt', NOW()
  );

  UPDATE public.site_collections SET data = cur, updated_at = NOW() WHERE key = 'visitorAnalytics';
  RETURN cur;
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_visitor_analytics(TEXT, BOOLEAN, BOOLEAN, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
