/**
 * ==============================================================================
 * MADRASA ISLAMIA BASATPUR - LIVE VISITOR COUNTER & ANALYTICS ENGINE
 * ==============================================================================
 * Privacy-first, zero-PII visitor & live session tracking persisted cleanly in
 * Supabase `site_collections` ('visitorAnalytics') with Realtime WP-Admin updates.
 * ==============================================================================
 */
(function (window) {
  'use strict';

  const STORAGE_KEY = 'visitorAnalytics';
  const LOCAL_CACHE_KEY = 'mib_visitor_analytics';
  const SID_STORAGE_KEY = 'mib_visit_sid';
  const COUNTED_STORAGE_KEY = 'mib_visit_counted';
  const VIEW_COUNTED_KEY = 'mib_page_view_counted';
  const ACTIVE_TTL_MS = 3 * 60 * 1000; // 3 minutes window for Live Active Now
  const HEARTBEAT_MS = 45 * 1000;      // 45s visibility-gated heartbeat
  const MAX_RECENT_VISITS = 35;
  const MAX_DAILY_DAYS = 45;

  let heartbeatTimer = null;
  let bootDone = false;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isBotAgent() {
    const ua = String(navigator.userAgent || '').toLowerCase();
    return /googlebot|bingbot|yandexbot|baiduspider|duckduckbot|slurp|facebot|ia_archiver/.test(ua);
  }

  function getMadrasaDateKey(dateObj = new Date()) {
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kathmandu',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(dateObj);
    } catch (e) {
      return dateObj.toISOString().slice(0, 10);
    }
  }

  function getSessionId() {
    try {
      let sid = sessionStorage.getItem(SID_STORAGE_KEY);
      if (!sid) {
        sid = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
          ? 'v_' + crypto.randomUUID().slice(0, 12)
          : 'v_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        sessionStorage.setItem(SID_STORAGE_KEY, sid);
      }
      return sid;
    } catch (e) {
      return 'v_' + Date.now().toString(36);
    }
  }

  function mapTimezoneToRegion(tz) {
    const map = {
      'Asia/Kathmandu': 'نیپال (Nepal)',
      'Asia/Katmandu': 'نیپال (Nepal)',
      'Asia/Kolkata': 'بھارت (India)',
      'Asia/Calcutta': 'بھارت (India)',
      'Asia/Riyadh': 'سعودی عرب (KSA)',
      'Asia/Dubai': 'متحدہ عرب امارات (UAE)',
      'Asia/Qatar': 'قطر (Qatar)',
      'Asia/Kuwait': 'کویت (Kuwait)',
      'Asia/Muscat': 'عمان (Oman)',
      'Asia/Bahrain': 'بحرین (Bahrain)',
      'Asia/Karachi': 'پاکستان (Pakistan)',
      'Asia/Dhaka': 'بنگلہ دیش (Bangladesh)',
      'Europe/London': 'برطانیہ (UK)',
      'Asia/Singapore': 'سنگاپور (SG)',
      'Asia/Kuala_Lumpur': 'ملائیشیا (MY)'
    };
    if (map[tz]) return map[tz];
    if (tz.startsWith('America/')) return 'امریکہ / کینیڈا';
    if (tz.startsWith('Europe/')) return 'یورپ (Europe)';
    if (tz.startsWith('Australia/')) return 'آسٹریلیا (AU)';
    if (tz.startsWith('Asia/')) return 'ایشیا (دیگر)';
    return tz || 'نامعلوم (Unknown)';
  }

  function detectVisitorContext(overrideLang) {
    const ua = navigator.userAgent || '';
    const isTablet = /iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua));
    const isMobile = !isTablet && /Mobi|Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const device = isTablet ? 'Tablet' : (isMobile ? 'Mobile' : 'Desktop');

    let os = 'Other';
    if (/Android/i.test(ua)) os = 'Android';
    else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
    else if (/Windows/i.test(ua)) os = 'Windows';
    else if (/Macintosh|Mac OS/i.test(ua)) os = 'macOS';
    else if (/Linux/i.test(ua)) os = 'Linux';

    let tz = 'Asia/Kathmandu';
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz;
    } catch (e) {}
    const region = mapTimezoneToRegion(tz);

    const urlParams = new URLSearchParams(window.location.search || '');
    const utm = String(urlParams.get('utm_source') || '').toLowerCase();
    const ref = String(document.referrer || '').toLowerCase();
    let source = 'براہِ راست / واٹس ایپ لنک (Direct)';
    if (urlParams.has('verify') || urlParams.has('v')) {
      source = 'QR کارڈ تصدیق (QR Scan)';
    } else if (utm.includes('whatsapp') || ref.includes('whatsapp') || ref.includes('wa.me')) {
      source = 'واٹس ایپ (WhatsApp)';
    } else if (utm.includes('youtube') || ref.includes('youtube.') || ref.includes('youtu.be')) {
      source = 'یوٹیوب (YouTube)';
    } else if (utm.includes('google') || ref.includes('google.')) {
      source = 'گوگل سرچ (Google)';
    } else if (utm.includes('facebook') || ref.includes('facebook.') || ref.includes('fb.com')) {
      source = 'فیس بک (Facebook)';
    } else if (ref && !ref.includes('madrasabasatpur.com') && !ref.includes('madrasa-basatpur') && !ref.includes('surge.sh')) {
      try {
        const host = new URL(document.referrer).hostname.replace(/^www\./, '');
        if (host) source = host;
      } catch (e) {}
    }

    const path = String(window.location.pathname || '/').toLowerCase();
    let page = 'ہوم پیج (Home)';
    if (path.includes('student-id-card')) {
      page = 'آئی ڈی کارڈ اسٹوڈیو';
    } else if (urlParams.has('verify') || urlParams.has('v')) {
      page = 'QR کارڈ تصدیق';
    }

    let lang = overrideLang || '';
    if (!lang) {
      try {
        lang = urlParams.get('lang') || sessionStorage.getItem('mib_lang') || document.documentElement.lang || 'ur';
      } catch (e) {
        lang = document.documentElement.lang || 'ur';
      }
    }
    if (!['ur', 'hi', 'en', 'ne'].includes(lang)) lang = 'ur';

    return { device, os, tz, region, source, page, lang };
  }

  function getEmptyAnalyticsState() {
    return {
      totalVisits: 0,
      totalPageViews: 0,
      daily: {},
      devices: { Mobile: 0, Desktop: 0, Tablet: 0 },
      os: {},
      languages: { ur: 0, hi: 0, en: 0, ne: 0 },
      sources: {},
      regions: {},
      pages: {},
      activeSessions: {},
      recentVisits: [],
      updatedAt: new Date().toISOString()
    };
  }

  function normalizeAnalyticsState(raw) {
    const base = getEmptyAnalyticsState();
    if (!raw || typeof raw !== 'object') return base;
    return {
      totalVisits: Number(raw.totalVisits) || 0,
      totalPageViews: Number(raw.totalPageViews) || 0,
      daily: raw.daily && typeof raw.daily === 'object' ? { ...raw.daily } : {},
      devices: { ...base.devices, ...(raw.devices || {}) },
      os: raw.os && typeof raw.os === 'object' ? { ...raw.os } : {},
      languages: { ...base.languages, ...(raw.languages || {}) },
      sources: raw.sources && typeof raw.sources === 'object' ? { ...raw.sources } : {},
      regions: raw.regions && typeof raw.regions === 'object' ? { ...raw.regions } : {},
      pages: raw.pages && typeof raw.pages === 'object' ? { ...raw.pages } : {},
      activeSessions: raw.activeSessions && typeof raw.activeSessions === 'object' ? { ...raw.activeSessions } : {},
      recentVisits: Array.isArray(raw.recentVisits) ? [...raw.recentVisits] : [],
      updatedAt: raw.updatedAt || base.updatedAt
    };
  }

  function pruneOldDailyBuckets(daily) {
    const keys = Object.keys(daily).sort();
    if (keys.length <= MAX_DAILY_DAYS) return daily;
    const trimmed = {};
    keys.slice(keys.length - MAX_DAILY_DAYS).forEach((k) => {
      trimmed[k] = daily[k];
    });
    return trimmed;
  }

  function pruneActiveSessions(activeSessions, nowMs) {
    const next = {};
    Object.keys(activeSessions || {}).forEach((sid) => {
      const s = activeSessions[sid];
      if (s && typeof s.lastSeen === 'number' && (nowMs - s.lastSeen) <= ACTIVE_TTL_MS) {
        next[sid] = s;
      }
    });
    return next;
  }

  function incBucket(map, key) {
    const k = String(key || 'Other');
    map[k] = (Number(map[k]) || 0) + 1;
  }

  function mergeSessionTelemetry(currentRaw, ctx, sid, opts = {}) {
    const state = normalizeAnalyticsState(currentRaw);
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const todayKey = getMadrasaDateKey(new Date(nowMs));

    if (!state.daily[todayKey]) {
      state.daily[todayKey] = { visits: 0, views: 0 };
    }

    if (opts.countVisit) {
      state.totalVisits += 1;
      state.daily[todayKey].visits = (Number(state.daily[todayKey].visits) || 0) + 1;
      incBucket(state.devices, ctx.device);
      incBucket(state.os, ctx.os);
      incBucket(state.languages, ctx.lang);
      incBucket(state.sources, ctx.source);
      incBucket(state.regions, ctx.region);
    }

    if (opts.countPageView) {
      state.totalPageViews += 1;
      state.daily[todayKey].views = (Number(state.daily[todayKey].views) || 0) + 1;
      incBucket(state.pages, ctx.page);
    }

    if (opts.langSwitch && !opts.countVisit) {
      incBucket(state.languages, ctx.lang);
    }

    state.daily = pruneOldDailyBuckets(state.daily);
    state.activeSessions = pruneActiveSessions(state.activeSessions, nowMs);
    state.activeSessions[sid] = {
      lastSeen: nowMs,
      lang: ctx.lang,
      device: ctx.device,
      os: ctx.os,
      region: ctx.region,
      page: ctx.page
    };

    const existingIdx = state.recentVisits.findIndex((r) => r && r.id === sid);
    const visitEntry = {
      id: sid,
      time: existingIdx !== -1 ? state.recentVisits[existingIdx].time : nowIso,
      lastSeen: nowMs,
      region: ctx.region,
      tz: ctx.tz,
      device: ctx.device,
      os: ctx.os,
      lang: ctx.lang,
      source: ctx.source,
      page: ctx.page
    };

    if (existingIdx !== -1) {
      state.recentVisits[existingIdx] = visitEntry;
    } else if (opts.countVisit || opts.countPageView) {
      state.recentVisits.unshift(visitEntry);
      if (state.recentVisits.length > MAX_RECENT_VISITS) {
        state.recentVisits = state.recentVisits.slice(0, MAX_RECENT_VISITS);
      }
    }

    state.updatedAt = nowIso;
    return state;
  }

  function loadCachedAnalytics() {
    if (window.visitorAnalyticsDB && typeof window.visitorAnalyticsDB === 'object') {
      return normalizeAnalyticsState(window.visitorAnalyticsDB);
    }
    try {
      const raw = localStorage.getItem(LOCAL_CACHE_KEY);
      if (raw) return normalizeAnalyticsState(JSON.parse(raw));
    } catch (e) {}
    return getEmptyAnalyticsState();
  }

  function saveLocalAnalytics(state) {
    window.visitorAnalyticsDB = state;
    try {
      localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(state));
    } catch (e) {}
  }

  async function syncSessionUpdate(opts = {}) {
    if (isBotAgent()) return null;
    const cloud = window.MIB_SUPABASE;
    if (!cloud || typeof cloud.isInitialized !== 'function' || !cloud.isInitialized()) return null;

    const sid = getSessionId();
    const ctx = detectVisitorContext(opts.lang);

    try {
      let currentCloud = null;
      if (typeof cloud.fetchCollection === 'function') {
        currentCloud = await cloud.fetchCollection(STORAGE_KEY);
      }
      const base = currentCloud || loadCachedAnalytics();
      const updated = mergeSessionTelemetry(base, ctx, sid, opts);
      saveLocalAnalytics(updated);

      if (typeof cloud.saveCollection === 'function') {
        await cloud.saveCollection(STORAGE_KEY, updated, { allowEmpty: true });
      }

      if (opts.countVisit) {
        try { sessionStorage.setItem(COUNTED_STORAGE_KEY, '1'); } catch (e) {}
      }
      if (opts.countPageView) {
        try { sessionStorage.setItem(VIEW_COUNTED_KEY, window.location.pathname + window.location.search); } catch (e) {}
      }

      renderVisitorAnalyticsUI(updated);
      return updated;
    } catch (err) {
      console.warn('[VisitorAnalytics] Sync skipped:', err?.message || err);
      return null;
    }
  }

  function renderProgressRows(containerEl, countsMap, totalBase, barColorClass) {
    if (!containerEl) return;
    const entries = Object.entries(countsMap || {})
      .filter(([, v]) => Number(v) > 0)
      .sort((a, b) => Number(b[1]) - Number(a[1]));

    if (entries.length === 0) {
      containerEl.innerHTML = '<div class="text-xs text-[#8c8f94] py-2 font-urdu">ابھی کوئی ریکارڈ موجود نہیں۔</div>';
      return;
    }

    const denom = Math.max(totalBase || 0, entries.reduce((s, [, v]) => s + Number(v), 0), 1);
    containerEl.innerHTML = entries.slice(0, 6).map(([label, val]) => {
      const n = Number(val) || 0;
      const pct = Math.min(100, Math.round((n / denom) * 100));
      return `
        <div class="space-y-1">
          <div class="flex items-center justify-between text-xs gap-2">
            <span class="text-[#f0f0f1] font-medium truncate font-urdu">${escapeHtml(label)}</span>
            <span class="font-mono text-[11px] text-[#c3c4c7] shrink-0">${n} <span class="text-[#8c8f94]">(${pct}%)</span></span>
          </div>
          <div class="h-1.5 rounded-full bg-[#1e2428] overflow-hidden border border-[#3c434a]/50">
            <div class="h-full rounded-full ${barColorClass}" style="width: ${pct}%;"></div>
          </div>
        </div>
      `;
    }).join('');
  }

  function formatRelativeTimeUrdu(isoOrMs) {
    const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs || '');
    if (!ms || Number.isNaN(ms)) return 'ابھی';
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) return 'ابھی چند سیکنڈ قبل';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin} منٹ قبل`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} گھنٹے قبل`;
    try {
      return new Date(ms).toLocaleDateString('ur-PK', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return new Date(ms).toLocaleTimeString();
    }
  }

  function renderVisitorAnalyticsUI(inputState) {
    const state = normalizeAnalyticsState(inputState || loadCachedAnalytics());
    const nowMs = Date.now();
    const activeMap = pruneActiveSessions(state.activeSessions, nowMs);
    const liveCount = Object.keys(activeMap).length;

    const todayKey = getMadrasaDateKey(new Date(nowMs));
    const yesterdayKey = getMadrasaDateKey(new Date(nowMs - 86400000));
    const todayStats = state.daily[todayKey] || { visits: 0, views: 0 };
    const yesterdayStats = state.daily[yesterdayKey] || { visits: 0, views: 0 };

    // Last 7 days rollup
    const last7Days = [];
    let weekVisits = 0;
    let weekViews = 0;
    for (let d = 6; d >= 0; d--) {
      const dt = new Date(nowMs - d * 86400000);
      const key = getMadrasaDateKey(dt);
      const item = state.daily[key] || { visits: 0, views: 0 };
      const vCount = Number(item.visits) || 0;
      const pCount = Number(item.views) || 0;
      weekVisits += vCount;
      weekViews += pCount;
      last7Days.push({
        key,
        shortLabel: key.slice(5),
        visits: vCount,
        views: pCount,
        isToday: d === 0
      });
    }

    // 1. Sidebar live badge
    const navBadge = document.getElementById('adminLiveVisitorsBadge');
    if (navBadge) navBadge.textContent = liveCount;

    // 2. WP Dashboard top summary bar (#wpDashboardVisitorsStrip)
    const dashStrip = document.getElementById('wpDashboardVisitorsStrip');
    if (dashStrip) {
      dashStrip.innerHTML = `
        <div class="p-3 rounded bg-[#1e2428] border border-[#00a32a]/50 flex items-center justify-between gap-2">
          <div>
            <div class="text-[11px] text-[#c3c4c7] font-urdu flex items-center gap-1.5">
              <span class="w-2 h-2 rounded-full bg-[#00a32a] animate-pulse"></span>
              <span>لائیو اس وقت</span>
            </div>
            <div class="font-mono text-lg font-bold text-[#68de7c]">${liveCount}</div>
          </div>
          <i class="fa-solid fa-signal text-[#68de7c]/80 text-base"></i>
        </div>
        <div class="p-3 rounded bg-[#1e2428] border border-[#3c434a] flex items-center justify-between gap-2">
          <div>
            <div class="text-[11px] text-[#c3c4c7] font-urdu">آج کے وزٹرز</div>
            <div class="font-mono text-lg font-bold text-[#72aee6]">${Number(todayStats.visits) || 0} <span class="text-[10px] font-normal text-[#8c8f94]">(${Number(todayStats.views) || 0} صفحات)</span></div>
          </div>
          <i class="fa-solid fa-calendar-day text-[#72aee6]/80 text-base"></i>
        </div>
        <div class="p-3 rounded bg-[#1e2428] border border-[#3c434a] flex items-center justify-between gap-2">
          <div>
            <div class="text-[11px] text-[#c3c4c7] font-urdu">گزشتہ 7 دن</div>
            <div class="font-mono text-lg font-bold text-[#f0b849]">${weekVisits}</div>
          </div>
          <i class="fa-solid fa-chart-line text-[#f0b849]/80 text-base"></i>
        </div>
        <div class="p-3 rounded bg-[#1e2428] border border-[#3c434a] flex items-center justify-between gap-2">
          <div>
            <div class="text-[11px] text-[#c3c4c7] font-urdu">کل وزٹرز (All-Time)</div>
            <div class="font-mono text-lg font-bold text-[#f0f0f1]">${state.totalVisits}</div>
          </div>
          <i class="fa-solid fa-earth-asia text-[#f0f0f1]/70 text-base"></i>
        </div>
      `;
    }

    // 3. Detailed Visitors Tab (#adminTabVisitors)
    const kpiGrid = document.getElementById('visitorsKpiGrid');
    if (kpiGrid) {
      kpiGrid.innerHTML = `
        <div class="p-4 rounded-lg bg-[#1e2428] border border-[#00a32a]/60 shadow-sm">
          <div class="flex items-center justify-between text-xs text-[#68de7c] mb-1">
            <span class="font-urdu font-bold">اس وقت لائیو موجود</span>
            <span class="w-2.5 h-2.5 rounded-full bg-[#00a32a] animate-ping"></span>
          </div>
          <div class="text-2xl font-mono font-bold text-white">${liveCount}</div>
          <div class="text-[10px] text-[#8c8f94] mt-1 font-urdu">آخری 3 منٹ میں فعال</div>
        </div>
        <div class="p-4 rounded-lg bg-[#1e2428] border border-[#3c434a]">
          <div class="text-xs text-[#72aee6] font-urdu font-bold mb-1">آج کے وزٹرز (Today)</div>
          <div class="text-2xl font-mono font-bold text-white">${Number(todayStats.visits) || 0}</div>
          <div class="text-[10px] text-[#8c8f94] mt-1 font-mono">${Number(todayStats.views) || 0} Page Views</div>
        </div>
        <div class="p-4 rounded-lg bg-[#1e2428] border border-[#3c434a]">
          <div class="text-xs text-[#c3c4c7] font-urdu font-bold mb-1">کل کے وزٹرز (Yesterday)</div>
          <div class="text-2xl font-mono font-bold text-white">${Number(yesterdayStats.visits) || 0}</div>
          <div class="text-[10px] text-[#8c8f94] mt-1 font-mono">${Number(yesterdayStats.views) || 0} Page Views</div>
        </div>
        <div class="p-4 rounded-lg bg-[#1e2428] border border-[#3c434a]">
          <div class="text-xs text-[#f0b849] font-urdu font-bold mb-1">گزشتہ 7 دن</div>
          <div class="text-2xl font-mono font-bold text-white">${weekVisits}</div>
          <div class="text-[10px] text-[#8c8f94] mt-1 font-mono">${weekViews} Page Views</div>
        </div>
        <div class="p-4 rounded-lg bg-[#1e2428] border border-[#3c434a]">
          <div class="text-xs text-[#c3c4c7] font-urdu font-bold mb-1">کل وزٹرز (All Time)</div>
          <div class="text-2xl font-mono font-bold text-white">${state.totalVisits}</div>
          <div class="text-[10px] text-[#8c8f94] mt-1 font-mono">${state.totalPageViews} Total Views</div>
        </div>
      `;
    }

    // Daily bar chart
    const chartEl = document.getElementById('visitorsDailyChart');
    if (chartEl) {
      const maxDayVisits = Math.max(1, ...last7Days.map((x) => x.visits));
      chartEl.innerHTML = last7Days.map((day) => {
        const barH = Math.max(8, Math.round((day.visits / maxDayVisits) * 100));
        return `
          <div class="flex-1 flex flex-col items-center justify-end gap-1.5 min-w-0">
            <span class="text-[11px] font-mono font-bold ${day.isToday ? 'text-[#68de7c]' : 'text-[#f0f0f1]'}">${day.visits}</span>
            <div class="w-full max-w-[38px] h-28 bg-[#1e2428] rounded-t border border-[#3c434a]/70 flex items-end overflow-hidden p-0.5">
              <div class="w-full rounded-t transition-all duration-500 ${day.isToday ? 'bg-[#00a32a]' : 'bg-[#2271b1]'}" style="height: ${barH}%;"></div>
            </div>
            <span class="text-[10px] font-mono ${day.isToday ? 'text-[#68de7c] font-bold' : 'text-[#8c8f94]'}">${day.isToday ? 'آج' : day.shortLabel}</span>
          </div>
        `;
      }).join('');
    }

    // Breakdown boxes
    const langLabels = {};
    const langNameMap = { ur: 'اردو (Urdu)', hi: 'ہندی (Hindi)', en: 'انگریزی (English)', ne: 'نیپالی (Nepali)' };
    Object.keys(state.languages || {}).forEach((code) => {
      if (state.languages[code] > 0) langLabels[langNameMap[code] || code] = state.languages[code];
    });

    const devMap = {};
    Object.keys(state.devices || {}).forEach((d) => {
      const lbl = d === 'Mobile' ? 'موبائل (Mobile)' : (d === 'Tablet' ? 'ٹیبلٹ (Tablet)' : 'کمپیوٹر / ڈیسک ٹاپ');
      if (state.devices[d] > 0) devMap[lbl] = state.devices[d];
    });
    Object.keys(state.os || {}).forEach((o) => {
      if (state.os[o] > 0) devMap[`OS: ${o}`] = state.os[o];
    });

    renderProgressRows(document.getElementById('visitorsRegionsList'), state.regions, state.totalVisits, 'bg-[#00a32a]');
    renderProgressRows(document.getElementById('visitorsDevicesList'), devMap, state.totalVisits, 'bg-[#72aee6]');
    renderProgressRows(document.getElementById('visitorsLanguagesList'), langLabels, state.totalVisits, 'bg-[#f0b849]');
    renderProgressRows(document.getElementById('visitorsSourcesList'), state.sources, state.totalVisits, 'bg-[#c58af9]');

    // Recent visits table
    const tbody = document.getElementById('visitorsRecentTableBody');
    if (tbody) {
      const visits = state.recentVisits || [];
      if (visits.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="py-6 text-center text-xs text-[#8c8f94] font-urdu">ابھی کوئی وزیٹر لاگ ریکارڈ نہیں ہوا۔</td></tr>';
      } else {
        tbody.innerHTML = visits.slice(0, 25).map((v) => {
          const isLive = Boolean(activeMap[v.id] || (v.lastSeen && (nowMs - v.lastSeen) <= ACTIVE_TTL_MS));
          const langDisp = langNameMap[v.lang] || v.lang || 'ur';
          return `
            <tr class="border-b border-[#3c434a]/60 hover:bg-[#323940]/50 transition">
              <td class="py-2.5 px-3 whitespace-nowrap">
                ${isLive
                  ? '<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#00a32a]/20 text-[#68de7c] border border-[#00a32a]/50 text-[10px] font-bold font-urdu"><span class="w-1.5 h-1.5 rounded-full bg-[#68de7c] animate-pulse"></span> لائیو ابھی</span>'
                  : `<span class="text-[11px] text-[#c3c4c7] font-urdu">${escapeHtml(formatRelativeTimeUrdu(v.lastSeen || v.time))}</span>`}
              </td>
              <td class="py-2.5 px-3 text-xs text-[#f0f0f1] font-urdu">${escapeHtml(v.region || '—')}</td>
              <td class="py-2.5 px-3 text-xs text-[#72aee6] font-sans" dir="ltr">${escapeHtml(v.device || 'Web')} • ${escapeHtml(v.os || '')}</td>
              <td class="py-2.5 px-3 text-xs text-[#f0b849] font-urdu">${escapeHtml(langDisp)}</td>
              <td class="py-2.5 px-3 text-xs text-[#c3c4c7] font-urdu">${escapeHtml(v.source || 'Direct')}</td>
              <td class="py-2.5 px-3 text-xs text-[#f0f0f1] font-urdu">${escapeHtml(v.page || 'ہوم پیج')}</td>
            </tr>
          `;
        }).join('');
      }
    }

    const updatedEl = document.getElementById('visitorsLastUpdatedMeta');
    if (updatedEl) {
      updatedEl.textContent = state.updatedAt
        ? `آخری اپڈیٹ: ${new Date(state.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`
        : '';
    }
  }

  async function refreshVisitorAnalytics(silent = false) {
    const cloud = window.MIB_SUPABASE;
    if (cloud && typeof cloud.fetchCollection === 'function') {
      const fresh = await cloud.fetchCollection(STORAGE_KEY);
      if (fresh) {
        const norm = normalizeAnalyticsState(fresh);
        saveLocalAnalytics(norm);
        renderVisitorAnalyticsUI(norm);
        if (!silent && typeof showToast === 'function') {
          showToast('لائیو وزیٹر رپورٹ اپڈیٹ ہو گئی! 📊');
        }
        return norm;
      }
    }
    const local = loadCachedAnalytics();
    renderVisitorAnalyticsUI(local);
    return local;
  }

  async function resetVisitorAnalyticsStats() {
    if (typeof verifyAdminAuthorization !== 'function' || !verifyAdminAuthorization('وزیٹر اعداد و شمار صاف کرنے')) return;
    if (!confirm('کیا آپ تمام لائیو وزیٹر اعداد و شمار صفر (Reset) کرنا چاہتے ہیں؟')) return;

    const clean = getEmptyAnalyticsState();
    saveLocalAnalytics(clean);
    const cloud = window.MIB_SUPABASE;
    if (cloud && typeof cloud.saveCollection === 'function') {
      await cloud.saveCollection(STORAGE_KEY, clean, { allowEmpty: true });
    }
    renderVisitorAnalyticsUI(clean);
    if (typeof showToast === 'function') showToast('وزیٹر رپورٹ صفر (Reset) کر دی گئی۔');
  }

  function startHeartbeatLoop() {
    if (heartbeatTimer) return;
    heartbeatTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncSessionUpdate({ countVisit: false, countPageView: false });
      }
    }, HEARTBEAT_MS);
  }

  function bootVisitorAnalytics() {
    if (bootDone) return;
    bootDone = true;

    // Render cached state immediately if Admin opens dashboard fast
    renderVisitorAnalyticsUI(loadCachedAnalytics());

    let attempts = 0;
    const tryInit = () => {
      const cloud = window.MIB_SUPABASE;
      if (cloud && typeof cloud.isInitialized === 'function' && cloud.isInitialized()) {
        let alreadyCountedVisit = false;
        let alreadyCountedPage = false;
        const pageKey = window.location.pathname + window.location.search;
        try {
          alreadyCountedVisit = sessionStorage.getItem(COUNTED_STORAGE_KEY) === '1';
          alreadyCountedPage = sessionStorage.getItem(VIEW_COUNTED_KEY) === pageKey;
        } catch (e) {}

        syncSessionUpdate({
          countVisit: !alreadyCountedVisit,
          countPageView: !alreadyCountedPage
        });
        startHeartbeatLoop();
        return;
      }
      attempts += 1;
      if (attempts < 12) {
        setTimeout(tryInit, 500);
      }
    };

    tryInit();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootVisitorAnalytics);
  } else {
    bootVisitorAnalytics();
  }

  window.MIB_ANALYTICS = {
    trackVisit: () => syncSessionUpdate({ countVisit: false, countPageView: true }),
    trackLanguageChange: (lang) => syncSessionUpdate({ countVisit: false, countPageView: false, langSwitch: true, lang }),
    refresh: refreshVisitorAnalytics,
    reset: resetVisitorAnalyticsStats,
    render: renderVisitorAnalyticsUI,
    getState: loadCachedAnalytics
  };
  window.renderVisitorAnalyticsUI = renderVisitorAnalyticsUI;
  window.refreshVisitorAnalytics = refreshVisitorAnalytics;
  window.resetVisitorAnalyticsStats = resetVisitorAnalyticsStats;
})(typeof window !== 'undefined' ? window : globalThis);
