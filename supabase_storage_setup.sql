-- ==============================================================================
-- MADRASA ISLAMIA BASATPUR - SUPABASE STORAGE BUCKETS & GALLERY TABLE SETUP
-- ==============================================================================
-- Safe to run in Supabase SQL Editor (avoids ERROR 42501 on storage.objects).
-- ==============================================================================

-- 1. Create dedicated public.gallery table for storing compressed WebP URLs
CREATE TABLE IF NOT EXISTS public.gallery (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL DEFAULT 'campus',
    title_urdu TEXT NOT NULL,
    title_en TEXT DEFAULT '',
    caption TEXT DEFAULT '',
    image TEXT NOT NULL,
    storage_path TEXT DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.gallery ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public full access to gallery" ON public.gallery;
CREATE POLICY "Public full access to gallery" ON public.gallery
FOR ALL USING (true) WITH CHECK (true);

-- 2. Create or update public 'avatars' and 'gallery' storage buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    (
        'avatars',
        'avatars',
        true,
        5242880,
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']
    ),
    (
        'gallery',
        'gallery',
        true,
        5242880,
        ARRAY['image/webp', 'image/jpeg', 'image/png']
    )
ON CONFLICT (id) DO UPDATE SET
    public = true,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 3. Safely apply storage.objects policies if current role has ownership;
--    otherwise skip cleanly without throwing ERROR 42501 (policies can be added in Storage -> Policies UI).
DO $$
BEGIN
    EXECUTE 'DROP POLICY IF EXISTS "Public can view avatar images" ON storage.objects';
    EXECUTE 'CREATE POLICY "Public can view avatar images" ON storage.objects FOR SELECT USING (bucket_id = ''avatars'')';
    EXECUTE 'DROP POLICY IF EXISTS "Public can upload avatar images" ON storage.objects';
    EXECUTE 'CREATE POLICY "Public can upload avatar images" ON storage.objects FOR INSERT WITH CHECK (bucket_id = ''avatars'')';
    EXECUTE 'DROP POLICY IF EXISTS "Public can update avatar images" ON storage.objects';
    EXECUTE 'CREATE POLICY "Public can update avatar images" ON storage.objects FOR UPDATE USING (bucket_id = ''avatars'')';
    EXECUTE 'DROP POLICY IF EXISTS "Public can delete avatar images" ON storage.objects';
    EXECUTE 'CREATE POLICY "Public can delete avatar images" ON storage.objects FOR DELETE USING (bucket_id = ''avatars'')';

    EXECUTE 'DROP POLICY IF EXISTS "Public can view gallery images" ON storage.objects';
    EXECUTE 'CREATE POLICY "Public can view gallery images" ON storage.objects FOR SELECT USING (bucket_id = ''gallery'')';
    EXECUTE 'DROP POLICY IF EXISTS "Public can upload gallery images" ON storage.objects';
    EXECUTE 'CREATE POLICY "Public can upload gallery images" ON storage.objects FOR INSERT WITH CHECK (bucket_id = ''gallery'')';
    EXECUTE 'DROP POLICY IF EXISTS "Public can update gallery images" ON storage.objects';
    EXECUTE 'CREATE POLICY "Public can update gallery images" ON storage.objects FOR UPDATE USING (bucket_id = ''gallery'')';
    EXECUTE 'DROP POLICY IF EXISTS "Public can delete gallery images" ON storage.objects';
    EXECUTE 'CREATE POLICY "Public can delete gallery images" ON storage.objects FOR DELETE USING (bucket_id = ''gallery'')';
EXCEPTION
    WHEN insufficient_privilege THEN
        RAISE NOTICE 'Buckets & public.gallery created! Add SELECT/INSERT/UPDATE/DELETE policies in Supabase Dashboard -> Storage -> Policies if uploads return permission errors.';
END $$;
