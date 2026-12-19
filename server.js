/**
 * ==============================================================================
 * MADRASA ISLAMIA BASATPUR - PRODUCTION SUPABASE BACKEND SERVER
 * ==============================================================================
 * Express.js REST API Server connected to Supabase PostgreSQL Database.
 * Provides complete CRUD operations for Students, Teachers, and Admissions.
 * ==============================================================================
 */

const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;
const DIST_DIR = path.join(__dirname, 'dist-firebase');
const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

const ALLOWED_ORIGINS = new Set([
  'https://madrasabasatpur.com',
  'https://www.madrasabasatpur.com',
  'https://madrasabasatpur.web.app',
  'https://madrasa-basatpur.web.app'
]);
if (process.env.SITE_URL) ALLOWED_ORIGINS.add(process.env.SITE_URL.replace(/\/+$/, ''));

function isValidIdParam(val) {
  return typeof val === 'string' && SAFE_ID_RE.test(val.trim());
}

function normalizeStudentType(val, boarding) {
  const raw = String(val || '').trim().toLowerCase();
  if (raw === 'local' || raw === 'maqami' || (boarding && String(boarding).includes('مقامی'))) {
    return 'maqami';
  }
  return 'muqeem';
}

function requireAdmin(req, res, next) {
  const secret = process.env.ADMIN_API_TOKEN || process.env.ADMIN_PASSWORD || '';
  if (!secret || secret === 'admin123' || secret.length < 8) {
    return res.status(503).json({ success: false, error: 'Admin API authentication is not securely configured on server' });
  }
  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : String(req.headers['x-admin-token'] || '').trim();
  const a = Buffer.from(token);
  const b = Buffer.from(secret);
  if (!token || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ success: false, error: 'Unauthorized admin request' });
  }
  next();
}

// Enable restricted CORS and JSON parsing (supporting compressed images up to 15MB)
app.use(cors({
  origin: (origin, cb) => {
    if (!origin || ALLOWED_ORIGINS.has(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) {
      return cb(null, true);
    }
    return cb(new Error('Origin not allowed by CORS'));
  }
}));
app.use(express.json({ limit: '15mb' }));
app.use(express.urlencoded({ extended: true, limit: '15mb' }));

// Serve only built public static frontend files (never .env, backups, or server source)
app.use(express.static(DIST_DIR));

// Initialize Supabase Client
const SITE_URL = process.env.SITE_URL || 'https://madrasabasatpur.com';

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://your-project-ref.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || 'your-anon-key';

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

console.log(`[SupabaseBackend] Site URL: ${SITE_URL}`);
console.log(`[SupabaseBackend] Initialized Supabase client for: ${SUPABASE_URL}`);

/* ==============================================================================
 * 1. STUDENTS CRUD APIS
 * ============================================================================== */

// GET /api/students - Fetch all students
app.get('/api/students', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('students')
      .select('id,roll_no,id_card_no,name,name_urdu,name_en,student_name,student_name_en,father_name,father_urdu,father_en,dept_name,course,class_name,age,blood_group,address,address_en,origin,boarding,category_badge,student_type,gender,id_card_status,image,photo_url,validity,academic_year,admission_date,status,sponsorship_status,created_at')
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json({ success: true, count: data.length, data });
  } catch (err) {
    console.error('Error fetching students:', err);
    res.status(500).json({ success: false, error: 'Database query failed' });
  }
});

// GET /api/students/:rollNo - Fetch single student by rollNo
app.get('/api/students/:rollNo', async (req, res) => {
  try {
    const rollNo = String(req.params.rollNo || '').trim();
    if (!isValidIdParam(rollNo)) {
      return res.status(400).json({ success: false, error: 'Invalid rollNo format' });
    }
    const { data, error } = await supabase
      .from('students')
      .select('id,roll_no,id_card_no,name,name_urdu,name_en,student_name,student_name_en,father_name,father_urdu,father_en,dept_name,course,class_name,age,blood_group,address,address_en,origin,boarding,category_badge,student_type,gender,id_card_status,image,photo_url,validity,academic_year,admission_date,status,sponsorship_status,created_at')
      .or(`roll_no.eq.${rollNo},id.eq.${rollNo}`)
      .single();

    if (error) return res.status(404).json({ success: false, error: 'Student not found' });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Database query failed' });
  }
});

