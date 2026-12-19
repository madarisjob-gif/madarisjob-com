CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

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
    student_type TEXT DEFAULT 'local',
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

DROP TRIGGER IF EXISTS trg_students_updated_at ON public.students;
CREATE TRIGGER trg_students_updated_at
BEFORE UPDATE ON public.students
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.teachers (
    id TEXT PRIMARY KEY,
    id_card_no TEXT,
    name_urdu TEXT NOT NULL,
    name_en TEXT,
    designation_urdu TEXT,
    designation_en TEXT,
    department TEXT,
    father_name TEXT,
    father_en TEXT,
    phone TEXT,
    address TEXT,
    blood_group TEXT DEFAULT 'O+',
    joining_date TEXT,
    session TEXT DEFAULT '2024 - 2027ء',
    image TEXT,
    photo_url TEXT,
    status TEXT DEFAULT 'active',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_teachers_updated_at ON public.teachers;
CREATE TRIGGER trg_teachers_updated_at
BEFORE UPDATE ON public.teachers
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TABLE IF NOT EXISTS public.admissions (
    reg_id TEXT PRIMARY KEY,
    roll_no TEXT,
    id_card_no TEXT,
    student_name TEXT NOT NULL,
    student_name_en TEXT,
    father_name TEXT NOT NULL,
    father_name_en TEXT,
    age TEXT,
    course TEXT,
    dept_name TEXT,
    phone TEXT,
    national_id TEXT,
    aadhaar TEXT,
    address TEXT,
    address_en TEXT,
    student_photo TEXT,
    image TEXT,
    residence_type TEXT DEFAULT 'resident',
    student_type TEXT DEFAULT 'resident',
    gender TEXT DEFAULT 'boy',
    hostel TEXT,
    boarding TEXT,
    category_badge TEXT,
    status TEXT DEFAULT 'Pending',
    submitted_at TEXT,
    approved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_admissions_updated_at ON public.admissions;
CREATE TRIGGER trg_admissions_updated_at
BEFORE UPDATE ON public.admissions
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admissions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on students" ON public.students;
CREATE POLICY "Allow public read on students" ON public.students FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on students" ON public.students;
CREATE POLICY "Allow public insert on students" ON public.students FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on students" ON public.students;
CREATE POLICY "Allow public update on students" ON public.students FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Allow public delete on students" ON public.students;
CREATE POLICY "Allow public delete on students" ON public.students FOR DELETE USING (true);

DROP POLICY IF EXISTS "Allow public read on teachers" ON public.teachers;
CREATE POLICY "Allow public read on teachers" ON public.teachers FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on teachers" ON public.teachers;
CREATE POLICY "Allow public insert on teachers" ON public.teachers FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on teachers" ON public.teachers;
CREATE POLICY "Allow public update on teachers" ON public.teachers FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Allow public delete on teachers" ON public.teachers;
CREATE POLICY "Allow public delete on teachers" ON public.teachers FOR DELETE USING (true);

DROP POLICY IF EXISTS "Allow public read on admissions" ON public.admissions;
CREATE POLICY "Allow public read on admissions" ON public.admissions FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow public insert on admissions" ON public.admissions;
CREATE POLICY "Allow public insert on admissions" ON public.admissions FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow public update on admissions" ON public.admissions;
CREATE POLICY "Allow public update on admissions" ON public.admissions FOR UPDATE USING (true);

DROP POLICY IF EXISTS "Allow public delete on admissions" ON public.admissions;
CREATE POLICY "Allow public delete on admissions" ON public.admissions FOR DELETE USING (true);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'students'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.students;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'teachers'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.teachers;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables 
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'admissions'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.admissions;
  END IF;
END $$;

INSERT INTO public.students (
    id, roll_no, id_card_no, name, name_urdu, name_en, student_name, student_name_en,
    father_name, father_urdu, father_en, dept_name, course, class_name, age,
    phone, national_id, aadhaar, address, address_en, origin, boarding,
    category_badge, student_type, gender, id_card_status, image, photo_url,
    validity, status, sponsorship_status
) VALUES (
    'MIB-LOC-101', 'MIB-LOC-101', 'BSTP-LOC-101', 'صفیہ خاتون', 'صفیہ خاتون', 'SAFIYA KHATOON', 'صفیہ خاتون', 'SAFIYA KHATOON',
    'روز محمد انصاری', 'روز محمد انصاری', 'ROZ MOHAMMAD ANSARI', 'شعبہ ناظرہ و دینیات', 'شعبہ ناظرہ و دینیات', 'شعبہ ناظرہ و دینیات', '19',
    '+977 9705900449', '12-01-78-05044', '12-01-78-05044', 'بستپور، وارڈ 20، ضلع بارا، نیپال', 'Ward 20, Basatpur, District Bara, Nepal', 'بستپور، وارڈ 20، ضلع بارا، نیپال', 'مقامی طالبہ (ڈے اسکالر)',
    'مقامی طالبہ (بنات)', 'local', 'girl', 'approved', 'assets/students/safiya_khatoon_blue.jpg', 'assets/students/safiya_khatoon_blue.jpg',
    '2026-2027ء', 'active', 'مقامی ڈے اسکالر (بنات)'
) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, id_card_status = EXCLUDED.id_card_status, image = EXCLUDED.image;

INSERT INTO public.teachers (
    id, id_card_no, name_urdu, name_en, designation_urdu, designation_en,
    department, father_name, phone, address, blood_group, joining_date, session, image, status
) VALUES 
('1', 'BSTP-FAC-01', 'حضرت مولانا قاری عمران صاحب', 'Hazrat Maulana Qari Imran', 'صدر المدرسین و ناظم تعلیمات', 'Head Mudarris', 'شعبہ تجوید و قراءت', 'جناب والد محترم', '+977 9801490395', 'بستپور، وارڈ 4، ضلع بارا، نیپال', 'O+', '2011ء', '2024 - 2027ء', 'assets/hafiz_imran.jpg', 'active'),
('2', 'BSTP-FAC-02', 'مولانا مشتاق احمد قاسمی', 'Maulana Mushtaq Ahmad Qasmi', 'استاذ شعبہ عربی و فقہ', 'Senior Lecturer', 'شعبہ عربی و دینیات', 'قاسم علی', '+977 98111 22233', 'بستپور، ضلع بارا، نیپال', 'B+', '2015ء', '2024 - 2027ء', 'assets/logo.jpg', 'active'),
('5', 'BSTP-FAC-05', 'قاری محمد بلال نعمانی', 'Qari Mohammad Bilal Nomani', 'استاذ تجوید و حفظِ قرآن', 'Hafiz Instructor', 'شعبہ تحفیظ القرآن الکریم', 'نعمان احمد', '+977 98333 44455', 'بستپور، ضلع بارا، نیپال', 'A+', '2018ء', '2024 - 2027ء', 'assets/logo.jpg', 'active'),
('6', 'BSTP-FAC-06', 'ماسٹر عبد الرحیم انصاری', 'Master Abdul Rahim Ansari', 'استاذِ عصری تعلیم', 'Modern Teacher', 'شعبہ عصری تعلیم', 'رحیم بخش', '+977 98444 55566', 'بستپور، ضلع بارا، نیپال', 'AB+', '2020ء', '2024 - 2027ء', 'assets/logo.jpg', 'active')
ON CONFLICT (id) DO UPDATE SET name_urdu = EXCLUDED.name_urdu, image = EXCLUDED.image;
-- ==============================================================================
-- MADRASA ISLAMIA BASATPUR - SUPABASE STORAGE BUCKET & RLS POLICIES
-- ==============================================================================
-- Description: Creates the public 'avatars' storage bucket for Teachers, Students,
-- and Admission photos with 5MB upload limit, JPEG/PNG/WEBP support, and public RLS.
-- ==============================================================================

-- 1. Create or Update the 'avatars' storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'avatars',
    'avatars',
    true,
    5242880, -- 5 MB limit
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']
)
ON CONFLICT (id) DO UPDATE SET
    public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml'];

-- 2. Safely apply storage.objects RLS policies (storage.objects already has RLS enabled by Supabase)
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
EXCEPTION
    WHEN insufficient_privilege THEN
        RAISE NOTICE 'Avatar bucket ready. Configure storage.objects policies in Supabase Storage UI if needed.';
END $$;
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
