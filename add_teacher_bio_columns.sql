-- ==============================================================================
-- MADRASA ISLAMIA BASATPUR - ADD BIO & QUALIFICATION COLUMNS TO TEACHERS
-- ==============================================================================
-- Description: Adds bio_urdu, bio_en, qualification, and experience columns
-- to the public.teachers table for complete persistent teacher profile display.
-- ==============================================================================

ALTER TABLE public.teachers ADD COLUMN IF NOT EXISTS bio_urdu TEXT;
ALTER TABLE public.teachers ADD COLUMN IF NOT EXISTS bio_en TEXT;
ALTER TABLE public.teachers ADD COLUMN IF NOT EXISTS qualification TEXT;
ALTER TABLE public.teachers ADD COLUMN IF NOT EXISTS experience TEXT;
