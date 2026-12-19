/**
 * ==============================================================================
 * MADRASA ISLAMIA BASATPUR - SUPABASE CLOUD & REALTIME SYNC ENGINE
 * ==============================================================================
 * Single authoritative cloud backend powered 100% by Supabase PostgreSQL,
 * Supabase Realtime WebSockets, and Supabase Storage ('avatars' bucket).
 * Handles:
 *  - Relational tables: students, teachers, admissions
 *  - System config & collections: Admin PIN, notices, exams, gallery, videos,
 *    prayerTimes, madrasaStats, library, siteContent, deletedRolls,
 *    kafalatStudents, huffazAlumni, teachersMeta
 * ==============================================================================
 */

(function () {
  'use strict';

  const DEFAULT_SUPABASE_CONFIG = {
    url: 'https://ojryffocoqdxsnlqyonu.supabase.co',
    anonKey: 'sb_publishable_zIxt6a8bo0MtBnFIBzWVfA_1ZOtu-3c'
  };

  let supabaseClient = null;
  let realtimeChannel = null;
  let isConnected = false;
  let hasHydratedInitialData = false;
  let hydrationInFlight = null;
  let teachersMetaCache = {};
  let studentFormNumbersCache = {};
  let studentSessionsCache = {};
  let studentTeachersCache = {};
  let admissionCategoriesCache = {};
  let initRetryCount = 0;
  let siteCollectionsAvailable = (() => {
    try { return sessionStorage.getItem('mib_site_collections_404') !== '1'; } catch (e) { return true; }
  })();
  const MAX_SDK_RETRIES = 8;
  const MAX_REALTIME_RETRIES = 6;
  let realtimeRetryCount = 0;
  let realtimeRetryTimer = null;
  let lifecycleListenersAttached = false;
  let supabaseFetchState = { status: 'loading', error: '', updatedAt: 0 };

  function mibEscapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function mibSafeUrl(url, fallback = '') {
    const u = String(url || '').trim();
    if (!u) return fallback;
    const low = u.toLowerCase();
    if (low.startsWith('javascript:') || low.startsWith('vbscript:') || low.startsWith('data:text/') || low.startsWith('data:image/svg+xml')) {
      return fallback;
    }
    if (low.startsWith('data:')) {
      return /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(low) ? u : fallback;
    }
    if (u.startsWith('blob:') || u.startsWith('https://') || u.startsWith('http://') || u.startsWith('assets/') || u.startsWith('/assets/') || u.startsWith('./assets/')) {
      return u;
    }
    return fallback;
  }

  function mibSafeId(val) {
    return String(val == null ? '' : val).replace(/[^A-Za-z0-9_-]/g, '');
  }

  if (typeof window !== 'undefined') {
    window.mibEscapeHtml = mibEscapeHtml;
    window.mibSafeUrl = mibSafeUrl;
    window.mibSafeId = mibSafeId;
  }

  function setFetchState(status, error = '') {
    supabaseFetchState = {
      status,
      error: error ? String(error) : '',
      updatedAt: Date.now()
    };
    if (typeof window !== 'undefined') {
      window.MIB_SUPABASE_FETCH_STATE = { ...supabaseFetchState };
    }
  }
  setFetchState('loading', '');

  function safeCall(fnName, ...args) {
    try {
      const fn = typeof window !== 'undefined' ? window[fnName] : null;
      if (typeof fn === 'function') return fn(...args);
    } catch (e) {
      console.warn(`[SupabaseSync] Render warning (${fnName}):`, e);
    }
    return undefined;
  }

  function safeStorageSet(key, value) {
    try {
      localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    } catch (e) {}
  }

  function safeStorageGetJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function sanitizeImageUrl(url) {
    const u = String(url || '').trim();
    if (!u) return '';
    const low = u.toLowerCase().replace(/\/+$/, '');
    if (
      low === 'https://madrasabasatpur.com' ||
      low === 'http://madrasabasatpur.com' ||
      low === 'https://madrasabasatpur.web.app' ||
      low === 'https://madrasaislamiabasatpur.surge.sh' ||
      low.includes('student_passport_sample')
    ) {
      return '';
    }
    return mibSafeUrl(u, '');
  }

  function deriveDeptCode(deptName, course) {
    const txt = `${deptName || ''} ${course || ''}`;
    if (txt.includes('ناظرہ')) return 'nazira';
    if (txt.includes('عالمیت') || txt.includes('درس') || txt.includes('عربی')) return 'alimiyat';
    if (txt.includes('اسکول') || txt.includes('عصری')) return 'school';
    return 'hifz';
  }

  function formatFormNumberClient(num) {
    const n = parseInt(num, 10);
    if (isNaN(n) || n <= 0) return 'FORM-01';
    return n < 10 ? `FORM-0${n}` : `FORM-${n}`;
  }

  function resolveFormNo(keys = [], fallbackIdCard = '', fallbackRoll = '') {
    try {
      if (!Object.keys(studentFormNumbersCache).length) {
        studentFormNumbersCache = safeStorageGetJson('mib_student_form_numbers', {}) || {};
      }
    } catch (e) {}
    for (const k of keys) {
      if (k && studentFormNumbersCache[String(k)]) return studentFormNumbersCache[String(k)];
      if (k && studentFormNumbersCache[String(k).toUpperCase()]) return studentFormNumbersCache[String(k).toUpperCase()];
    }
    const sources = [fallbackIdCard, fallbackRoll].filter(Boolean);
    for (const src of sources) {
      const m = String(src).trim().toUpperCase().match(/^(?:FORM|BSTP|MIB)-(\d{1,4})$/);
      if (m) {
        const val = parseInt(m[1], 10);
        if (val > 0 && val < 2000) return formatFormNumberClient(val);
      }
    }
    return '';
  }

  function extractFormSortKey(s) {
    const raw = String((s && (s.formNo || s.form_no || resolveFormNo([s.id, s.rollNo, s.regId], s.idCardNo, s.rollNo))) || '').trim().toUpperCase();
    const m = raw.match(/^(?:FORM|BSTP|MIB)-(\d+)$/i) || raw.match(/(\d+)$/);
    const num = m ? parseInt(m[1], 10) : 999999;
    return { num: isNaN(num) ? 999999 : num, raw };
  }

  function compareStudentsByForm(a, b) {
    const ka = extractFormSortKey(a);
    const kb = extractFormSortKey(b);
    if (ka.num !== kb.num) return ka.num - kb.num;
    if (ka.raw !== kb.raw) return ka.raw.localeCompare(kb.raw);
    return compareStudentsByRoll(a, b);
  }
  window.compareStudentsByForm = compareStudentsByForm;
  window.getStudentFormNo = (s) => {
    if (!s) return '';
    return s.formNo || s.form_no || resolveFormNo([s.id, s.rollNo, s.regId], s.idCardNo, s.rollNo) || '';
  };

  async function saveStudentFormNoEntry(keys, formNo, skipCloudPush = false) {
    if (!formNo) return false;
    try {
      if (!Object.keys(studentFormNumbersCache).length) {
        studentFormNumbersCache = safeStorageGetJson('mib_student_form_numbers', {}) || {};
      }
    } catch (e) {}
    const cleanForm = String(formNo).trim().toUpperCase();
    (Array.isArray(keys) ? keys : [keys]).forEach((k) => {
      if (!k) return;
      studentFormNumbersCache[String(k)] = cleanForm;
      studentFormNumbersCache[String(k).toUpperCase()] = cleanForm;
    });
    safeStorageSet('mib_student_form_numbers', studentFormNumbersCache);
    if (!skipCloudPush && supabaseClient) {
      await saveCollectionToSupabase('studentFormNumbers', studentFormNumbersCache, { allowEmpty: true });
    }
    return true;
  }

  async function saveAdmissionCategoryEntry(regId, category, skipCloudPush = false) {
    if (!regId || !category) return false;
    try {
      if (!Object.keys(admissionCategoriesCache).length) {
        admissionCategoriesCache = safeStorageGetJson('mib_admission_categories', {}) || {};
      }
    } catch (e) {}
    const cleanCat = category === 'qadeem' ? 'qadeem' : 'jadeed';
    admissionCategoriesCache[String(regId)] = cleanCat;
    safeStorageSet('mib_admission_categories', admissionCategoriesCache);
    if (!skipCloudPush && supabaseClient) {
      await saveCollectionToSupabase('admissionCategories', admissionCategoriesCache, { allowEmpty: true });
    }
    return true;
  }

  function normalizeSessionList(arr, fallbackYear = '2026-2027') {
    const out = new Set();
    const addOne = (v) => {
      if (!v) return;
      String(v).split(/[,،]+/).forEach((part) => {
        const clean = part.replace('ء', '').trim();
        if (clean) out.add(clean);
      });
    };
    if (Array.isArray(arr)) arr.forEach(addOne);
    else addOne(arr);
    addOne(fallbackYear);
    return Array.from(out).sort().reverse();
  }

  function resolveStudentSessions(keys = [], fallbackYear = '2026-2027') {
    try {
      if (!Object.keys(studentSessionsCache).length) {
        studentSessionsCache = safeStorageGetJson('mib_student_sessions', {}) || {};
      }
    } catch (e) {}
    for (const k of keys) {
      if (!k) continue;
      const hit = studentSessionsCache[String(k)] || studentSessionsCache[String(k).toUpperCase()];
      if (hit && (Array.isArray(hit) ? hit.length > 0 : String(hit).trim())) {
        return normalizeSessionList(hit, fallbackYear);
      }
    }
    return normalizeSessionList([], fallbackYear);
  }

  async function saveStudentSessionsEntry(keys, sessionsList, skipCloudPush = false) {
    const normalized = normalizeSessionList(sessionsList);
    if (!normalized.length) return false;
    try {
      if (!Object.keys(studentSessionsCache).length) {
        studentSessionsCache = safeStorageGetJson('mib_student_sessions', {}) || {};
      }
    } catch (e) {}
    (Array.isArray(keys) ? keys : [keys]).forEach((k) => {
      if (!k) return;
      studentSessionsCache[String(k)] = normalized;
      studentSessionsCache[String(k).toUpperCase()] = normalized;
    });
    safeStorageSet('mib_student_sessions', studentSessionsCache);
    if (!skipCloudPush && supabaseClient) {
      await saveCollectionToSupabase('studentSessions', studentSessionsCache, { allowEmpty: true });
    }
    return true;
  }

  async function saveStudentSessionsBatch(updatesMap, skipCloudPush = false) {
    if (!updatesMap || typeof updatesMap !== 'object') return false;
    try {
      if (!Object.keys(studentSessionsCache).length) {
        studentSessionsCache = safeStorageGetJson('mib_student_sessions', {}) || {};
      }
    } catch (e) {}
    Object.entries(updatesMap).forEach(([k, val]) => {
      if (!k) return;
      const normalized = normalizeSessionList(val);
      studentSessionsCache[String(k)] = normalized;
      studentSessionsCache[String(k).toUpperCase()] = normalized;
    });
    safeStorageSet('mib_student_sessions', studentSessionsCache);
    if (!skipCloudPush && supabaseClient) {
      await saveCollectionToSupabase('studentSessions', studentSessionsCache, { allowEmpty: true });
    }
    return true;
  }

  function isLegacyHardcodedUstadh(val) {
    const clean = String(val || '').trim();
    return !clean || clean === 'قاری محمد نسیم صاحب' || clean === 'قاری محمد نسیم احمد صاحب';
  }

  function resolveStudentTeacher(keys = []) {
    try {
      if (!Object.keys(studentTeachersCache).length) {
        studentTeachersCache = safeStorageGetJson('mib_student_teachers', {}) || {};
      }
    } catch (e) {}
    for (const k of keys) {
      if (!k) continue;
      const hit = studentTeachersCache[String(k)] !== undefined
        ? studentTeachersCache[String(k)]
        : studentTeachersCache[String(k).toUpperCase()];
      if (hit !== undefined) {
        const clean = String(hit || '').trim();
        return isLegacyHardcodedUstadh(clean) ? '' : clean;
      }
    }
    return '';
  }

  async function saveStudentTeacherEntry(keys, teacherName, skipCloudPush = false) {
    const clean = isLegacyHardcodedUstadh(teacherName) ? '' : String(teacherName || '').trim();
    try {
      if (!Object.keys(studentTeachersCache).length) {
        studentTeachersCache = safeStorageGetJson('mib_student_teachers', {}) || {};
      }
    } catch (e) {}
    (Array.isArray(keys) ? keys : [keys]).forEach((k) => {
      if (!k) return;
      studentTeachersCache[String(k)] = clean;
      studentTeachersCache[String(k).toUpperCase()] = clean;
    });
    safeStorageSet('mib_student_teachers', studentTeachersCache);
    if (!skipCloudPush && supabaseClient) {
      await saveCollectionToSupabase('studentTeachers', studentTeachersCache, { allowEmpty: true });
    }
    return true;
  }

  function resolveAdmissionCategory(regId, row) {
    try {
      if (!Object.keys(admissionCategoriesCache).length) {
        admissionCategoriesCache = safeStorageGetJson('mib_admission_categories', {}) || {};
      }
    } catch (e) {}
    if (regId && admissionCategoriesCache[String(regId)]) return admissionCategoriesCache[String(regId)];
    if (row && String(row.category_badge || '').includes('قدیم')) return 'qadeem';
    return 'jadeed';
  }

  function extractRollSortKey(s) {
    const raw = String((s && (s.rollNo || s.roll_no || s.idCardNo || s.id_card_no || s.id)) || '').trim().toUpperCase();
    const m = raw.match(/^(?:MIB|LOC|MK|BSTP|MIB-STU|MIB-LOC)-(\d+)$/i) || raw.match(/(\d+)$/);
    const num = m ? parseInt(m[1], 10) : 999999;
    return { num: isNaN(num) ? 999999 : num, raw };
  }

  function compareStudentsByRoll(a, b) {
    const ka = extractRollSortKey(a);
    const kb = extractRollSortKey(b);
    if (ka.num !== kb.num) return ka.num - kb.num;
    if (ka.raw !== kb.raw) return ka.raw.localeCompare(kb.raw);
    return String(a?.name || a?.studentName || '').localeCompare(String(b?.name || b?.studentName || ''), 'ur');
  }
  window.compareStudentsByRoll = compareStudentsByRoll;

  function getAllRollVariants(rollNo) {
    if (!rollNo) return [];
    const raw = String(rollNo).trim();
    const upper = raw.toUpperCase();
    const set = new Set([raw, upper]);
    const m = upper.match(/^(.*?)(\d+)$/);
    if (m) {
      const prefix = m[1];
      const num = parseInt(m[2], 10);
      if (num > 0) {
        set.add(`${prefix}${num}`);
        set.add(`${prefix}${String(num).padStart(2, '0')}`);
      }
    }
    return Array.from(set).filter(Boolean);
  }

  function getDeletedRollsSet() {
    const localDel = safeStorageGetJson('mib_deleted_student_rolls', []);
    const set = new Set();
    (Array.isArray(localDel) ? localDel : []).forEach((r) => {
      getAllRollVariants(r).forEach((v) => set.add(String(v).toUpperCase()));
    });
    return set;
  }

  function isStudentRollDeleted(student, deletedSet) {
    if (!deletedSet || deletedSet.size === 0) return false;
    const raw = String(student?.rollNo || student?.roll_no || student?.id || '').toUpperCase();
    if (!raw) return false;
    return getAllRollVariants(raw).some((v) => deletedSet.has(String(v).toUpperCase()));
  }

  /* ================= CONFIGURATION & INITIALIZATION ================= */

  function getSupabaseConfig() {
    const stored = safeStorageGetJson('mib_supabase_config', null);
    if (stored && stored.url && stored.anonKey) return stored;
    return DEFAULT_SUPABASE_CONFIG;
  }

  function saveSupabaseConfig(url, anonKey) {
    if (!url || !anonKey) return false;
    const cleanUrl = url.trim().replace(/\/$/, '');
    const cleanKey = anonKey.trim();
    safeStorageSet('mib_supabase_config', { url: cleanUrl, anonKey: cleanKey });
    if (realtimeChannel && supabaseClient) {
      try { supabaseClient.removeChannel(realtimeChannel); } catch (e) {}
      realtimeChannel = null;
    }
    return initSupabase({ url: cleanUrl, anonKey: cleanKey });
  }

  function initSupabase(config = null) {
    const cfg = config || getSupabaseConfig();
    if (!cfg || !cfg.url || !cfg.anonKey || cfg.url.includes('your-project-ref')) {
      setFetchState('error', 'Supabase configuration required');
      updateSyncStatusUI(false, 'Supabase سیٹ اپ درکار ہے (Supabase Config Required)');
      triggerStudentUIRefresh();
      return false;
    }

    const factory = (typeof window !== 'undefined' && window.supabase?.createClient) ||
                    (typeof supabase !== 'undefined' && supabase?.createClient);
    if (!factory) {
      initRetryCount += 1;
      if (initRetryCount <= MAX_SDK_RETRIES) {
        console.warn(`[SupabaseSync] Supabase JS library loading, retrying (${initRetryCount}/${MAX_SDK_RETRIES})...`);
        setFetchState('loading', '');
        setTimeout(() => initSupabase(cfg), 600);
      } else {
        isConnected = false;
        console.error('[SupabaseSync] Supabase JS library failed to load.');
        setFetchState('error', 'کلاؤڈ سرور (Supabase SDK) لوڈ نہیں ہو سکا');
        updateSyncStatusUI(false, 'Supabase لائبریری لوڈ نہیں ہو سکی');
        triggerStudentUIRefresh();
      }
      return false;
    }

    initRetryCount = 0;
    try {
      supabaseClient = factory(cfg.url, cfg.anonKey);
      isConnected = true;
      updateSyncStatusUI(true, 'Supabase کلاؤڈ منسلک ہے (Supabase Online)');
      console.log('[SupabaseSync] Connected to Supabase Cloud Database:', cfg.url);

      attachLifecycleHandlers();
      attachRealtimeSubscriptions();
      fetchAndHydrateSupabase();
      return true;
    } catch (err) {
      isConnected = false;
      console.error('[SupabaseSync] Initialization error:', err);
      setFetchState('error', err?.message || 'Supabase initialization error');
      updateSyncStatusUI(false, 'Supabase کنکشن میں خرابی: ' + err.message);
      triggerStudentUIRefresh();
      return false;
    }
  }

  function updateSyncStatusUI(online, message) {
    const badge = document.getElementById('supabaseSyncBadge') || document.getElementById('cloudSyncBadge');
    if (badge) {
      badge.className = online
        ? 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-900 border border-emerald-300 font-urdu shadow-xs'
        : 'inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 font-urdu shadow-xs';
      badge.innerHTML = online
        ? `<span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span><span>${message || 'Supabase آن لائن'}</span>`
        : `<span class="w-2 h-2 rounded-full bg-amber-500"></span><span>${message || 'Supabase آف لائن'}</span>`;
    }

    document.querySelectorAll('.cloud-sync-status-badge').forEach((el) => {
      el.innerHTML = online
        ? `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-sm"><span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span> کلاؤڈ منسلک (Supabase Live)</span>`
        : `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-300 shadow-sm"><span class="w-2 h-2 rounded-full bg-amber-500"></span> لوکل اسٹوریج (Local)</span>`;
      el.title = message || '';
    });

    const statusText = document.getElementById('cloudSyncStatusText');
    if (statusText) {
      statusText.textContent = message || (online ? 'Supabase کلاؤڈ منسلک ہے' : 'غیر منسلک');
      statusText.className = online ? 'text-emerald-700 font-bold' : 'text-amber-700 font-medium';
    }
  }

  /* ================= COLLECTION SYNC HELPERS (JSON via SYSTEM_COLLECTION_*) ================= */

  function applyCollectionData(name, data) {
    if (data === null || data === undefined) return;

    switch (name) {
      case 'deletedRolls': {
        const list = Array.isArray(data) ? data : (typeof data === 'object' ? Object.keys(data) : []);
        const variants = new Set();
        list.forEach((r) => {
          getAllRollVariants(r).forEach((v) => variants.add(String(v).toUpperCase()));
        });
        safeStorageSet('mib_deleted_student_rolls', Array.from(variants));
        if (Array.isArray(window.studentsDB) && window.studentsDB.length > 0) {
          const prev = window.studentsDB.length;
          window.studentsDB = window.studentsDB.filter((s) => !isStudentRollDeleted(s, variants));
          if (window.studentsDB.length !== prev) {
            safeStorageSet('mib_enrolled_students', window.studentsDB);
            triggerStudentUIRefresh();
          }
        }
        break;
      }

      case 'notices': {
        if (!Array.isArray(data)) break;
        window.noticesDB = data;
        window.newsDB = data;
        safeStorageSet('mib_notices_db', data);
        safeStorageSet('mib_news', data);
        safeCall('renderNoticeBoard');
        safeCall('renderNoticeBoardModal');
        safeCall('renderNews');
        safeCall('updateFloatingNoticeBadge');
        safeCall('renderAdminNewsList');
        safeCall('updateAdminStats');
        break;
      }

      case 'exams': {
        if (!Array.isArray(data)) break;
        window.examsDB = data;
        safeStorageSet('mib_exams_db', data);
        safeCall('renderAdminExamsList');
        break;
      }

      case 'gallery': {
        if (!Array.isArray(data)) break;
        window.galleryDB = data;
        safeStorageSet('mib_gallery', data);
        safeCall('renderGallery', window.activeGalleryCategory || 'all');
        safeCall('renderAdminGalleryList');
        break;
      }

      case 'videos': {
        if (!Array.isArray(data)) break;
        const normalizedVideos = typeof window.normalizeVideosCollection === 'function'
          ? window.normalizeVideosCollection(data)
          : (typeof window.normalizeVideoRecord === 'function'
            ? data.map((v, idx) => window.normalizeVideoRecord(v, idx))
            : data);
        window.videosDB = normalizedVideos;
        safeStorageSet('mib_videos', normalizedVideos);
        safeCall('renderVideos');
        safeCall('renderAdminVideosList');
        break;
      }

      case 'prayerTimes': {
        if (typeof data !== 'object') break;
        window.prayerScheduleDB = data;
        safeStorageSet('mib_prayer_schedule', data);
        safeCall('renderPrayerTimetableCards');
        safeCall('updatePrayerTimes');
        break;
      }

      case 'madrasaStats': {
        if (typeof data !== 'object') break;
        window.madrasaStats = data;
        safeStorageSet('mib_madrasa_stats', data);
        safeCall('updateHeroStats');
        safeCall('updateAdminStats');
        break;
      }

      case 'library': {
        if (!Array.isArray(data)) break;
        window.libraryDB = data;
        safeStorageSet('mib_library', data);
        safeCall('renderLibraryBooks', 'all');
        safeCall('renderAdminBooksList');
        break;
      }

      case 'siteContent': {
        if (typeof data !== 'object') break;
        window.siteContentDB = data;
        safeStorageSet('mib_site_content', data);
        safeCall('updateSiteContentDOM');
        break;
      }

      case 'kafalatStudents': {
        if (!Array.isArray(data)) break;
        window.kafalatStudentsDB = data;
        safeStorageSet('mib_kafalat_students', data);
        safeCall('renderKafalatStudents');
        safeCall('renderAdminKafalatStudentsList');
        safeCall('updateKafalatAdminStats');
        break;
      }

      case 'kafalatSponsors': {
        if (!Array.isArray(data)) break;
        window.sponsorsRollDB = data;
        safeStorageSet('mib_kafalat_sponsors', data);
        safeCall('renderSponsorsRoll');
        safeCall('renderKafalatStudents');
        safeCall('renderAdminIdCardsList');
        safeCall('updateKafalatAdminStats');
        break;
      }

      case 'cardApprovalRequests': {
        if (!Array.isArray(data)) break;
        const prevPendingCount = Array.isArray(window.cardApprovalRequestsDB)
          ? window.cardApprovalRequestsDB.filter((r) => r && r.status === 'pending').length
          : 0;
        window.cardApprovalRequestsDB = data;
        safeStorageSet('mib_card_approval_requests', data);
        safeCall('onCardApprovalRequestsUpdated', prevPendingCount);
        break;
      }

      case 'huffazAlumni': {
        if (!Array.isArray(data)) break;
        window.huffazAlumniDB = data;
        safeStorageSet('mib_huffaz_alumni', data);
        safeCall('renderHuffazSection');
        safeCall('renderAdminHuffazList');
        safeCall('updateHuffazAdminStats');
        break;
      }

      case 'donations': {
        if (!Array.isArray(data)) break;
        window.donationsDB = data;
        safeStorageSet('mib_donations_db', data);
        safeCall('renderAdminAccounts');
        safeCall('renderHisabSection');
        safeCall('renderWpDashboard');
        safeCall('updateAdminStats');
        break;
      }

      case 'teachersMeta': {
        if (typeof data === 'object' && !Array.isArray(data)) {
          teachersMetaCache = { ...teachersMetaCache, ...data };
          const localMeta = safeStorageGetJson('mib_teachers_details', {});
          safeStorageSet('mib_teachers_details', { ...localMeta, ...teachersMetaCache });
        }
        break;
      }

      case 'studentFormNumbers': {
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          studentFormNumbersCache = { ...studentFormNumbersCache, ...data };
          safeStorageSet('mib_student_form_numbers', studentFormNumbersCache);
          if (Array.isArray(window.studentsDB)) {
            let changed = false;
            window.studentsDB.forEach((s) => {
              const fn = resolveFormNo([s.id, s.rollNo, s.regId], s.idCardNo, s.rollNo);
              if (fn && fn !== s.formNo) {
                s.formNo = fn;
                changed = true;
              }
            });
            if (changed) triggerStudentUIRefresh();
          }
        }
        break;
      }

      case 'studentSessions': {
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          studentSessionsCache = { ...studentSessionsCache, ...data };
          safeStorageSet('mib_student_sessions', studentSessionsCache);
          if (Array.isArray(window.studentsDB)) {
            let changed = false;
            window.studentsDB.forEach((s) => {
              const primaryYr = s.academicYear || (s.validity ? String(s.validity).replace('ء', '').trim() : '2026-2027');
              const nextSess = resolveStudentSessions([s.id, s.rollNo, s.idCardNo], primaryYr);
              if (JSON.stringify(nextSess) !== JSON.stringify(s.sessions || [])) {
                s.sessions = nextSess;
                changed = true;
              }
            });
            if (changed) triggerStudentUIRefresh();
          }
        }
        break;
      }

      case 'studentTeachers': {
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          studentTeachersCache = { ...studentTeachersCache, ...data };
          safeStorageSet('mib_student_teachers', studentTeachersCache);
          if (Array.isArray(window.studentsDB)) {
            let changed = false;
            window.studentsDB.forEach((s) => {
              const resolved = resolveStudentTeacher([s.id, s.rollNo, s.idCardNo, s.regId]);
              if (resolved && resolved !== s.ustadhName) {
                s.ustadhName = resolved;
                changed = true;
              } else if (!resolved && isLegacyHardcodedUstadh(s.ustadhName)) {
                s.ustadhName = '';
                changed = true;
              }
            });
            if (changed) triggerStudentUIRefresh();
          }
          if (Array.isArray(window.admissionsDB)) {
            window.admissionsDB.forEach((a) => {
              const resolvedAdm = resolveStudentTeacher([a.regId, a.rollNo, a.idCardNo]);
              if (resolvedAdm) a.ustadhName = resolvedAdm;
            });
            safeCall('renderAdminAdmissions');
          }
        }
        break;
      }

      case 'admissionCategories': {
        if (data && typeof data === 'object' && !Array.isArray(data)) {
          admissionCategoriesCache = { ...admissionCategoriesCache, ...data };
          safeStorageSet('mib_admission_categories', admissionCategoriesCache);
          if (Array.isArray(window.admissionsDB)) {
            window.admissionsDB.forEach((a) => {
              if (a && a.regId && admissionCategoriesCache[a.regId]) {
                a.admissionCategory = admissionCategoriesCache[a.regId];
              }
            });
            safeCall('renderAdminAdmissions');
          }
        }
        break;
      }

      case 'articles': {
        if (!Array.isArray(data)) break;
        window.articlesDB = data;
        safeStorageSet('mib_articles', data);
        safeCall('renderArticles', 'all');
        safeCall('renderAdminArticlesList');
        break;
      }

      case 'hijriSettings': {
        if (data && typeof data === 'object') {
          window.hijriSettingsDB = data;
          safeStorageSet('mib_hijri_settings_cloud', data);
          if (data.mode === 'manual' && data.manualAnchor) {
            safeStorageSet('mib_hijri_manual_override', {
              active: true,
              day: data.manualAnchor.day,
              month: data.manualAnchor.month,
              year: data.manualAnchor.year,
              anchorGregYMD: data.manualAnchor.anchorGregYMD,
              updatedAt: data.updatedAt || new Date().toISOString()
            });
            try { localStorage.removeItem('mib_hijri_offset_days'); } catch (e) {}
          } else {
            try { localStorage.removeItem('mib_hijri_manual_override'); } catch (e) {}
            try { localStorage.setItem('mib_hijri_offset_days', String(Number(data.offsetDays || 0))); } catch (e) {}
          }
          safeCall('updateLiveDates');
          safeCall('syncHijriModalUI');
        }
        break;
      }

      case 'visitorAnalytics': {
        if (data && typeof data === 'object') {
          const curTs = String((window.visitorAnalyticsDB && window.visitorAnalyticsDB.updatedAt) || '');
          const nextTs = String(data.updatedAt || '');
          if (!curTs || nextTs >= curTs) {
            window.visitorAnalyticsDB = data;
            safeStorageSet('mib_visitor_analytics', data);
            safeCall('renderVisitorAnalyticsUI', data);
          }
        }
        break;
      }
    }
  }

  async function fetchCollectionRecord(name) {
    if (!supabaseClient || !name) return null;
    try {
      if (siteCollectionsAvailable) {
        const { data, error } = await supabaseClient
          .from('site_collections')
          .select('data')
          .eq('key', String(name))
          .maybeSingle();
        if (!error && data && data.data) {
          return data.data;
        }
        if (error && error.code === 'PGRST205') {
          siteCollectionsAvailable = false;
          try { sessionStorage.setItem('mib_site_collections_404', '1'); } catch (e) {}
        }
      }
    } catch (e) {}
    return null;
  }

  async function saveCollectionToSupabase(name, data, options = {}) {
    if (!supabaseClient) return false;
    if (!data && !options.allowEmpty) return false;
    if (Array.isArray(data) && data.length === 0 && !options.allowEmpty) {
      console.warn(`[SupabaseSync] Shield active: skipped empty array write for "${name}".`);
      return false;
    }

    try {
      // 1. Prefer dedicated site_collections table if created via security migration
      if (siteCollectionsAvailable) {
        const { error: colErr } = await supabaseClient
          .from('site_collections')
          .upsert({ key: String(name), data, updated_at: new Date().toISOString() }, { onConflict: 'key' });
        if (!colErr) {
          console.log(`[SupabaseSync] Collection "${name}" saved to site_collections.`);
          return true;
        }
        if (colErr.code === 'PGRST205') {
          siteCollectionsAvailable = false;
          try { sessionStorage.setItem('mib_site_collections_404', '1'); } catch (e) {}
        } else {
          console.warn(`[SupabaseSync] site_collections upsert warning for "${name}":`, colErr.message);
        }
      }

      // 2. Fallback to admissions SYSTEM_COLLECTION_ row if site_collections does not exist yet
      const payload = {
        reg_id: 'SYSTEM_COLLECTION_' + name,
        student_name: 'SYSTEM_COLLECTION',
        father_name: String(name),
        address: JSON.stringify(data),
        status: 'SystemCollection'
      };
      const { error } = await supabaseClient.from('admissions').upsert(payload, { onConflict: 'reg_id' });
      if (error) throw error;
      console.log(`[SupabaseSync] Collection "${name}" saved to Supabase.`);
      return true;
    } catch (err) {
      console.warn(`[SupabaseSync] Failed saving collection "${name}":`, err);
      return false;
    }
  }

  let studentRefreshTimer = null;

  function runStudentUIRefreshNow() {
    studentRefreshTimer = null;
    if (typeof window.notifyStudentStateChanged === 'function') {
      safeCall('notifyStudentStateChanged');
    } else {
      safeCall('renderResidentStudentsList');
      safeCall('renderLocalStudentsList');
      safeCall('renderAdminStudents');
      safeCall('renderAdminIdCardsList');
      safeCall('updateAdminStats');
      safeCall('updateHeroStats');
      safeCall('buildComprehensivePresets');
      safeCall('renderKafalatStudents');
      safeCall('renderAdminKafalatStudentsList');
      safeCall('updateKafalatAdminStats');
      safeCall('renderFrontYearlySummary');
      safeCall('populateQadeemStudentSelect');
    }
    safeCall('onCloudDataHydrated', 'students');
  }

  function triggerStudentUIRefresh(immediate = false) {
    if (immediate) {
      if (studentRefreshTimer) {
        clearTimeout(studentRefreshTimer);
        studentRefreshTimer = null;
      }
      runStudentUIRefreshNow();
      return;
    }
    if (studentRefreshTimer) clearTimeout(studentRefreshTimer);
    studentRefreshTimer = setTimeout(runStudentUIRefreshNow, 140);
  }

  function syncHuffazFromStudents(studentsRows) {
    if (!Array.isArray(studentsRows) || typeof window.huffazAlumniDB === 'undefined') return;
    const huffazRows = studentsRows.filter(
      (s) => s.status === 'graduated_hafiz' || (s.category_badge && s.category_badge.includes('فارغ حافظ'))
    );
    if (huffazRows.length === 0) return;

    huffazRows.forEach((row) => {
      const id = row.id || row.roll_no;
      const idx = window.huffazAlumniDB.findIndex((h) => h.id === id || h.rollNo === id);
      const sp = row.sponsorship_status || '';
      const mappedTeacher = resolveStudentTeacher([id, row.roll_no, row.id_card_no]);
      const ustadh =
        mappedTeacher ||
        (sp && !sp.includes('کفالت') && !sp.includes('مستحق') && !sp.includes('خود کفیل') && !isLegacyHardcodedUstadh(sp)
          ? sp
          : '');
      const hObj = {
        id,
        rollNo: row.roll_no || id,
        name: row.name || row.student_name,
        nameEn: row.name_en || row.student_name_en || '',
        fatherName: row.father_name || '',
        origin: row.origin || row.address || 'بستپور، ضلع بارا (نیپال)',
        completionYear: String(row.academic_year || row.class_name || '2025').replace(/[^0-9-]/g, '') || '2025',
        hijriYear: row.validity || '',
        ustadhName: ustadh,
        duration: '3 سال',
        sanadNo: row.id_card_no || 'BSTP-HFZ-' + String(id).split('-').pop(),
        currentStatus: 'خدمتِ قرآن و امامت',
        phone: row.phone || '',
        image: sanitizeImageUrl(row.image || row.photo_url) || 'assets/hifz_class.jpg'
      };
      if (idx !== -1) window.huffazAlumniDB[idx] = hObj;
      else window.huffazAlumniDB.push(hObj);
    });
    window.huffazAlumniDB.sort(compareStudentsByRoll);
    safeStorageSet('mib_huffaz_alumni', window.huffazAlumniDB);
    safeCall('renderHuffazSection');
    safeCall('renderAdminHuffazList');
    safeCall('updateHuffazAdminStats');
  }

  /* ================= PARALLEL CLOUD HYDRATION ================= */

  async function fetchAndHydrateSupabase() {
    if (!supabaseClient) {
      setFetchState('error', 'Supabase کلائنٹ متصل نہیں ہے');
      triggerStudentUIRefresh();
      return false;
    }
    if (hydrationInFlight) return hydrationInFlight;

    setFetchState('loading', '');
    safeCall('renderFrontYearlySummary');

    hydrationInFlight = (async () => {
      try {
        const collectionsPromise = siteCollectionsAvailable
          ? supabaseClient.from('site_collections').select('key,data').then((r) => r, (e) => ({ error: e }))
          : Promise.resolve({ error: { code: 'PGRST205' } });
        const [studentsRes, teachersRes, admissionsRes, galleryRes, collectionsRes] = await Promise.all([
          supabaseClient.from('students').select('*').order('created_at', { ascending: false }),
          supabaseClient.from('teachers').select('*').order('id', { ascending: true }),
          supabaseClient.from('admissions').select('*').order('created_at', { ascending: false }),
          supabaseClient.from('gallery').select('*').order('created_at', { ascending: false }).then((r) => r, (e) => ({ error: e })),
          collectionsPromise
        ]);
        if (collectionsRes && collectionsRes.error && collectionsRes.error.code === 'PGRST205') {
          siteCollectionsAvailable = false;
          try { sessionStorage.setItem('mib_site_collections_404', '1'); } catch (e) {}
        }

        // 0. Apply dedicated site_collections first if available
        if (collectionsRes && !collectionsRes.error && Array.isArray(collectionsRes.data)) {
          collectionsRes.data
            .sort((a, b) => {
              const pa = a.key === 'deletedRolls' || a.key === 'teachersMeta' || a.key === 'studentFormNumbers' || a.key === 'studentSessions' || a.key === 'studentTeachers' || a.key === 'admissionCategories' ? 0 : 1;
              const pb = b.key === 'deletedRolls' || b.key === 'teachersMeta' || b.key === 'studentFormNumbers' || b.key === 'studentSessions' || b.key === 'studentTeachers' || b.key === 'admissionCategories' ? 0 : 1;
              return pa - pb;
            })
            .forEach((row) => {
              if (row && row.key && row.data !== undefined) {
                applyCollectionData(row.key, row.data);
              }
            });
        }

        // 1. Process Admissions + Admin PIN hash + Legacy System Collections (so deletedRolls & teachersMeta are ready!)
        if (!admissionsRes.error && Array.isArray(admissionsRes.data)) {
          const allAdm = admissionsRes.data;

          // Admin PIN cache cleanup & sync (never store plain text PIN in localStorage)
          const rawLocalPin = localStorage.getItem('mib_admin_pin');
          if (rawLocalPin === '1234' || (rawLocalPin && !rawLocalPin.startsWith('sha256$'))) {
            try { localStorage.removeItem('mib_admin_pin'); } catch (e) {}
          }
          const configRow = allAdm.find((a) => a.reg_id === 'SYSTEM_ADMIN_CONFIG');
          if (configRow && configRow.aadhaar) {
            const cloudVal = String(configRow.aadhaar).trim();
            if (cloudVal && cloudVal !== '1234') {
              const hashed = await hashAdminPin(cloudVal);
              safeStorageSet('mib_admin_pin', hashed);
            }
          }

          // System collections (only apply if not already loaded from site_collections)
          const loadedKeys = new Set(
            collectionsRes && !collectionsRes.error && Array.isArray(collectionsRes.data)
              ? collectionsRes.data.map((c) => c.key)
              : []
          );
          const collectionRows = allAdm.filter((a) => String(a.reg_id || '').startsWith('SYSTEM_COLLECTION_'));
          collectionRows
            .sort((a, b) => {
              const pa = a.reg_id === 'SYSTEM_COLLECTION_deletedRolls' || a.reg_id === 'SYSTEM_COLLECTION_teachersMeta' || a.reg_id === 'SYSTEM_COLLECTION_studentFormNumbers' || a.reg_id === 'SYSTEM_COLLECTION_studentSessions' || a.reg_id === 'SYSTEM_COLLECTION_studentTeachers' || a.reg_id === 'SYSTEM_COLLECTION_admissionCategories' ? 0 : 1;
              const pb = b.reg_id === 'SYSTEM_COLLECTION_deletedRolls' || b.reg_id === 'SYSTEM_COLLECTION_teachersMeta' || b.reg_id === 'SYSTEM_COLLECTION_studentFormNumbers' || b.reg_id === 'SYSTEM_COLLECTION_studentSessions' || b.reg_id === 'SYSTEM_COLLECTION_studentTeachers' || b.reg_id === 'SYSTEM_COLLECTION_admissionCategories' ? 0 : 1;
              return pa - pb;
            })
            .forEach((row) => {
              const name = String(row.reg_id).replace('SYSTEM_COLLECTION_', '');
              if (loadedKeys.has(name)) return;
              if (row.address) {
                try {
                  const parsed = JSON.parse(row.address);
                  applyCollectionData(name, parsed);
                } catch (e) {
                  console.warn(`[SupabaseSync] JSON parse warning for "${name}":`, e);
                }
              }
            });

          // Real admissions only
          const realAdmissions = allAdm.filter(
            (a) =>
              a.reg_id &&
              !String(a.reg_id).startsWith('SYSTEM_') &&
              a.status !== 'SystemConfig' &&
              a.status !== 'SystemCollection'
          );
          console.log(`[SupabaseSync] Hydrated ${realAdmissions.length} admissions from Supabase.`);
          const mappedAdmissions = realAdmissions.map(mapDbAdmissionToApp);
          window.admissionsDB = mappedAdmissions;
          safeStorageSet('mib_admissions', mappedAdmissions);
          safeCall('renderAdmissionsTable');
          safeCall('renderAdminAdmissions');
          safeCall('updateAdminStats');
          safeCall('buildComprehensivePresets');
        }

        // 2. Process Students (filtered by cloud deletedRolls)
        const fetchErrors = [];
        if (teachersRes?.error) fetchErrors.push('teachers: ' + teachersRes.error.message);
        if (admissionsRes?.error) fetchErrors.push('admissions: ' + admissionsRes.error.message);
        if (galleryRes?.error && galleryRes.error.code !== 'PGRST205') fetchErrors.push('gallery: ' + galleryRes.error.message);

        if (!studentsRes.error && Array.isArray(studentsRes.data)) {
          const deletedSet = getDeletedRollsSet();
          const filteredRows = studentsRes.data.filter((row) => !isStudentRollDeleted(row, deletedSet));
          const mappedStudents = filteredRows.map(mapDbStudentToApp).sort(compareStudentsByForm);
          console.log(
            `[SupabaseSync] Hydrated ${mappedStudents.length} students from Supabase (${studentsRes.data.length - filteredRows.length} deleted/filtered).`
          );
          window.studentsDB = mappedStudents;
          safeStorageSet('mib_enrolled_students', mappedStudents);
          if (fetchErrors.length > 0) {
            setFetchState('partial', fetchErrors.join('; '));
            updateSyncStatusUI(true, 'Supabase جزوی منسلک (Partial Sync)');
          } else {
            setFetchState('success', '');
            updateSyncStatusUI(true, 'Supabase کلاؤڈ منسلک ہے (Supabase Online)');
          }
          triggerStudentUIRefresh(true);
          syncHuffazFromStudents(filteredRows);
        } else {
          const errMsg = studentsRes?.error?.message || 'طلبہ کا ریکارڈ لوڈ کرنے میں خرابی آئی';
          console.warn('[SupabaseSync] Error fetching students from Supabase:', studentsRes?.error);
          setFetchState('error', errMsg);
          updateSyncStatusUI(false, 'ڈیٹا لوڈ کرنے میں خرابی: ' + errMsg);
          triggerStudentUIRefresh();
        }

        // 3. Process Teachers (strictly filter out any student records)
        if (!teachersRes.error && Array.isArray(teachersRes.data)) {
          const mappedTeachers = sanitizeTeachersCollection(teachersRes.data.map(mapDbTeacherToApp));
          console.log(`[SupabaseSync] Hydrated ${mappedTeachers.length} teachers from Supabase.`);
          window.teachersDB = mappedTeachers;
          safeStorageSet('mib_teachers', mappedTeachers);
          safeStorageSet('mib_teachers_db', mappedTeachers);
          safeCall('renderTeachers');
          safeCall('renderTeachersSection');
          safeCall('renderAdminFacultyList');
          safeCall('renderAdminFaculty');
          safeCall('renderAdminIdCardsList');
          safeCall('updateAdminStats');
          safeCall('updateHeroStats');
          safeCall('buildComprehensivePresets');
          safeCall('onCloudDataHydrated', 'teachers');
        }

        // 3b. Merge dedicated public.gallery table rows if present
        if (galleryRes && !galleryRes.error && Array.isArray(galleryRes.data) && galleryRes.data.length > 0) {
          const existing = Array.isArray(window.galleryDB) ? [...window.galleryDB] : [];
          const seenIds = new Set(existing.map((g) => String(g.id)));
          const mappedFromTable = galleryRes.data
            .filter((row) => row && row.id && row.image && !seenIds.has(String(row.id)))
            .map((row) => ({
              id: row.id,
              category: row.category || 'campus',
              titleUrdu: row.title_urdu || row.title || 'تصویر',
              titleEn: row.title_en || row.title_urdu || '',
              caption: row.caption || row.title_urdu || '',
              image: sanitizeImageUrl(row.image) || row.image,
              storagePath: row.storage_path || '',
              createdAt: row.created_at || ''
            }));
          if (mappedFromTable.length > 0) {
            window.galleryDB = [...mappedFromTable, ...existing];
            safeStorageSet('mib_gallery', window.galleryDB);
            safeCall('renderGallery', window.activeGalleryCategory || 'all');
            safeCall('renderAdminGalleryList');
          }
        }

        hasHydratedInitialData = true;
        return supabaseFetchState.status === 'success';
      } catch (err) {
        const errMsg = err?.message || 'کلاؤڈ نیٹ ورک کنکشن ناکام ہو گیا';
        console.warn('[SupabaseSync] Error hydrating initial data:', err);
        setFetchState('error', errMsg);
        updateSyncStatusUI(false, 'کلاؤڈ سے رابطہ نہیں ہو سکا: ' + errMsg);
        triggerStudentUIRefresh();
        return false;
      } finally {
        hydrationInFlight = null;
      }
    })();

    return hydrationInFlight;
  }

  /* ================= REALTIME WEBSOCKET SUBSCRIPTIONS ================= */

  function scheduleRealtimeReconnect() {
    if (realtimeRetryTimer || realtimeRetryCount >= MAX_REALTIME_RETRIES) return;
    const delayMs = Math.min(30000, 1500 * Math.pow(2, realtimeRetryCount));
    realtimeRetryCount += 1;
    realtimeRetryTimer = setTimeout(() => {
      realtimeRetryTimer = null;
      if (!supabaseClient) return;
      if (realtimeChannel) {
        try { supabaseClient.removeChannel(realtimeChannel); } catch (e) {}
        realtimeChannel = null;
      }
      attachRealtimeSubscriptions();
    }, delayMs);
  }

  function attachLifecycleHandlers() {
    if (lifecycleListenersAttached || typeof window === 'undefined') return;
    lifecycleListenersAttached = true;

    window.addEventListener('online', () => {
      realtimeRetryCount = 0;
      if (supabaseClient) {
        if (!realtimeChannel) attachRealtimeSubscriptions();
        fetchAndHydrateSupabase();
      }
    });

    window.addEventListener('offline', () => {
      isConnected = false;
      updateSyncStatusUI(false, 'انٹرنیٹ منقطع ہے (Offline Mode)');
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && supabaseClient) {
          if (!realtimeChannel) {
            realtimeRetryCount = 0;
            attachRealtimeSubscriptions();
          }
          if (Date.now() - (supabaseFetchState.updatedAt || 0) > 120000) {
            fetchAndHydrateSupabase();
          }
        }
      });
    }
  }

  function attachRealtimeSubscriptions() {
    if (!supabaseClient || realtimeChannel) return;

    try {
      realtimeChannel = supabaseClient
        .channel('public-schema-changes')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'students' }, handleRealtimeStudentChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'teachers' }, handleRealtimeTeacherChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'admissions' }, handleRealtimeAdmissionChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'gallery' }, handleRealtimeGalleryChange)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'site_collections' }, (payload) => {
          if (payload && payload.eventType !== 'DELETE' && payload.new && payload.new.key) {
            applyCollectionData(payload.new.key, payload.new.data);
          }
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            realtimeRetryCount = 0;
            isConnected = true;
            updateSyncStatusUI(true, 'Supabase کلاؤڈ منسلک ہے (Supabase Live)');
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            console.warn(`[SupabaseSync] Realtime channel status: ${status}; scheduling reconnect...`);
            isConnected = Boolean(navigator.onLine);
            updateSyncStatusUI(false, 'کلاؤڈ ریئل ٹائم دوبارہ جڑ رہا ہے...');
            scheduleRealtimeReconnect();
          }
        });
    } catch (e) {
      console.warn('[SupabaseSync] Realtime subscription error:', e);
      scheduleRealtimeReconnect();
    }
  }

  function handleRealtimeGalleryChange() {
    if (!supabaseClient) return;
    supabaseClient
      .from('gallery')
      .select('*')
      .order('created_at', { ascending: false })
      .then((res) => {
        if (res && !res.error && Array.isArray(res.data)) {
          const existing = Array.isArray(window.galleryDB) ? [...window.galleryDB] : [];
          const byId = new Map();
          res.data.forEach((row) => {
            if (!row || !row.id || !row.image) return;
            byId.set(String(row.id), {
              id: row.id,
              category: row.category || 'campus',
              titleUrdu: row.title_urdu || row.title || 'تصویر',
              titleEn: row.title_en || row.title_urdu || '',
              caption: row.caption || row.title_urdu || '',
              image: sanitizeImageUrl(row.image) || row.image,
              storagePath: row.storage_path || '',
              createdAt: row.created_at || ''
            });
          });
          existing.forEach((g) => {
            if (g && g.id && !byId.has(String(g.id))) byId.set(String(g.id), g);
          });
          window.galleryDB = Array.from(byId.values());
          safeStorageSet('mib_gallery', window.galleryDB);
          safeCall('renderGallery', window.activeGalleryCategory || 'all');
          safeCall('renderAdminGalleryList');
        }
      })
      .catch(() => {});
  }

  function hasStudentFieldsChanged(prev, next, mappedSubset) {
    if (!prev || !next) return true;
    const ignoreKeys = new Set(['updatedAt', 'updated_at']);
    for (const k of Object.keys(mappedSubset || next)) {
      if (ignoreKeys.has(k)) continue;
      const a = prev[k];
      const b = next[k];
      if (a === b) continue;
      if (Array.isArray(a) || Array.isArray(b) || (a && typeof a === 'object') || (b && typeof b === 'object')) {
        if (JSON.stringify(a) !== JSON.stringify(b)) return true;
      } else if (String(a ?? '') !== String(b ?? '')) {
        return true;
      }
    }
    return false;
  }

  function handleRealtimeStudentChange(payload) {
    if (!window.studentsDB) window.studentsDB = [];
    const deletedSet = getDeletedRollsSet();
    let changed = false;

    if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
      if (isStudentRollDeleted(payload.new, deletedSet)) return;
      const st = mapDbStudentToApp(payload.new);
      const idx = window.studentsDB.findIndex((s) => s.rollNo === st.rollNo || s.id === st.id);
      if (idx !== -1) {
        const prev = window.studentsDB[idx];
        const merged = Object.assign({}, prev, st);
        changed = hasStudentFieldsChanged(prev, merged, st);
        window.studentsDB[idx] = merged;
      } else {
        window.studentsDB.unshift(st);
        changed = true;
      }
    } else if (payload.eventType === 'DELETE') {
      const oldId = payload.old?.id || payload.old?.roll_no;
      if (oldId) {
        const beforeLen = window.studentsDB.length;
        window.studentsDB = window.studentsDB.filter((s) => s.id !== oldId && s.rollNo !== oldId);
        changed = window.studentsDB.length !== beforeLen;
      }
    }
    window.studentsDB.sort(compareStudentsByForm);
    safeStorageSet('mib_enrolled_students', window.studentsDB);
    if (changed) {
      triggerStudentUIRefresh();
    }
  }

  function handleRealtimeTeacherChange(payload) {
    if (!window.teachersDB) window.teachersDB = [];
    if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
      const t = mapDbTeacherToApp(payload.new);
      if (!isValidTeacherRecord(t)) {
        console.warn('[SupabaseSync] Blocked invalid/student record from teachersDB:', t);
        return;
      }
      const idx = window.teachersDB.findIndex((item) => String(item.id) === String(t.id));
      if (idx !== -1) window.teachersDB[idx] = Object.assign({}, window.teachersDB[idx], t);
      else window.teachersDB.push(t);
    } else if (payload.eventType === 'DELETE') {
      const oldId = String(payload.old?.id);
      window.teachersDB = window.teachersDB.filter((t) => String(t.id) !== oldId);
    }
    window.teachersDB = sanitizeTeachersCollection(window.teachersDB);
    safeStorageSet('mib_teachers', window.teachersDB);
    safeStorageSet('mib_teachers_db', window.teachersDB);
    safeCall('renderTeachers');
    safeCall('renderTeachersSection');
    safeCall('renderAdminFacultyList');
    safeCall('renderAdminFaculty');
    safeCall('renderAdminIdCardsList');
    safeCall('updateAdminStats');
    safeCall('updateHeroStats');
    safeCall('buildComprehensivePresets');
    safeCall('onCloudDataHydrated', 'teachers');
  }

  function handleRealtimeAdmissionChange(payload) {
    const regId = payload.new?.reg_id || payload.old?.reg_id || '';

    if (regId === 'SYSTEM_ADMIN_CONFIG') {
      if (payload.new?.aadhaar && String(payload.new.aadhaar).trim() !== '1234') {
        hashAdminPin(String(payload.new.aadhaar).trim()).then((h) => {
          if (h) safeStorageSet('mib_admin_pin', h);
        }).catch(() => {});
      }
      return;
    }

    if (String(regId).startsWith('SYSTEM_COLLECTION_')) {
      if (payload.eventType !== 'DELETE' && payload.new?.address) {
        const cname = String(regId).replace('SYSTEM_COLLECTION_', '');
        try {
          applyCollectionData(cname, JSON.parse(payload.new.address));
        } catch (e) {}
      }
      return;
    }

    if (String(regId).startsWith('SYSTEM_')) return;

    if (!window.admissionsDB) window.admissionsDB = [];
    if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
      const adm = mapDbAdmissionToApp(payload.new);
      const idx = window.admissionsDB.findIndex((a) => a.regId === adm.regId);
      if (idx !== -1) window.admissionsDB[idx] = Object.assign({}, window.admissionsDB[idx], adm);
      else window.admissionsDB.unshift(adm);
    } else if (payload.eventType === 'DELETE') {
      window.admissionsDB = window.admissionsDB.filter((a) => a.regId !== regId);
    }
    safeStorageSet('mib_admissions', window.admissionsDB);
    safeCall('renderAdmissionsTable');
    safeCall('renderAdminAdmissions');
    safeCall('updateAdminStats');
    safeCall('buildComprehensivePresets');
  }

  /* ================= PAYLOAD BUILDERS & ENTITY CRUD ================= */

  function buildStudentDbPayload(st) {
    const rollNo = st.rollNo || st.idNumber || st.id;
    const id = st.id || rollNo;
    const isLocal = st.studentType === 'local' || (st.boarding && String(st.boarding).includes('مقامی'));
    const isHafiz =
      Boolean(st.isHafiz) ||
      st.status === 'graduated_hafiz' ||
      (st.categoryBadge && String(st.categoryBadge).includes('حافظ'));
    const img = sanitizeImageUrl(st.image || st.photoUrl);

    const payload = {
      id: String(id),
      roll_no: String(rollNo),
      id_card_no: st.idCardNo || st.idNumber || 'BSTP-' + String(rollNo).split('-').pop(),
      name: st.name || st.nameUrdu || st.studentName || String(rollNo),
      name_urdu: st.nameUrdu || st.name || st.studentName || String(rollNo),
      name_en: st.nameEn || st.studentNameEn || '',
      student_name: st.studentName || st.name || st.nameUrdu || String(rollNo),
      student_name_en: st.studentNameEn || st.nameEn || '',
      father_name: st.fatherName || st.fatherUrdu || '',
      father_urdu: st.fatherUrdu || st.fatherName || '',
      father_en: st.fatherEn || '',
      dept_name: st.deptName || st.course || 'شعبہ تحفیظ القرآن الکریم',
      course: st.course || st.deptName || 'شعبہ تحفیظ القرآن الکریم',
      class_name:
        st.className ||
        st.currentPara ||
        (isHafiz ? 'فارغ حافظ ' + (st.hifzYear || st.academicYear || '2026-2027') : st.deptName || ''),
      age: String(st.age || '14'),
      blood_group: st.bloodGroup || 'B+',
      phone: st.phone || '',
      national_id: st.nationalId || st.aadhaar || '',
      aadhaar: st.aadhaar || st.nationalId || '',
      address: st.address || 'بستپور، ضلع بارا، نیپال',
      address_en: st.addressEn || 'Basatpur, Bara, Nepal',
      origin: st.origin || st.address || '',
      boarding: st.boarding || (isLocal ? 'مقامی طالب علم (ڈے اسکالر)' : 'مقیم طالب علم (دار الاقامہ)'),
      category_badge: isHafiz ? st.categoryBadge || '👑 فارغ حافظِ قرآن' : st.categoryBadge || '',
      student_type: (function (v) {
        v = String(v || '').toLowerCase();
        return (v === 'maqami' || v === 'local') ? 'maqami' : 'muqeem';
      })(st.studentType || (isLocal ? 'local' : 'resident')),
      gender: st.gender || 'boy',
      id_card_status: st.idCardStatus || 'pending',
      image: img,
      photo_url: img,
      validity: st.validity || st.session || '2026-2027ء',
      academic_year: st.hifzYear || st.academicYear || '2026-2027',
      status: isHafiz ? 'graduated_hafiz' : st.status || 'active',
      sponsorship_status: st.sponsorshipStatus || (isHafiz ? st.ustadhName : '') || ''
    };

    if (st.dob && /^\d{4}-\d{2}-\d{2}$/.test(String(st.dob))) {
      payload.dob = st.dob;
    }
    if (st.admissionDate && /^\d{4}-\d{2}-\d{2}$/.test(String(st.admissionDate))) {
      payload.admission_date = st.admissionDate;
    }
    return payload;
  }

  function buildTeacherDbPayload(teacher) {
    const id = String(teacher.id || teacher.originalId || Date.now());
    const img = sanitizeImageUrl(teacher.image || teacher.photoUrl);
    return {
      id,
      id_card_no: teacher.idCardNo || teacher.idNumber || 'BSTP-FAC-' + id,
      name_urdu: teacher.nameUrdu || teacher.name || 'استاذ گرامی',
      name_en: teacher.nameEn || '',
      designation_urdu: teacher.designationUrdu || teacher.desigUrdu || 'استاذ گرامی',
      designation_en: teacher.designationEn || teacher.desigEn || 'Mudarris',
      department: teacher.department || teacher.dept || 'شعبہ دینیات',
      father_name: teacher.fatherName || teacher.fatherUrdu || '',
      father_en: teacher.fatherEn || '',
      phone: teacher.phone || '',
      address: teacher.address || 'بستپور، ضلع بارا، نیپال',
      blood_group: teacher.bloodGroup || 'O+',
      joining_date: teacher.joiningDate || '2020ء',
      session: teacher.session || teacher.validity || '2024 - 2027ء',
      image: img,
      photo_url: img,
      status: teacher.status || 'active',
      bio_urdu: teacher.bioUrdu || teacher.bio || '',
      bio_en: teacher.bioEn || '',
      qualification: teacher.qualification || '',
      experience: teacher.experience || ''
    };
  }

  function buildAdmissionDbPayload(adm) {
    const img = sanitizeImageUrl(adm.studentPhoto || adm.image);
    return {
      reg_id: adm.regId,
      roll_no: adm.rollNo || '',
      id_card_no: adm.idCardNo || '',
      student_name: adm.studentName || adm.name || adm.regId,
      student_name_en: adm.studentNameEn || adm.nameEn || '',
      father_name: adm.fatherName || adm.fatherUrdu || '',
      father_name_en: adm.fatherNameEn || adm.fatherEn || '',
      age: String(adm.age || '14'),
      course: adm.course || 'شعبہ تحفیظ القرآن الکریم',
      dept_name: adm.deptName || adm.course || 'شعبہ تحفیظ القرآن الکریم',
      phone: adm.phone || '',
      national_id: adm.nationalId || adm.aadhaar || '',
      aadhaar: adm.aadhaar || adm.nationalId || '',
      address: adm.address || '',
      address_en: adm.addressEn || '',
      student_photo: img,
      image: img,
      residence_type: adm.residenceType || adm.studentType || 'resident',
      student_type: adm.studentType || adm.residenceType || 'resident',
      gender: adm.gender || 'boy',
      hostel: adm.hostel || '',
      boarding: adm.boarding || '',
      category_badge: adm.categoryBadge || '',
      terms_accepted: Boolean(adm.termsAccepted || adm.terms_accepted),
      terms_accepted_at: adm.termsAcceptedAt || adm.terms_accepted_at || null,
      status: adm.status || 'Pending',
      submitted_at: adm.submittedAt || new Date().toLocaleString()
    };
  }

  function stripOptionalTermsColumns(payload) {
    if (!payload || typeof payload !== 'object') return payload;
    const { terms_accepted, terms_accepted_at, ...rest } = payload;
    return rest;
  }

  function isMissingTermsColumnError(err) {
    const msg = String((err && (err.message || err.details)) || '').toLowerCase();
    return msg.includes('terms_accepted') || msg.includes('schema cache');
  }

  async function saveStudentEntity(st, options = {}) {
    if (!st || (!st.rollNo && !st.id && !st.idNumber)) return false;
    const rollNo = st.rollNo || st.idNumber || st.id;
    await unmarkDeletedRoll(rollNo, true);
    if (st.formNo) {
      await saveStudentFormNoEntry([st.id, rollNo, st.regId], st.formNo, false);
    }
    if (Array.isArray(st.sessions) && st.sessions.length) {
      await saveStudentSessionsEntry([st.id, rollNo], st.sessions, false);
    }
    if (st.ustadhName !== undefined) {
      await saveStudentTeacherEntry([st.id, rollNo, st.idCardNo, st.regId], st.ustadhName || '', false);
    }

    const dbPayload = buildStudentDbPayload(st);
    if (!supabaseClient) return false;
    try {
      const { error } = await supabaseClient.from('students').upsert(dbPayload, { onConflict: 'id' });
      if (error) throw error;
      console.log(`[SupabaseSync] Student "${rollNo}" saved to Supabase.`);
      if (!options.silent) {
        showToastNotification(`طالب علم "${st.name || st.nameUrdu || rollNo}" Supabase پر محفوظ ہو گیا!`);
      }
      return true;
    } catch (err) {
      console.error('[SupabaseSync] Error saving student:', err);
      return false;
    }
  }

  async function saveStudentsBatch(list) {
    if (!supabaseClient || !Array.isArray(list) || list.length === 0) return false;
    const deletedSet = getDeletedRollsSet();
    const filtered = list.filter((s) => s && (s.rollNo || s.id) && !isStudentRollDeleted(s, deletedSet));
    if (filtered.length === 0) return false;
    try {
      const payloads = filtered.map(buildStudentDbPayload);
      const { error } = await supabaseClient.from('students').upsert(payloads, { onConflict: 'id' });
      if (error) throw error;
      console.log(`[SupabaseSync] Batch synced ${payloads.length} students to Supabase.`);
      return true;
    } catch (err) {
      console.error('[SupabaseSync] Batch students sync error:', err);
      return false;
    }
  }

  async function updateStudentStatusEntity(rollNo, idCardStatus, extraFields = {}) {
    if (!rollNo || !supabaseClient) return false;
    const safeRoll = String(rollNo).trim();
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(safeRoll)) {
      console.warn('[SupabaseSync] Rejected unsafe rollNo:', rollNo);
      return false;
    }
    const status = idCardStatus || 'approved';
    try {
      const { error } = await supabaseClient
        .from('students')
        .update({ id_card_status: status, updated_at: new Date().toISOString() })
        .or(`roll_no.eq.${safeRoll},id.eq.${safeRoll}`);
      if (error) throw error;
      console.log(`[SupabaseSync] Student "${safeRoll}" status -> "${status}".`, extraFields);
      showToastNotification(`شناختی کارڈ منظوری کیفیت (${status}) Supabase پر محفوظ ہو گئی!`);
      return true;
    } catch (err) {
      console.error('[SupabaseSync] Error updating status:', err);
      return false;
    }
  }

  async function unmarkDeletedRoll(rollNo, skipCloudPush = false) {
    if (!rollNo) return false;
    const variants = new Set(getAllRollVariants(rollNo).map((v) => String(v).toUpperCase()));
    const current = safeStorageGetJson('mib_deleted_student_rolls', []);
    const next = (Array.isArray(current) ? current : []).filter((r) => !variants.has(String(r).toUpperCase()));
    if (next.length !== current.length) {
      safeStorageSet('mib_deleted_student_rolls', next);
      if (!skipCloudPush) {
        await saveCollectionToSupabase('deletedRolls', next, { allowEmpty: true });
      }
    }
    return true;
  }

  async function deleteStudentEntity(rollNo) {
    if (!rollNo) return false;
    const variants = getAllRollVariants(rollNo);
    const localDel = safeStorageGetJson('mib_deleted_student_rolls', []);
    const merged = new Set((Array.isArray(localDel) ? localDel : []).map((v) => String(v).toUpperCase()));
    variants.forEach((v) => merged.add(String(v).toUpperCase()));
    const nextDeleted = Array.from(merged);
    safeStorageSet('mib_deleted_student_rolls', nextDeleted);

    if (!supabaseClient) return false;
    try {
      const safeVariants = variants.map((v) => String(v).trim()).filter((v) => /^[A-Za-z0-9_-]{1,40}$/.test(v));
      if (safeVariants.length > 0) {
        const orExpr = safeVariants.map((v) => `roll_no.eq.${v},id.eq.${v}`).join(',');
        const { error } = await supabaseClient.from('students').delete().or(orExpr);
        if (error) throw error;
      }
      await saveCollectionToSupabase('deletedRolls', nextDeleted, { allowEmpty: true });
      console.log(`[SupabaseSync] Student "${rollNo}" deleted from Supabase.`);
      return true;
    } catch (err) {
      console.error('[SupabaseSync] Error deleting student:', err);
      return false;
    }
  }

  async function saveTeacherEntity(teacher, options = {}) {
    if (!teacher || (!teacher.id && !teacher.originalId) || !isValidTeacherRecord(teacher)) {
      console.warn('[SupabaseSync] Refused to save non-teacher/student record into teachers table:', teacher);
      return false;
    }
    const fullPayload = buildTeacherDbPayload(teacher);
    const id = fullPayload.id;

    // Update metadata cache (both local & cloud teachersMeta)
    teachersMetaCache[id] = {
      bioUrdu: fullPayload.bio_urdu,
      bioEn: fullPayload.bio_en,
      qualification: fullPayload.qualification,
      experience: fullPayload.experience
    };
    const stored = safeStorageGetJson('mib_teachers_details', {});
    stored[id] = teachersMetaCache[id];
    if (fullPayload.name_urdu) stored[fullPayload.name_urdu] = teachersMetaCache[id];
    safeStorageSet('mib_teachers_details', stored);

    if (!supabaseClient) return false;
    try {
      const { error } = await supabaseClient.from('teachers').upsert(fullPayload, { onConflict: 'id' });
      if (error) {
        if (error.code === 'PGRST204' || (error.message && error.message.includes('column'))) {
          const basicPayload = { ...fullPayload };
          delete basicPayload.bio_urdu;
          delete basicPayload.bio_en;
          delete basicPayload.qualification;
          delete basicPayload.experience;
          const { error: err2 } = await supabaseClient.from('teachers').upsert(basicPayload, { onConflict: 'id' });
          if (err2) throw err2;
        } else {
          throw error;
        }
      }
      await saveCollectionToSupabase('teachersMeta', teachersMetaCache, { allowEmpty: true });
      console.log(`[SupabaseSync] Teacher "${id}" saved to Supabase.`);
      if (!options.silent) {
        showToastNotification(`استاد گرامی "${fullPayload.name_urdu || id}" Supabase پر محفوظ ہو گئے!`);
      }
      return true;
    } catch (err) {
      console.error('[SupabaseSync] Error saving teacher:', err);
      return false;
    }
  }

  async function saveTeachersBatch(list) {
    if (!supabaseClient || !Array.isArray(list) || list.length === 0) return false;
    const cleanTeachers = sanitizeTeachersCollection(list);
    if (cleanTeachers.length === 0) return false;
    const payloads = cleanTeachers.map(buildTeacherDbPayload);
    payloads.forEach((p) => {
      teachersMetaCache[p.id] = {
        bioUrdu: p.bio_urdu,
        bioEn: p.bio_en,
        qualification: p.qualification,
        experience: p.experience
      };
    });
    const stripExtras = (p) => {
      const copy = { ...p };
      delete copy.bio_urdu;
      delete copy.bio_en;
      delete copy.qualification;
      delete copy.experience;
      return copy;
    };
    try {
      const { error } = await supabaseClient.from('teachers').upsert(payloads, { onConflict: 'id' });
      if (error && (error.code === 'PGRST204' || (error.message && error.message.includes('column')))) {
        const { error: err2 } = await supabaseClient.from('teachers').upsert(payloads.map(stripExtras), { onConflict: 'id' });
        if (err2) throw err2;
      } else if (error) {
        throw error;
      }
      await saveCollectionToSupabase('teachersMeta', teachersMetaCache, { allowEmpty: true });
      console.log(`[SupabaseSync] Batch synced ${payloads.length} teachers to Supabase.`);
      return true;
    } catch (err) {
      console.error('[SupabaseSync] Batch teachers sync error:', err);
      return false;
    }
  }

  async function deleteTeacherEntity(id) {
    if (!id || !supabaseClient) return false;
    try {
      const { error } = await supabaseClient.from('teachers').delete().eq('id', String(id));
      if (error) throw error;
      delete teachersMetaCache[String(id)];
      await saveCollectionToSupabase('teachersMeta', teachersMetaCache, { allowEmpty: true });
      console.log(`[SupabaseSync] Teacher "${id}" deleted from Supabase.`);
      return true;
    } catch (err) {
      console.error('[SupabaseSync] Error deleting teacher:', err);
      return false;
    }
  }

  async function saveAdmissionEntity(adm) {
    if (!adm || !adm.regId || String(adm.regId).startsWith('SYSTEM_')) return false;
    if (!supabaseClient) return false;
    const payload = buildAdmissionDbPayload(adm);
    if (adm.formNo) {
      await saveStudentFormNoEntry([adm.regId, adm.rollNo], adm.formNo, false);
    }
    if (adm.admissionCategory) {
      await saveAdmissionCategoryEntry(adm.regId, adm.admissionCategory, false);
    }
    if (adm.ustadhName !== undefined) {
      await saveStudentTeacherEntry([adm.regId, adm.rollNo], adm.ustadhName || '', false);
    }
    try {
      let { error } = await supabaseClient
        .from('admissions')
        .upsert(payload, { onConflict: 'reg_id' });
      if (error && isMissingTermsColumnError(error)) {
        console.warn('[SupabaseSync] `terms_accepted` columns missing in Supabase admissions table; run supabase_terms_migration.sql.');
        const retry = await supabaseClient
          .from('admissions')
          .upsert(stripOptionalTermsColumns(payload), { onConflict: 'reg_id' });
        error = retry.error;
      }
      if (error) throw error;
      console.log(`[SupabaseSync] Admission "${adm.regId}" saved to Supabase.`);
      return true;
    } catch (err) {
      console.error('[SupabaseSync] Error saving admission:', err);
      return false;
    }
  }

  async function saveAdmissionsBatch(list) {
    if (!supabaseClient || !Array.isArray(list) || list.length === 0) return false;
    const real = list.filter((a) => a && a.regId && !String(a.regId).startsWith('SYSTEM_'));
    if (real.length === 0) return false;
    const payloads = real.map(buildAdmissionDbPayload);
    try {
      let { error } = await supabaseClient
        .from('admissions')
        .upsert(payloads, { onConflict: 'reg_id' });
      if (error && isMissingTermsColumnError(error)) {
        const retry = await supabaseClient
          .from('admissions')
          .upsert(payloads.map(stripOptionalTermsColumns), { onConflict: 'reg_id' });
        error = retry.error;
      }
      if (error) throw error;
      console.log(`[SupabaseSync] Batch synced ${real.length} admissions to Supabase.`);
      return true;
    } catch (err) {
      console.error('[SupabaseSync] Batch admissions sync error:', err);
      return false;
    }
  }

  async function updateAdmissionStatusEntity(regId, status) {
    if (!regId || !supabaseClient) return false;
    const patch = {
      status: status || 'Approved',
      updated_at: new Date().toISOString()
    };
    if (status === 'Approved') patch.approved_at = new Date().toISOString();
    try {
      const { error } = await supabaseClient.from('admissions').update(patch).eq('reg_id', regId);
      if (error) throw error;
      console.log(`[SupabaseSync] Admission "${regId}" status -> "${status}".`);
      return true;
    } catch (err) {
      console.error('[SupabaseSync] Error updating admission status:', err);
      return false;
    }
  }

  async function deleteAdmissionEntity(regId) {
    if (!regId || !supabaseClient) return false;
    try {
      const { error } = await supabaseClient.from('admissions').delete().eq('reg_id', regId);
      if (error) throw error;
      console.log(`[SupabaseSync] Admission "${regId}" deleted from Supabase.`);
      return true;
    } catch (err) {
      console.error('[SupabaseSync] Error deleting admission:', err);
      return false;
    }
  }

  /* ================= ADMIN PIN HASHING & CLOUD SYNC ================= */

  async function hashAdminPin(pin) {
    const clean = String(pin || '').trim();
    if (!clean) return '';
    if (clean.startsWith('sha256$')) return clean;
    const msg = 'MIB_BASATPUR_V1:' + clean;
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(msg));
      const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
      return 'sha256$' + hex;
    }
    return clean;
  }

  async function saveAdminPinToCloud(pin) {
    if (!pin) return false;
    const hashedPin = await hashAdminPin(pin);
    if (!hashedPin || hashedPin === '1234') return false;
    safeStorageSet('mib_admin_pin', hashedPin);
    if (!supabaseClient) return false;
    try {
      const { error } = await supabaseClient.from('admissions').upsert(
        {
          reg_id: 'SYSTEM_ADMIN_CONFIG',
          student_name: 'SYSTEM_CONFIG',
          father_name: 'ADMIN_SETTINGS',
          aadhaar: hashedPin,
          status: 'SystemConfig'
        },
        { onConflict: 'reg_id' }
      );
      if (error) throw error;
      console.log('[SupabaseSync] Hashed Admin PIN synced to Supabase.');
      return true;
    } catch (err) {
      console.warn('[SupabaseSync] Failed to sync admin PIN:', err);
      return false;
    }
  }

  async function fetchAdminPinFromCloud() {
    if (!supabaseClient) return null;
    try {
      const { data, error } = await supabaseClient
        .from('admissions')
        .select('aadhaar')
        .eq('reg_id', 'SYSTEM_ADMIN_CONFIG')
        .maybeSingle();
      if (!error && data && data.aadhaar && String(data.aadhaar).trim() !== '1234') {
        const rawVal = String(data.aadhaar).trim();
        const hashed = await hashAdminPin(rawVal);
        safeStorageSet('mib_admin_pin', hashed);
        return rawVal;
      }
    } catch (err) {
      console.warn('[SupabaseSync] fetchAdminPinFromCloud error:', err);
    }
    return null;
  }

  async function verifyAdminPin(inputPin) {
    const cleanInput = String(inputPin || '').trim();
    if (!cleanInput || cleanInput === '1234') return { ok: false, configured: true };
    const inputHash = await hashAdminPin(cleanInput);

    // 1. Prefer server-side SECURITY DEFINER RPC (single-arg preferred, 2-arg legacy compatibility)
    if (supabaseClient) {
      try {
        let rpcRes = await supabaseClient.rpc('verify_admin_pin', { p_pin: cleanInput });
        if (rpcRes.error && /function .*verify_admin_pin\(text\)/i.test(String(rpcRes.error.message || ''))) {
          rpcRes = await supabaseClient.rpc('verify_admin_pin', { p_pin: cleanInput, p_hash: inputHash });
        }
        if (!rpcRes.error && typeof rpcRes.data === 'boolean') {
          if (rpcRes.data) safeStorageSet('mib_admin_pin', inputHash);
          return { ok: rpcRes.data, configured: true, mode: 'rpc' };
        }
      } catch (e) {}
    }

    // 2. Fallback to hashed cloud/local check (migrating legacy plaintext seamlessly)
    let stored = '';
    const fetched = await fetchAdminPinFromCloud();
    if (fetched && fetched !== '1234') {
      stored = fetched;
    } else {
      const localCached = localStorage.getItem('mib_admin_pin') || '';
      if (localCached && localCached !== '1234') stored = localCached;
    }
    if (!stored) return { ok: false, configured: false };

    if (stored.startsWith('sha256$')) {
      return { ok: inputHash === stored, configured: true, mode: 'hash' };
    }
    const matched = cleanInput === stored;
    if (matched) {
      await saveAdminPinToCloud(cleanInput);
    }
    return { ok: matched, configured: true, mode: 'legacy_upgraded' };
  }

  async function changeAdminPin(currentPin, newPin) {
    const cleanCurr = String(currentPin || '').trim();
    const cleanNew = String(newPin || '').trim();
    if (!cleanCurr || cleanNew.length < 4 || cleanNew === '1234') return { ok: false, reason: 'invalid' };

    if (supabaseClient) {
      try {
        const { data, error } = await supabaseClient.rpc('change_admin_pin', {
          p_current_pin: cleanCurr,
          p_new_pin: cleanNew
        });
        if (!error && typeof data === 'boolean') {
          if (data) {
            const newHash = await hashAdminPin(cleanNew);
            safeStorageSet('mib_admin_pin', newHash);
          }
          return { ok: data, mode: 'rpc' };
        }
      } catch (e) {}
    }

    const check = await verifyAdminPin(cleanCurr);
    if (!check.ok) return { ok: false, reason: 'wrong_current' };
    const saved = await saveAdminPinToCloud(cleanNew);
    return { ok: saved, mode: 'table' };
  }

  /* ================= ROW -> APP MAPPERS ================= */

  function mapDbStudentToApp(row) {
    const boarding = row.boarding || 'مقیم طالب علم (دار الاقامہ)';
    const isLocal = row.student_type ? (row.student_type === 'local' || row.student_type === 'maqami') : String(boarding).includes('مقامی');
    const isHafiz =
      row.status === 'graduated_hafiz' ||
      (row.category_badge && row.category_badge.includes('حافظ')) ||
      (row.class_name && row.class_name.includes('حافظ'));
    const img = sanitizeImageUrl(row.image || row.photo_url);
    const deptName = row.dept_name || row.course || 'شعبہ تحفیظ القرآن الکریم';
    const spStatus = row.sponsorship_status || '';
    const isSpLabel =
      spStatus.includes('کفالت') || spStatus.includes('مستحق') || spStatus.includes('خود کفیل') || spStatus.includes('مقامی');

    return {
      id: row.id || row.roll_no,
      rollNo: row.roll_no || row.id,
      formNo: resolveFormNo([row.id, row.roll_no], row.id_card_no, row.roll_no),
      idCardNo: row.id_card_no || 'BSTP-' + String(row.roll_no || '').split('-').pop(),
      name: row.name || row.name_urdu || row.student_name,
      nameUrdu: row.name_urdu || row.name,
      nameEn: row.name_en || row.student_name_en || '',
      studentName: row.student_name || row.name,
      studentNameEn: row.student_name_en || row.name_en || '',
      fatherName: row.father_name || row.father_urdu || '',
      fatherUrdu: row.father_urdu || row.father_name || '',
      fatherEn: row.father_en || '',
      dept: deriveDeptCode(deptName, row.course),
      deptName,
      course: row.course || deptName,
      className: row.class_name || deptName,
      previousEducation: row.class_name || '',
      currentPara: row.class_name || '',
      age: String(row.age || '14'),
      bloodGroup: row.blood_group || 'B+',
      phone: row.phone || '',
      nationalId: row.national_id || row.aadhaar || '',
      aadhaar: row.aadhaar || row.national_id || '',
      address: row.address || 'بستپور، ضلع بارا، نیپال',
      addressEn: row.address_en || 'Basatpur, Bara, Nepal',
      origin: row.origin || row.address || '',
      boarding,
      categoryBadge: row.category_badge || '',
      studentType: isLocal ? 'local' : 'resident',
      gender: row.gender || 'boy',
      idCardStatus: row.id_card_status || 'pending',
      image: img,
      photoUrl: img,
      validity: row.validity || '2026-2027ء',
      academicYear: row.academic_year || '2026-2027',
      sessions: resolveStudentSessions([row.id, row.roll_no, row.id_card_no], row.academic_year || (row.validity ? String(row.validity).replace('ء', '').trim() : '2026-2027')),
      admissionDate: row.admission_date || new Date().toISOString().split('T')[0],
      status: row.status || 'active',
      isHafiz,
      hifzYear: isHafiz ? row.academic_year || '2025-2026' : '',
      ustadhName: resolveStudentTeacher([row.id, row.roll_no, row.id_card_no]) || (spStatus && !isSpLabel && !isLegacyHardcodedUstadh(spStatus) ? spStatus : ''),
      sanadNo: row.id_card_no || '',
      sponsorshipStatus: spStatus
    };
  }

  function isValidTeacherRecord(item) {
    if (!item || typeof item !== 'object') return false;
    if (item.type === 'student' || item.role === 'student') return false;
    if (item.studentType || item.student_type || item.boarding || item.sponsorshipStatus || item.sponsorship_status || item.idCardStatus || item.id_card_status || item.formNo || item.form_no) {
      return false;
    }
    const rollVal = String(item.rollNo || item.roll_no || '').trim();
    if (rollVal && !/^(?:MIB-FAC|BSTP-FAC|T-)/i.test(rollVal)) return false;
    const cardCandidates = [item.idCardNo, item.id_card_no, item.cardNo, item.idNumber, item.id]
      .map((v) => String(v || '').trim())
      .filter(Boolean);
    const studentIdPattern = /^(?:BSTP-(?!FAC)\d+|MIB-(?!FAC)\d+|LOC-\d+|MK-\d+|MIB-(?:STU|LOC)-|STU-\d+|ADM-)/i;
    if (cardCandidates.some((c) => studentIdPattern.test(c))) return false;
    if (Array.isArray(window.studentsDB) && window.studentsDB.length > 0 && item.type !== 'faculty' && item.role !== 'faculty') {
      const upperSet = new Set(cardCandidates.map((c) => c.toUpperCase()));
      const matchesStudent = window.studentsDB.some((s) => {
        if (!s) return false;
        const sr = String(s.rollNo || '').trim().toUpperCase();
        const sc = String(s.idCardNo || '').trim().toUpperCase();
        return (sr && upperSet.has(sr)) || (sc && upperSet.has(sc));
      });
      if (matchesStudent) return false;
    }
    return Boolean(item.nameUrdu || item.name_urdu || item.nameEn || item.name_en || item.name);
  }

  function sanitizeTeachersCollection(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    return list.filter((t) => {
      if (!isValidTeacherRecord(t)) return false;
      const key = String(t.id || t.idCardNo || t.nameUrdu || '').trim();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function mapDbTeacherToApp(row) {
    const localMeta = safeStorageGetJson('mib_teachers_details', {});
    const cached = teachersMetaCache[row.id] || localMeta[row.id] || (row.name_urdu && localMeta[row.name_urdu]) || {};

    let trData = null;
    if (window.appTranslations && window.appTranslations.teachersData) {
      const td = window.appTranslations.teachersData;
      trData =
        td[row.id] ||
        Object.values(td).find(
          (item) =>
            item?.ur?.name === row.name_urdu ||
            (row.name_urdu && item?.ur?.name && (item.ur.name.includes(row.name_urdu) || row.name_urdu.includes(item.ur.name)))
        );
    }

    const bioUrdu = row.bio_urdu || row.bio || cached.bioUrdu || (trData?.ur?.bio) || '';
    const bioEn = row.bio_en || cached.bioEn || (trData?.en?.bio) || '';
    const qualification = row.qualification || cached.qualification || (trData?.ur?.qualification) || 'فاضلِ درسِ نظامی / استاذ';
    const experience = row.experience || cached.experience || (trData?.ur?.experience) || 'تدریسی خدمات';
    const img = sanitizeImageUrl(row.image || row.photo_url);

    return {
      id: row.id,
      idCardNo: row.id_card_no || 'BSTP-FAC-' + row.id,
      nameUrdu: row.name_urdu,
      nameEn: row.name_en || '',
      designationUrdu: row.designation_urdu || 'استاذ گرامی',
      designationEn: row.designation_en || 'Mudarris',
      department: row.department || 'شعبہ دینیات',
      fatherName: row.father_name || '',
      fatherEn: row.father_en || '',
      phone: row.phone || '',
      address: row.address || 'بستپور، ضلع بارا، نیپال',
      bloodGroup: row.blood_group || 'O+',
      joiningDate: row.joining_date || '2020ء',
      session: row.session || '2024 - 2027ء',
      image: img,
      photoUrl: img,
      status: row.status || 'active',
      bioUrdu,
      bioEn,
      bio: bioUrdu,
      qualification,
      experience
    };
  }

  function mapDbAdmissionToApp(row) {
    const img = sanitizeImageUrl(row.student_photo || row.image);
    return {
      regId: row.reg_id,
      rollNo: row.roll_no || '',
      formNo: resolveFormNo([row.reg_id, row.roll_no], row.id_card_no, row.roll_no),
      idCardNo: row.id_card_no || '',
      studentName: row.student_name,
      studentNameEn: row.student_name_en || '',
      name: row.student_name,
      nameEn: row.student_name_en || '',
      fatherName: row.father_name,
      fatherNameEn: row.father_name_en || '',
      fatherUrdu: row.father_name,
      fatherEn: row.father_name_en || '',
      age: String(row.age || '14'),
      course: row.course || 'شعبہ تحفیظ القرآن الکریم',
      deptName: row.dept_name || row.course,
      phone: row.phone || '',
      nationalId: row.national_id || row.aadhaar || '',
      aadhaar: row.aadhaar || row.national_id || '',
      address: row.address || '',
      addressEn: row.address_en || '',
      studentPhoto: img,
      image: img,
      residenceType: row.residence_type || 'resident',
      studentType: row.student_type === 'maqami' ? 'local' : (row.student_type === 'muqeem' ? 'resident' : (row.student_type || row.residence_type || 'resident')),
      admissionCategory: resolveAdmissionCategory(row.reg_id, row),
      gender: row.gender || 'boy',
      hostel: row.hostel || '',
      boarding: row.boarding || '',
      categoryBadge: row.category_badge || '',
      termsAccepted: Boolean(row.terms_accepted),
      termsAcceptedAt: row.terms_accepted_at || null,
      ustadhName: resolveStudentTeacher([row.reg_id, row.roll_no, row.id_card_no]) || '',
      sponsorshipStatus:
        row.sponsorship_status ||
        ((row.category_badge && (row.category_badge.includes('مستحق') || row.category_badge.includes('یتیم'))) ||
        (row.boarding && (row.boarding.includes('مستحق') || row.boarding.includes('یتیم')))
          ? 'مستحق کفالت'
          : ''),
      status: row.status || 'Pending',
      submittedAt: row.submitted_at || new Date().toLocaleString()
    };
  }

  /* ================= PHOTO COMPRESSION & SUPABASE STORAGE ================= */

  function showToastNotification(msg) {
    if (typeof showToast === 'function') showToast(msg);
    else if (typeof showPvcToast === 'function') showPvcToast(msg);
  }

  function readBlobAsDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve(e.target.result);
      reader.onerror = () => reject(new Error('تصویر پڑھنے میں خرابی پیش آئی'));
      reader.readAsDataURL(blob);
    });
  }

  function canvasToBlobAsync(canvas, mimeType, quality) {
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), mimeType, quality));
  }

  async function uploadPhotoToSupabase(input, options = {}) {
    const bucket = options.bucket || 'avatars';
    const isGallery = bucket === 'gallery' || options.preset === 'gallery';
    const presetName = options.preset || (isGallery ? 'gallery' : 'profile');
    const folder = options.folder !== undefined ? options.folder : (isGallery ? '' : 'profiles');
    const format = options.format || 'image/webp';
    const maxWidth = options.maxWidth || (isGallery ? 1800 : 720);
    const maxHeight = options.maxHeight || (isGallery ? 1800 : 720);
    const targetMaxBytes = options.targetMaxBytes || (isGallery ? 380 * 1024 : 125 * 1024);
    const quality = typeof options.quality === 'number' ? options.quality : 0.82;

    if (!input) throw new Error('کوئی فائل یا تصویر فراہم نہیں کی گئی');

    let blob = null;
    let outputMime = format;
    let compressedDataUrl = '';
    let finalWidth = options.width || 0;
    let finalHeight = options.height || 0;

    // Fast path: already compressed Blob/File passed straight from client-side compressImage()
    if (
      typeof Blob !== 'undefined' &&
      input instanceof Blob &&
      options.skipRecompress === true
    ) {
      blob = input;
      outputMime = blob.type || format;
    } else if (typeof window !== 'undefined' && typeof window.compressImage === 'function') {
      const compRes = await window.compressImage(input, {
        preset: presetName,
        maxWidth,
        maxHeight,
        targetMaxBytes,
        quality,
        format,
        backgroundColor: options.backgroundColor
      });
      blob = compRes.file || compRes.blob;
      outputMime = compRes.mimeType || format;
      compressedDataUrl = compRes.dataUrl || '';
      finalWidth = compRes.width || 0;
      finalHeight = compRes.height || 0;
    } else if (typeof input === 'string') {
      compressedDataUrl = input;
      const parts = input.split(',');
      const mimeMatch = parts[0].match(/data:([^;]+);base64/i);
      outputMime = mimeMatch ? mimeMatch[1] : format;
      const binStr = atob(parts[1] || '');
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
      blob = new Blob([bytes], { type: outputMime });
    } else if (typeof Blob !== 'undefined' && input instanceof Blob) {
      blob = input;
      outputMime = input.type || format;
    } else {
      throw new Error('نامعلوم تصویری فارمیٹ');
    }

    if (!blob) throw new Error('تصویر کمپریس کرنے میں ناکامی');
    if (blob.size > 5 * 1024 * 1024) {
      throw new Error('کمپریشن کے بعد بھی تصویر 5MB سے بڑی ہے۔');
    }

    const ext = outputMime === 'image/webp' ? 'webp' : (outputMime === 'image/png' ? 'png' : 'jpg');
    const prefix = isGallery ? 'gal' : 'img';
    const filePath = typeof window !== 'undefined' && typeof window.generateUniqueStoragePath === 'function'
      ? window.generateUniqueStoragePath(folder, ext, prefix)
      : `${folder ? String(folder).replace(/^\/+|\/+$/g, '') + '/' : ''}${prefix}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}.${ext}`;
    const filename = filePath.split('/').pop();

    let lastUploadErr = null;
    if (supabaseClient && supabaseClient.storage && blob) {
      const bucketsToTry = bucket === 'gallery' ? ['gallery', 'avatars'] : [bucket];
      for (const targetBucket of bucketsToTry) {
        try {
          const uploadPath = targetBucket === bucket ? filePath : `gallery/${filename}`;
          const { error: uploadErr } = await supabaseClient.storage.from(targetBucket).upload(uploadPath, blob, {
            contentType: outputMime,
            cacheControl: '31536000',
            upsert: true
          });
          if (!uploadErr) {
            const { data: pubData } = supabaseClient.storage.from(targetBucket).getPublicUrl(uploadPath);
            if (pubData && pubData.publicUrl) {
              return {
                url: pubData.publicUrl,
                storagePath: uploadPath,
                bucket: targetBucket,
                isStorage: true,
                sizeBytes: blob.size,
                format: outputMime,
                width: finalWidth,
                height: finalHeight
              };
            }
          } else {
            lastUploadErr = uploadErr.message;
            console.warn(`[SupabaseStorage] Upload to "${targetBucket}" failed:`, uploadErr.message);
          }
        } catch (storageEx) {
          lastUploadErr = storageEx?.message || String(storageEx);
          console.warn(`[SupabaseStorage] Upload exception on "${targetBucket}":`, storageEx);
        }
      }
    }

    if (!compressedDataUrl) {
      compressedDataUrl = await readBlobAsDataUrl(blob);
    }

    return {
      url: compressedDataUrl,
      storagePath: null,
      bucket: null,
      isStorage: false,
      bucketError: lastUploadErr,
      sizeBytes: blob.size,
      format: outputMime,
      width: finalWidth,
      height: finalHeight
    };
  }

  async function saveGalleryPhotoToSupabase(photoObj) {
    if (!photoObj || !photoObj.id) return false;
    await saveCollectionToSupabase('gallery', Array.isArray(window.galleryDB) ? window.galleryDB : [photoObj], { allowEmpty: true });
    if (!supabaseClient) return false;
    try {
      const { error } = await supabaseClient.from('gallery').upsert(
        {
          id: String(photoObj.id),
          category: photoObj.category || 'campus',
          title_urdu: photoObj.titleUrdu || photoObj.title || '',
          title_en: photoObj.titleEn || photoObj.titleUrdu || '',
          caption: photoObj.caption || photoObj.titleUrdu || '',
          image: photoObj.image,
          storage_path: photoObj.storagePath || ''
        },
        { onConflict: 'id' }
      );
      if (error && error.code !== 'PGRST205') {
        console.warn('[SupabaseSync] gallery table upsert warning:', error.message);
      }
      return !error;
    } catch (err) {
      return false;
    }
  }

  async function deleteGalleryPhotoFromSupabase(photoId, storagePath) {
    await saveCollectionToSupabase('gallery', Array.isArray(window.galleryDB) ? window.galleryDB : [], { allowEmpty: true });
    if (!supabaseClient) return false;
    try {
      if (photoId) {
        const { error } = await supabaseClient.from('gallery').delete().eq('id', String(photoId));
        if (error && error.code !== 'PGRST205') {
          console.warn('[SupabaseSync] gallery table delete warning:', error.message);
        }
      }
      if (storagePath) {
        await supabaseClient.storage.from('gallery').remove([storagePath]).catch(() => {});
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  /* ================= COMPATIBILITY & BULK API ================= */

  function copyDirectCardLink(role, id) {
    const dirPath = window.location.pathname.replace(/[^/]*$/, '').replace(/\/+$/, '');
    const base = window.location.origin + dirPath + '/student-id-card.html';
    const cleanId = encodeURIComponent(String(id).replace('teacher_', '').replace('student_', ''));
    const safeRole = encodeURIComponent(String(role || 'student'));
    const url = `${base}?type=${safeRole}&id=${cleanId}`;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(() => showToastNotification('کارڈ کا براہِ راست شیئرنگ لنک کاپی ہو گیا! واٹس ایپ پر بھیجیں۔'))
        .catch(() => prompt('اس لنک کو کاپی کر کے واٹس ایپ پر بھیجیں:', url));
    } else {
      prompt('اس لنک کو کاپی کر کے واٹس ایپ پر بھیجیں:', url);
    }
  }

  function syncToCloud(path, data, options = {}) {
    if (!isConnected) return Promise.resolve(false);
    if ((!data || (Array.isArray(data) && data.length === 0)) && !options.allowEmpty) {
      console.warn(`[SupabaseSync] Shield active: refusing to sync empty "${path}".`);
      return Promise.resolve(false);
    }

    switch (path) {
      case 'students':
        return saveStudentsBatch(data);
      case 'teachers':
        return saveTeachersBatch(data);
      case 'admissions':
        return saveAdmissionsBatch(data);
      case 'notices':
      case 'exams':
      case 'gallery':
      case 'videos':
      case 'prayerTimes':
      case 'madrasaStats':
      case 'library':
      case 'siteContent':
      case 'deletedRolls':
      case 'kafalatStudents':
      case 'kafalatSponsors':
      case 'cardApprovalRequests':
      case 'huffazAlumni':
      case 'donations':
      case 'articles':
      case 'teachersMeta':
      case 'studentSessions':
      case 'studentTeachers':
      case 'hijriSettings':
        return saveCollectionToSupabase(path, data, options);
      default:
        return Promise.resolve(false);
    }
  }

  function syncNoticesToCloud(notices) {
    return saveCollectionToSupabase('notices', Array.isArray(notices) ? notices : [], { allowEmpty: true });
  }

  function saveNoticeEntity(notice) {
    if (!notice || !notice.id) return Promise.resolve(false);
    const list = Array.isArray(window.noticesDB) ? [...window.noticesDB] : [];
    const idx = list.findIndex((n) => String(n.id) === String(notice.id));
    if (idx !== -1) list[idx] = notice;
    else list.unshift(notice);
    applyCollectionData('notices', list);
    return syncNoticesToCloud(list);
  }

  function deleteNoticeEntity(noticeId) {
    if (!noticeId) return Promise.resolve(false);
    const list = Array.isArray(window.noticesDB)
      ? window.noticesDB.filter((n) => String(n.id) !== String(noticeId))
      : [];
    applyCollectionData('notices', list);
    return syncNoticesToCloud(list);
  }

  async function syncAllLocalDataToCloud() {
    if (!isConnected) return false;
    showToastNotification('تمام ریکارڈز Supabase پر محفوظ ہو رہے ہیں... ⏳');

    if (Array.isArray(window.studentsDB) && window.studentsDB.length) await saveStudentsBatch(window.studentsDB);
    if (Array.isArray(window.teachersDB) && window.teachersDB.length) await saveTeachersBatch(window.teachersDB);
    if (Array.isArray(window.admissionsDB) && window.admissionsDB.length) await saveAdmissionsBatch(window.admissionsDB);

    const collectionPairs = [
      ['notices', window.noticesDB],
      ['exams', window.examsDB],
      ['gallery', window.galleryDB],
      ['videos', window.videosDB],
      ['prayerTimes', window.prayerScheduleDB],
      ['madrasaStats', window.madrasaStats],
      ['library', window.libraryDB],
      ['siteContent', window.siteContentDB],
      ['kafalatStudents', window.kafalatStudentsDB],
      ['kafalatSponsors', window.sponsorsRollDB],
      ['cardApprovalRequests', window.cardApprovalRequestsDB],
      ['huffazAlumni', window.huffazAlumniDB],
      ['donations', window.donationsDB],
      ['hijriSettings', window.hijriSettingsDB]
    ];
    for (const [key, val] of collectionPairs) {
      if (val && (!Array.isArray(val) || val.length > 0)) {
        await saveCollectionToSupabase(key, val);
      }
    }

    showToastNotification('ماشاءاللہ! تمام ڈیٹا Supabase کلاؤڈ پر محفوظ ہو گیا!');
    return true;
  }

  const supabaseEngine = {
    isSupabase: true,
    init: initSupabase,
    initSupabase,
    getSupabaseConfig,
    getConfig: getSupabaseConfig,
    saveSupabaseConfig,
    saveConfig: (cfg) => (cfg ? saveSupabaseConfig(cfg.url, cfg.anonKey) : false),
    fetchAndHydrateSupabase,
    fetchAndHydrateInitialData: fetchAndHydrateSupabase,
    pullAllDataFromCloud: fetchAndHydrateSupabase,
    syncAllLocalDataToCloud,
    syncToCloud,
    syncNoticesToCloud,
    saveNoticeEntity,
    deleteNoticeEntity,
    syncGalleryToCloud: (gallery) => saveCollectionToSupabase('gallery', Array.isArray(gallery) ? gallery : []),
    syncPrayerTimesToCloud: (schedule) => saveCollectionToSupabase('prayerTimes', schedule),
    syncExamsToCloud: (exams) => saveCollectionToSupabase('exams', Array.isArray(exams) ? exams : []),
    syncVideosToCloud: (videos) => saveCollectionToSupabase('videos', Array.isArray(videos) ? videos : []),
    syncKafalatStudentsToCloud: (list) =>
      saveCollectionToSupabase('kafalatStudents', Array.isArray(list) ? list : [], { allowEmpty: true }),
    syncKafalatSponsorsToCloud: (list) =>
      saveCollectionToSupabase('kafalatSponsors', Array.isArray(list) ? list : [], { allowEmpty: true }),
    syncCardApprovalRequestsToCloud: (list) =>
      saveCollectionToSupabase('cardApprovalRequests', Array.isArray(list) ? list : [], { allowEmpty: true }),
    syncStatsToCloud: (stats) => saveCollectionToSupabase('madrasaStats', stats),
    syncSiteContentToCloud: (content) => saveCollectionToSupabase('siteContent', content),
    syncHijriSettingsToCloud: (settings) => saveCollectionToSupabase('hijriSettings', settings, { allowEmpty: true }),
    syncLibraryToCloud: (books) => saveCollectionToSupabase('library', Array.isArray(books) ? books : []),
    syncArticlesToCloud: (articles) => saveCollectionToSupabase('articles', Array.isArray(articles) ? articles : [], { allowEmpty: true }),
    syncHuffazToCloud: (list) => saveCollectionToSupabase('huffazAlumni', Array.isArray(list) ? list : [], { allowEmpty: true }),
    syncDonationsToCloud: (list) => saveCollectionToSupabase('donations', Array.isArray(list) ? list : [], { allowEmpty: true }),
    saveStudentEntity,
    saveStudentsBatch,
    saveStudentFormNoEntry,
    saveStudentSessionsEntry,
    saveStudentSessionsBatch,
    saveStudentTeacherEntry,
    resolveStudentTeacher,
    saveAdmissionCategoryEntry,
    updateStudentStatusEntity,
    deleteStudentEntity,
    unmarkDeletedRoll,
    saveTeacherEntity,
    deleteTeacherEntity,
    isValidTeacherRecord,
    sanitizeTeachersCollection,
    saveAdmissionEntity,
    updateAdmissionStatusEntity,
    deleteAdmissionEntity,
    saveAdminPinToCloud,
    fetchAdminPinFromCloud,
    hashAdminPin,
    verifyAdminPin,
    changeAdminPin,
    uploadPhotoToSupabase,
    uploadPhoto: uploadPhotoToSupabase,
    saveGalleryPhotoToSupabase,
    deleteGalleryPhotoFromSupabase,
    fetchCollection: fetchCollectionRecord,
    saveCollection: saveCollectionToSupabase,
    copyDirectCardLink,
    getClient: () => supabaseClient,
    getFetchState: () => ({ ...supabaseFetchState }),
    isConnected: () => isConnected,
    isInitialized: () => Boolean(supabaseClient)
  };

  window.MIB_SUPABASE = supabaseEngine;
  window.MIB_CLOUD = supabaseEngine;
  window.uploadPhotoToSupabase = uploadPhotoToSupabase;

  function boot() {
    initSupabase();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
