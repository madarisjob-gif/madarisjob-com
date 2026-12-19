-- ============================================================================
-- MADRASA ISLAMIA BASATPUR BARA NEPAL
-- BASE SETUP: public.students TABLE (safe / idempotent, no data deletion)
-- ============================================================================
-- Run this FIRST in Supabase SQL Editor, then run:
--   supabase_dual_roll_migration.sql
--
-- This script only CREATES what is missing. It never deletes or overwrites
-- existing student rows.
-- ============================================================================

-- No extensions required for this table (IDs are supplied by the app).

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ----------------------------------------------------------------------------
-- 1) STUDENTS TABLE
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.students (
    id TEXT PRIMARY KEY,
    roll_no TEXT UNIQUE NOT NULL,
    id_card_no TEXT,
    name TEXT NOT NULL,
    name_urdu TEXT,
    name_en TEXT,
    student_name TEXT,
    student_name_en TEXT,
    father_name TEXT,
    father_urdu TEXT,
    father_en TEXT,
    dept_name TEXT,
    course TEXT,
    class_name TEXT,
    age TEXT,
    dob DATE,
    blood_group TEXT DEFAULT 'B+',
    phone TEXT,
    national_id TEXT,
    aadhaar TEXT,
    address TEXT,
    address_en TEXT,
    origin TEXT,
    boarding TEXT,
    category_badge TEXT,
    student_type TEXT DEFAULT 'muqeem',
    roll_number INTEGER,
    gender TEXT DEFAULT 'boy',
    id_card_status TEXT DEFAULT 'pending',
    image TEXT,
    photo_url TEXT,
    validity TEXT DEFAULT '2026-2027ء',
    academic_year TEXT DEFAULT '2026-2027',
    admission_date DATE DEFAULT CURRENT_DATE,
    status TEXT DEFAULT 'active',
    sponsorship_status TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Keep the timestamp trigger (drop + recreate is safe; it touches no data)
DROP TRIGGER IF EXISTS trg_students_updated_at ON public.students;
CREATE TRIGGER trg_students_updated_at
BEFORE UPDATE ON public.students
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ----------------------------------------------------------------------------
-- 2) ROW LEVEL SECURITY (same policies as the existing portal migration)
-- ----------------------------------------------------------------------------
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on students" ON public.students;
CREATE POLICY "Allow public read on students" ON public.students FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on students" ON public.students;
CREATE POLICY "Allow public insert on students" ON public.students FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on students" ON public.students;
CREATE POLICY "Allow public update on students" ON public.students FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Allow public delete on students" ON public.students;
CREATE POLICY "Allow public delete on students" ON public.students FOR DELETE USING (true);

-- ----------------------------------------------------------------------------
-- 3) REALTIME (only if the Supabase publication exists)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables
       WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public'
         AND tablename = 'students'
     )
  THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.students;
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- VERIFICATION
-- ----------------------------------------------------------------------------
-- SELECT count(*) FROM public.students;