// POST /api/students - Create or Upsert Student
app.post('/api/students', requireAdmin, async (req, res) => {
  try {
    const st = req.body;
    const id = st.id || st.rollNo;
    const rollNo = st.rollNo || st.id;

    if (!rollNo || !st.name) {
      return res.status(400).json({ success: false, error: 'rollNo and name are required' });
    }

    const payload = {
      id: id,
      roll_no: rollNo,
      id_card_no: st.idCardNo || ('BSTP-' + rollNo.split('-').pop()),
      name: st.name || st.nameUrdu,
      name_urdu: st.nameUrdu || st.name,
      name_en: st.nameEn || '',
      student_name: st.name || st.nameUrdu,
      student_name_en: st.nameEn || '',
      father_name: st.fatherName || st.fatherUrdu || '',
      father_urdu: st.fatherUrdu || st.fatherName || '',
      father_en: st.fatherEn || '',
      dept_name: st.deptName || st.course || 'شعبہ تحفیظ القرآن الکریم',
      course: st.course || st.deptName || 'شعبہ تحفیظ القرآن الکریم',
      class_name: st.className || st.deptName || '',
      age: String(st.age || '14'),
      blood_group: st.bloodGroup || 'B+',
      phone: st.phone || '',
      national_id: st.nationalId || st.aadhaar || '',
      aadhaar: st.nationalId || st.aadhaar || '',
      address: st.address || 'بستپور، ضلع بارا، نیپال',
      address_en: st.addressEn || 'Basatpur, Bara, Nepal',
      origin: st.origin || st.address || '',
      boarding: st.boarding || 'مقیم طالب علم (دار الاقامہ)',
      category_badge: st.categoryBadge || '',
      student_type: normalizeStudentType(st.studentType, st.boarding),
      gender: st.gender || 'boy',
      id_card_status: st.idCardStatus || 'pending',
      image: st.image || st.photoUrl || '',
      photo_url: st.image || st.photoUrl || '',
      validity: st.validity || '2026-2027ء',
      status: st.status || 'active',
      sponsorship_status: st.sponsorshipStatus || ''
    };

    const { data, error } = await supabase
      .from('students')
      .upsert(payload, { onConflict: 'id' })
      .select();

    if (error) throw error;
    res.status(201).json({ success: true, message: 'Student saved permanently', data: data[0] });
  } catch (err) {
    console.error('Error saving student:', err);
    res.status(500).json({ success: false, error: 'Failed to save student' });
  }
});

// PATCH /api/students/:rollNo/approve - Approve Student ID Card permission
app.patch('/api/students/:rollNo/approve', requireAdmin, async (req, res) => {
  try {
    const rollNo = String(req.params.rollNo || '').trim();
    if (!isValidIdParam(rollNo)) {
      return res.status(400).json({ success: false, error: 'Invalid rollNo format' });
    }
    const { idCardStatus } = req.body || {};
    const status = idCardStatus || 'approved';

    const { data, error } = await supabase
      .from('students')
      .update({ id_card_status: status, updated_at: new Date().toISOString() })
      .or(`roll_no.eq.${rollNo},id.eq.${rollNo}`)
      .select();

    if (error) throw error;
    res.json({ success: true, message: `Student status set to ${status}`, data: data[0] });
  } catch (err) {
    console.error('Error approving student:', err);
    res.status(500).json({ success: false, error: 'Failed to update status' });
  }
});

// DELETE /api/students/:rollNo - Delete Student
app.delete('/api/students/:rollNo', requireAdmin, async (req, res) => {
  try {
    const rollNo = String(req.params.rollNo || '').trim();
    if (!isValidIdParam(rollNo)) {
      return res.status(400).json({ success: false, error: 'Invalid rollNo format' });
    }
    const { error } = await supabase
      .from('students')
      .delete()
      .or(`roll_no.eq.${rollNo},id.eq.${rollNo}`);

    if (error) throw error;
    res.json({ success: true, message: `Student ${rollNo} permanently deleted` });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to delete student' });
  }
});

/* ==============================================================================
 * 2. TEACHERS CRUD APIS
 * ============================================================================== */

