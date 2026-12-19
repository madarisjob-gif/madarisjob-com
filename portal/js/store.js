/* Data layer: Supabase with a graceful localStorage fallback. */
(function (w) {
  'use strict';
  var KEY_JOBS = 'madaris_jobs_v1';
  var KEY_CV = 'madaris_candidates_v1';
  var KEY_VISIT = 'madaris_visitor_logs_v1';

  var SAMPLE_JOBS = [
    { id: 'demo-j1', title: 'استادِ شعبہ حفظِ قرآن (مع تجوید)', title_ar: 'مدرس تحفيظ القرآن (مع التجويد)', title_en: 'Hifz-ul-Quran Teacher (with Tajweed)', org: 'مدرسہ عربیہ مفتاح العلوم', org_ar: 'مدرسة عربية مفتاح العلوم', org_en: 'Madrasa Arabia Miftah-ul-Uloom', department: 'hifz', country: 'IN', city: 'دیوبند', city_ar: 'ديوبند', city_en: 'Deoband', salary: '₹15,000 - ₹18,000', facilities: ['lodging', 'food'], phone: '919837011223', description: 'حافظِ قرآن، مکمل تجوید و قرأت، کم از کم 3 سالہ تجربہ۔', description_ar: 'حافظ قرآن، إتقان التجويد والقراءات، خبرة لا تقل عن ٣ سنوات.', description_en: 'Hafiz-e-Quran with full Tajweed & Qiraat, minimum 3 years experience.', status: 'active', created_at: new Date(Date.now() - 86400000 * 2).toISOString(), image_url: '' },
    { id: 'demo-j2', title: 'معلمِ ناظرہ و تجوید', title_ar: 'معلّم النظرة والتجويد', title_en: 'Nazra & Tajweed Teacher', org: 'جامعہ اسلامیہ فیض عام', org_ar: 'جامعة إسلامية فيض عام', org_en: 'Jamia Islamia Faiz-e-Aam', department: 'nazra', country: 'IN', city: 'ماؤ ناتھ بھنجن', city_ar: 'ماو', city_en: 'Mau', salary: '₹12,000 - ₹16,000', facilities: ['food'], phone: '919837011224', description: 'ناظرہ و تجوید پڑھانے کا تجربہ مطلوب۔', description_ar: 'مطلوب خبرة في تعليم النظرة والتجويد.', description_en: 'Experience in teaching Nazra and Tajweed required.', status: 'active', created_at: new Date(Date.now() - 86400000 * 4).toISOString(), image_url: '' },
    { id: 'demo-j3', title: 'عالمِ دین / مدرسِ درسِ نظامی', title_ar: 'عالم دين / مدرس الدرس النظامي', title_en: 'Aalim / Dars-e-Nizami Teacher', org: 'مدرسہ دارالعلوم حسینیہ', org_ar: 'مدرسة دار العلوم الحسينية', org_en: 'Madrasa Darul Uloom Husainia', department: 'aalim', country: 'NP', city: 'روتاہٹ', city_ar: 'روتاهات', city_en: 'Rautahat', salary: 'NPR 20,000 - 25,000', facilities: ['lodging', 'food'], phone: '977981422334', description: 'درسِ نظامی کے کتب پڑھانے کے لیے عالمِ دین۔', description_ar: 'عالم دين لتدريس كتب الدرس النظامي.', description_en: 'Aalim required to teach Dars-e-Nizami curriculum.', status: 'active', created_at: new Date(Date.now() - 86400000 * 1).toISOString(), image_url: '' },
    { id: 'demo-j4', title: 'امام و خطیب (جمعہ و مکتب)', title_ar: 'إمام وخطيب (الجمعة والمكتب)', title_en: 'Imam & Khateeb (Jumuah & Maktab)', org: 'جامع المدینہ، سونابات', org_ar: 'جامع المدينة، سونابات', org_en: 'Jame-ul-Madina, Sonabat', department: 'imam', country: 'NP', city: 'کھٹمنڈو', city_ar: 'كاتماندو', city_en: 'Kathmandu', salary: 'NPR 24,000 - 30,000', facilities: ['lodging'], phone: '977981422335', description: 'نمازِ جماعت، خطبۂ جمعہ اور مکتب کی نگرانی۔', description_ar: 'إمامة الجماعة وخطبة الجمعة والإشراف على المكتب.', description_en: 'Lead prayers, deliver Jumuah khutbah and supervise maktab.', status: 'active', created_at: new Date(Date.now() - 86400000 * 6).toISOString(), image_url: '' }
  ];

  var SAMPLE_CV = [
    { id: 'demo-c1', name: 'قاری عبد الرحمن', name_ar: 'القارئ عبد الرحمن', name_en: 'Qari Abdul Rahman', department: 'hifz', city: 'سہارنپور', city_ar: 'سهارنبور', city_en: 'Saharanpur', country: 'IN', degree: 'حافظِ قرآن، سندِ تجوید', degree_ar: 'حافظ قرآن، سند التجويد', degree_en: 'Hafiz-e-Quran, Tajweed certification', experience: '4 سال', experience_ar: '٤ سنوات', experience_en: '4 years', desired_salary: '₹16,000', phone: '919837011225', bio: 'حفظ و ناظرہ دونوں پڑھانے کا تجربہ۔', bio_ar: 'خبرة في تعليم التحفيظ والنظرة.', bio_en: 'Experience teaching both Hifz and Nazra.', status: 'active', created_at: new Date(Date.now() - 86400000 * 3).toISOString(), image_url: '' },
    { id: 'demo-c2', name: 'مولانا سردار احمد', name_ar: 'مولانا سردار أحمد', name_en: 'Maulana Sardar Ahmad', department: 'imam', city: 'کھٹمنڈو', city_ar: 'كاتماندو', city_en: 'Kathmandu', country: 'NP', degree: 'فضلت', degree_ar: 'فضيلة', degree_en: 'Fazilat', experience: '6 سال', experience_ar: '٦ سنوات', experience_en: '6 years', desired_salary: 'NPR 25,000', phone: '977981422336', bio: 'امامت، خطابت اور مکتب کی تدریس۔', bio_ar: 'الإمامة والخطابة وتدريس المكتب.', bio_en: 'Imamat, khutbah and maktab teaching.', status: 'active', created_at: new Date(Date.now() - 86400000 * 5).toISOString(), image_url: '' }
  ];

  function localGet(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) { localStorage.setItem(key, JSON.stringify(fallback)); return JSON.parse(JSON.stringify(fallback)); }
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : JSON.parse(JSON.stringify(fallback));
    } catch (e) { return JSON.parse(JSON.stringify(fallback)); }
  }

  function localSet(key, list) {
    try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) {}
  }

  function normalize(row) {
    if (!row) return row;
    var r = Object.assign({}, row);
    if (typeof r.facilities === 'string') { try { r.facilities = JSON.parse(r.facilities); } catch (e) { r.facilities = []; } }
    if (!Array.isArray(r.facilities)) r.facilities = [];
    return r;
  }

  async function list(table, localKey, fallback) {
    if (w.DB && w.DB.available()) {
      try {
        var rows = await w.DB.list(table, { select: '*', order: 'created_at.desc', limit: 200 });
        if (Array.isArray(rows)) {
          var clean = rows.map(normalize);
          localSet(localKey, clean);
          return clean;
        }
      } catch (e) {}
    }
    return localGet(localKey, fallback).map(normalize);
  }

  async function insert(table, row, localKey, fallback) {
    var saved = Object.assign({}, row);
    if (w.DB && w.DB.available()) {
      try {
        var out = await w.DB.insert(table, saved);
        var created = Array.isArray(out) && out[0] ? normalize(out[0]) : saved;
        var cur = localGet(localKey, fallback);
        if (!created.id) created.id = 'local-' + Date.now();
        localSet(localKey, [created].concat(cur));
        return created;
      } catch (e) {}
    }
    saved.id = saved.id || 'local-' + Date.now();
    var local = localGet(localKey, fallback);
    localSet(localKey, [saved].concat(local));
    return saved;
  }

  async function update(table, id, patch, localKey, fallback) {
    if (w.DB && w.DB.available() && String(id).indexOf('demo-') !== 0 && String(id).indexOf('local-') !== 0) {
      try { await w.DB.update(table, id, patch); } catch (e) {}
    }
    var cur = localGet(localKey, fallback).map(function (r) {
      return r.id === id ? Object.assign({}, r, patch) : r;
    });
    localSet(localKey, cur);
    return cur;
  }

  async function remove(table, id, localKey, fallback) {
    if (w.DB && w.DB.available() && String(id).indexOf('demo-') !== 0 && String(id).indexOf('local-') !== 0) {
      try { await w.DB.remove(table, id); } catch (e) {}
    }
    var cur = localGet(localKey, fallback).filter(function (r) { return r.id !== id; });
    localSet(localKey, cur);
    return cur;
  }

  function deviceInfo() {
    var ua = navigator.userAgent || '';
    return {
      device: /tablet|ipad/i.test(ua) ? 'Tablet' : (/mobile|android|iphone/i.test(ua) ? 'Mobile' : 'Desktop'),
      os: /android/i.test(ua) ? 'Android' : (/iphone|ipad/i.test(ua) ? 'iOS' : (/windows/i.test(ua) ? 'Windows' : (/mac/i.test(ua) ? 'macOS' : 'Linux')))
    };
  }

  async function logVisit() {
    var key = w.PORTAL_CONFIG.visitorKey;
    try { if (sessionStorage.getItem(key)) return; } catch (e) {}
    var meta = deviceInfo();
    var row = {
      created_at: new Date().toISOString(),
      country: '', city: '', region: '',
      device: meta.device, os: meta.os,
      path: location.pathname, lang: w.I18N ? w.I18N.getLang() : 'ur'
    };
    try {
      var res = await fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout ? AbortSignal.timeout(3500) : undefined });
      if (res.ok) {
        var geo = await res.json();
        row.country = geo.country_name || '';
        row.city = geo.city || '';
        row.region = geo.region || '';
      }
    } catch (e) {}
    if (w.DB && w.DB.available()) {
      try { await w.DB.insert('visitor_logs', row); } catch (e) {}
    }
    var logs = localGet(KEY_VISIT, []);
    localSet(KEY_VISIT, [row].concat(logs).slice(0, 80));
    try { sessionStorage.setItem(key, '1'); } catch (e) {}
  }

  w.Store = {
    jobs: function () { return list('jobs', KEY_JOBS, SAMPLE_JOBS); },
    candidates: function () { return list('candidates', KEY_CV, SAMPLE_CV); },
    visitors: function () { return list('visitor_logs', KEY_VISIT, []); },
    addJob: function (row) { return insert('jobs', row, KEY_JOBS, SAMPLE_JOBS); },
    updateJob: function (id, patch) { return update('jobs', id, patch, KEY_JOBS, SAMPLE_JOBS); },
    deleteJob: function (id) { return remove('jobs', id, KEY_JOBS, SAMPLE_JOBS); },
    addCandidate: function (row) { return insert('candidates', row, KEY_CV, SAMPLE_CV); },
    updateCandidate: function (id, patch) { return update('candidates', id, patch, KEY_CV, SAMPLE_CV); },
    deleteCandidate: function (id) { return remove('candidates', id, KEY_CV, SAMPLE_CV); },
    logVisit: logVisit
  };
})(window);
