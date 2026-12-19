-- ============================================================================
-- MADRASA ISLAMIA BASATPUR BARA NEPAL
-- DUAL ROLL NUMBER SYSTEM MIGRATION  (Muqeem / Maqami)
-- ============================================================================
-- یہ اسکرپٹ Supabase SQL Editor میں ایک بار چلائیں۔
-- یہ کسی بھی طالب علم کا ریکارڈ حذف یا اوور رائٹ نہیں کرتا (مکمل محفوظ / idempotent)۔
--
-- What it does, in order:
--   1. Adds student_type + roll_number columns ONLY if missing.
--   2. Maps legacy values (local -> maqami, resident -> muqeem) without deleting rows.
--   3. Back-fills roll_number for existing students (from the numeric part of roll_no).
--   4. Resolves any duplicate (student_type, roll_number) pairs above each category max.
--   5. Adds the CHECK constraint for 'muqeem' / 'maqami'.
--   6. Adds the composite UNIQUE constraint (student_type, roll_number).
--
-- Roll identity:
--   roll_no     = globally unique identity string  (e.g. MQ-25 / MK-12 / legacy MIB-01)
--   roll_number = independent per-category number  (Muqeem 1,2,3...  Maqami 1,2,3...)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) COLUMNS (safe / IF NOT EXISTS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS student_type TEXT;
ALTER TABLE public.students ADD COLUMN IF NOT EXISTS roll_number INTEGER;

-- ----------------------------------------------------------------------------
-- 2) NORMALIZE student_type WITHOUT TOUCHING ANY OTHER DATA
--    local/day -> maqami     resident/hostel/boarding -> muqeem
--    Anything unknown falls back to the boarding text, then to muqeem
--    (the app historically treated untyped boarders as residents).
-- ----------------------------------------------------------------------------

-- If an older CHECK constraint still restricts student_type to local/resident,
-- it would block the new values. Remove ONLY that specific legacy check.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname
    FROM pg_constraint
    WHERE conrelid = 'public.students'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%student_type%'
      AND (pg_get_constraintdef(oid) LIKE '%local%' OR pg_get_constraintdef(oid) LIKE '%resident%')
  LOOP
    EXECUTE format('ALTER TABLE public.students DROP CONSTRAINT %I', c.conname);
    RAISE NOTICE 'Dropped legacy student_type check constraint: %', c.conname;
  END LOOP;
END $$;

UPDATE public.students
SET student_type = CASE
    WHEN lower(trim(coalesce(student_type, ''))) IN ('maqami', 'local', 'day') THEN 'maqami'
    WHEN lower(trim(coalesce(student_type, ''))) IN ('muqeem', 'resident', 'hostel', 'boarding') THEN 'muqeem'
    WHEN coalesce(student_type, '') LIKE '%مقامی%' THEN 'maqami'
    WHEN coalesce(student_type, '') LIKE '%مقیم%' THEN 'muqeem'
    WHEN coalesce(boarding, '') LIKE '%مقامی%' THEN 'maqami'
    ELSE 'muqeem'
  END
WHERE student_type IS NULL
   OR student_type NOT IN ('muqeem', 'maqami');

-- ----------------------------------------------------------------------------
-- 3) BACK-FILL roll_number FOR EXISTING STUDENTS
--    Uses the trailing number of the existing roll_no (MIB-24 -> 24,
--    MIB-LOC-101 -> 101). Rows with no numeric part stay NULL (allowed:
--    PostgreSQL UNIQUE ignores NULLs).
-- ----------------------------------------------------------------------------
UPDATE public.students
SET roll_number = NULLIF(
      regexp_replace(coalesce(roll_no, id, ''), '^.*?([0-9]{1,6})[^0-9]*$', '\1'),
      ''
    )::int
WHERE roll_number IS NULL
  AND coalesce(roll_no, id, '') ~ '[0-9]';

-- ----------------------------------------------------------------------------
-- 4) DE-DUPLICATE (student_type, roll_number) BEFORE ADDING THE UNIQUE KEY
--    Duplicates are moved ABOVE the current maximum of their own category;
--    no existing row is deleted and no distinct number is overwritten.
-- ----------------------------------------------------------------------------
WITH dups AS (
  SELECT id,
         student_type,
         roll_number,
         row_number() OVER (
           PARTITION BY student_type, roll_number
           ORDER BY created_at NULLS LAST, id
         ) AS rn
  FROM public.students
  WHERE roll_number IS NOT NULL
),
maxes AS (
  SELECT student_type, max(roll_number) AS max_num
  FROM public.students
  WHERE roll_number IS NOT NULL
  GROUP BY student_type
),
to_fix AS (
  SELECT d.id,
         d.student_type,
         m.max_num + row_number() OVER (
           PARTITION BY d.student_type
           ORDER BY d.roll_number, d.id
         ) AS new_num
  FROM dups d
  JOIN maxes m USING (student_type)
  WHERE d.rn > 1
)
UPDATE public.students s
SET roll_number = f.new_num
FROM to_fix f
WHERE s.id = f.id;

-- ----------------------------------------------------------------------------
-- 5) CHECK CONSTRAINT (muqeem / maqami)  +  NOT NULL
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.students'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%student_type%'
      AND pg_get_constraintdef(oid) LIKE '%muqeem%'
      AND pg_get_constraintdef(oid) LIKE '%maqami%'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'students_student_type_check'
        AND conrelid = 'public.students'::regclass
    ) THEN
      ALTER TABLE public.students DROP CONSTRAINT students_student_type_check;
    END IF;
    ALTER TABLE public.students
      ADD CONSTRAINT students_student_type_check
      CHECK (student_type IN ('muqeem', 'maqami'));
  END IF;
END $$;

ALTER TABLE public.students ALTER COLUMN student_type SET DEFAULT 'muqeem';
ALTER TABLE public.students ALTER COLUMN student_type SET NOT NULL;

-- ----------------------------------------------------------------------------
-- 6) COMPOSITE UNIQUE KEY (both categories can start at 1, duplicates blocked)
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.students'::regclass
      AND contype = 'u'
      AND pg_get_constraintdef(oid) = 'UNIQUE (student_type, roll_number)'
  ) THEN
    IF EXISTS (
      SELECT 1 FROM pg_constraint
      WHERE conname = 'students_student_type_roll_number_key'
        AND conrelid = 'public.students'::regclass
    ) THEN
      ALTER TABLE public.students DROP CONSTRAINT students_student_type_roll_number_key;
    END IF;
    ALTER TABLE public.students
      ADD CONSTRAINT students_student_type_roll_number_key
      UNIQUE (student_type, roll_number);
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- VERIFICATION (optional - read-only)
-- ----------------------------------------------------------------------------
-- SELECT student_type, count(*) AS total,
--        min(roll_number) AS first_roll, max(roll_number) AS last_roll
-- FROM public.students
-- GROUP BY student_type;
--
-- SELECT roll_number, count(*) FROM public.students
-- WHERE roll_number IS NOT NULL
-- GROUP BY student_type, roll_number HAVING count(*) > 1;   -- must return 0 rows