// GET /api/teachers - Fetch all teachers
app.get('/api/teachers', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('teachers')
      .select('*')
      .order('id', { ascending: true });

    if (error) throw error;
    res.json({ success: true, count: data.length, data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/teachers - Create or Update Teacher
app.post('/api/teachers', requireAdmin, async (req, res) => {
  try {
    const t = req.body;
    const id = String(t.id || Date.now());

    const payload = {
      id: id,
      id_card_no: t.idCardNo || ('BSTP-FAC-' + id),
      name_urdu: t.nameUrdu || t.name,
      name_en: t.nameEn || '',
      designation_urdu: t.designationUrdu || t.desigUrdu || 'استاذ گرامی',
      designation_en: t.designationEn || t.desigEn || 'Mudarris',
      department: t.department || 'شعبہ دینیات',
      father_name: t.fatherName || t.fatherUrdu || '',
      father_en: t.fatherEn || '',
      phone: t.phone || '',
      address: t.address || 'بستپور، ضلع بارا، نیپال',
      blood_group: t.bloodGroup || 'O+',
      joining_date: t.joiningDate || '2020ء',
      session: t.session || '2024 - 2027ء',
      image: t.image || t.photoUrl || '',
      photo_url: t.image || t.photoUrl || '',
      status: t.status || 'active'
    };

    const { data, error } = await supabase
      .from('teachers')
      .upsert(payload, { onConflict: 'id' })
      .select();

    if (error) throw error;
    res.status(201).json({ success: true, message: 'Teacher saved permanently', data: data[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to save teacher' });
  }
});

// DELETE /api/teachers/:id - Delete Teacher
app.delete('/api/teachers/:id', requireAdmin, async (req, res) => {
  try {
    const id = String(req.params.id || '').trim();
    if (!isValidIdParam(id)) {
      return res.status(400).json({ success: false, error: 'Invalid teacher id' });
    }
    const { error } = await supabase
      .from('teachers')
      .delete()
      .eq('id', id);

    if (error) throw error;
    res.json({ success: true, message: `Teacher ${id} permanently deleted` });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to delete teacher' });
  }
});

/* ==============================================================================
 * 3. ADMISSIONS CRUD APIS
 * ============================================================================== */

// GET /api/admissions - Fetch all admission applications (Admin protected)
app.get('/api/admissions', requireAdmin, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('admissions')
      .select('*')
      .not('reg_id', 'like', 'SYSTEM_%')
      .order('created_at', { ascending: false });

    if (error) throw error;
    res.json({ success: true, count: data.length, data });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to fetch admissions' });
  }
});

// POST /api/admissions - Submit Online Admission Form (Public)
app.post('/api/admissions', async (req, res) => {
  try {
    const adm = req.body || {};
    if (!adm.studentName && !adm.name) {
      return res.status(400).json({ success: false, error: 'Student name is required' });
    }
    if (!adm.termsAccepted && !adm.terms_accepted) {
      return res.status(400).json({ success: false, error: 'Terms & declaration acceptance is required' });
    }
    const regId = (adm.regId && isValidIdParam(String(adm.regId)) && !String(adm.regId).startsWith('SYSTEM_'))
      ? String(adm.regId).trim()
      : ('MIB-2026-' + Math.floor(1000 + Math.random() * 9000));

    const payload = {
      reg_id: regId,
      roll_no: adm.rollNo || '',
      id_card_no: adm.idCardNo || '',
      student_name: adm.studentName || adm.name,
      student_name_en: adm.studentNameEn || adm.nameEn || '',
      father_name: adm.fatherName || adm.fatherUrdu,
      father_name_en: adm.fatherNameEn || adm.fatherEn || '',
      age: String(adm.age || '14'),
      course: adm.course || 'شعبہ تحفیظ القرآن الکریم',
      dept_name: adm.course || 'شعبہ تحفیظ القرآن الکریم',
      phone: adm.phone || '',
      national_id: adm.nationalId || adm.aadhaar || '',
      aadhaar: adm.nationalId || adm.aadhaar || '',
      address: adm.address || '',
      address_en: adm.addressEn || '',
      student_photo: adm.studentPhoto || adm.image || '',
      image: adm.studentPhoto || adm.image || '',
      residence_type: adm.residenceType === 'local' ? 'local' : 'resident',
      student_type: normalizeStudentType(adm.studentType || adm.residenceType, adm.boarding),
      gender: adm.gender || 'boy',
      hostel: adm.hostel || '',
      boarding: adm.boarding || '',
      category_badge: adm.categoryBadge || '',
      terms_accepted: true,
      terms_accepted_at: adm.termsAcceptedAt || adm.terms_accepted_at || new Date().toISOString(),
      status: 'Pending',
      submitted_at: adm.submittedAt || new Date().toLocaleString()
    };

    const { data, error } = await supabase
      .from('admissions')
      .insert(payload)
      .select();

    if (error) throw error;
    res.status(201).json({ success: true, message: 'Admission submitted permanently', data: data[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to submit admission' });
  }
});

// PATCH /api/admissions/:regId/status - Update Admission Status (Approved / Pending / Rejected)
app.patch('/api/admissions/:regId/status', requireAdmin, async (req, res) => {
  try {
    const regId = String(req.params.regId || '').trim();
    if (!isValidIdParam(regId) || regId.startsWith('SYSTEM_')) {
      return res.status(400).json({ success: false, error: 'Invalid regId' });
    }
    const { status } = req.body || {};

    const patch = {
      status: status || 'Approved',
      updated_at: new Date().toISOString()
    };
    if (status === 'Approved') patch.approved_at = new Date().toISOString();

    const { data, error } = await supabase
      .from('admissions')
      .update(patch)
      .eq('reg_id', regId)
      .select();

    if (error) throw error;
    res.json({ success: true, message: `Admission ${regId} status updated to ${status}`, data: data[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to update admission status' });
  }
});

// DELETE /api/admissions/:regId - Delete Admission Application
app.delete('/api/admissions/:regId', requireAdmin, async (req, res) => {
  try {
    const regId = String(req.params.regId || '').trim();
    if (!isValidIdParam(regId) || regId.startsWith('SYSTEM_')) {
      return res.status(400).json({ success: false, error: 'Invalid regId' });
    }
    const { error } = await supabase
      .from('admissions')
      .delete()
      .eq('reg_id', regId);

    if (error) throw error;
    res.json({ success: true, message: `Admission ${regId} deleted` });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Failed to delete admission' });
  }
});

// Fallback to index.html for SPA routing inside dist-firebase
app.get('*', (req, res) => {
  res.sendFile(path.join(DIST_DIR, 'index.html'));
});

// Start Server
app.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(` Madrasa Islamia Basatpur Portal is Running on Port ${PORT}`);
  console.log(` Connected to Persistent Supabase Cloud Database`);
  console.log(`=======================================================`);
});
