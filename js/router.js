/**
 * Madrasa Islamia Basatpur - Hybrid Multi-Page Router
 * Clean SEO-friendly path URLs on top of the proven single-page portal.
 * - `/`              Home (all sections, original layout)
 * - `/about`         About section only
 * - `/admission`     Admissions section (online form tab)
 * - `/students`      Admissions section (resident students tab)
 * - `/teachers`      Teachers section
 * - `/exam-results`  Examination results section
 * - `/library`       Digital library section
 * - `/islamic-corner` Prayer / Islamic corner section
 * - `/gallery`       Gallery section
 * - `/articles`      Articles section
 * - `/contact`       Contact section
 * - `/id-card`       Served by a Firebase rewrite to student-id-card.html
 * Back/forward (popstate), refresh (Firebase rewrite -> index.html) and
 * in-page anchor navigation (#programs, #donation, ...) are all handled.
 * No existing functionality is removed: this script only shows/hides the
 * already-rendered top-level sections and updates title/meta/canonical.
 */
(function () {
  'use strict';

  var BRAND = ' | مدرسہ اسلامیہ بستپور';
  var HOME_TITLE = 'Madrasa Basatpur | مدرسہ اسلامیہ بستپور، بارا نیپال';
  var HOME_DESC = 'مدرسہ اسلامیہ بستپور بارا نیپال — Hifz-ul-Quran, Nazira, Islamic & modern education. Official portal of Madrasa Basatpur (Basatpur Madrasa), Bara, Nepal.';

  var ROUTES = {
    '/':             { all: true },
    '/about':        { section: 'about',         title: 'تعارف' + BRAND,                    desc: 'مدرسہ اسلامیہ بستپور بارا نیپال کا تعارف، تاریخ، وژن اور مشن — دینی و عصری تعلیم کا معتبر ادارہ۔' },
    '/admission':    { section: 'admissions', tab: 'form',     title: 'آن لائن داخلہ' + BRAND,          desc: 'مدرسہ اسلامیہ بستپور میں آن لائن داخلہ فارم 2026-27 — حفظ، ناظرہ و دینیات میں داخلہ، قواعد و ضوابط کے ساتھ۔' },
    '/students':     { section: 'admissions', tab: 'resident', title: 'طلبہ کی فہرست' + BRAND,          desc: 'مدرسہ اسلامیہ بستپور کے مقیم و مقامی طلبہ کی فہرست، سالانہ ریکارڈ اور فارغینِ حفظ کا آرکائیو۔' },
    '/teachers':     { section: 'teachers',      title: 'اساتذہ کرام' + BRAND,                desc: 'مدرسہ اسلامیہ بستپور کے اساتذہ کرام اور انتظامیہ — صدر المدرسین و مایہ ناز اساتذہ کی تفصیلات۔' },
    '/exam-results': { section: 'exam-results',  title: 'امتحانی نتائج' + BRAND,              desc: 'مدرسہ اسلامیہ بستپور امتحانی رزلٹ و مارک شیٹ پورٹل — رول نمبر درج کر کے نتائج دیکھیں اور رزلٹ کارڈ پرنٹ کریں۔' },
    '/results':      { section: 'exam-results',  title: 'امتحانی نتائج' + BRAND,              desc: 'مدرسہ اسلامیہ بستپور امتحانی رزلٹ و مارک شیٹ پورٹل — رول نمبر درج کر کے نتائج دیکھیں اور رزلٹ کارڈ پرنٹ کریں۔' },
    '/library':      { section: 'library',       title: 'ڈیجیٹل لائبریری' + BRAND,            desc: 'مدرسہ اسلامیہ بستپور ڈیجیٹل لائبریری — فقہ، تجوید، حدیث اور دینیات کی کتب کا آن لائن مطالعہ و ڈاؤن لوڈ۔' },
    '/islamic-corner': { section: 'prayer',      title: 'اسلامی گوشہ و اوقاتِ نماز' + BRAND,   desc: 'اوقاتِ نماز، جنتری اور اسلامی گوشہ — مدرسہ اسلامیہ بستپور مسجد کے روزمرہ اوقاتِ صلاۃ۔' },
    '/gallery':      { section: 'gallery',       title: 'گیلری' + BRAND,                      desc: 'مدرسہ اسلامیہ بستپور کی تصویری گیلری — عمارت، کلاس رومز، اساتذہ اور پروگرامز کی مصدقہ تصاویر و ویڈیوز۔' },
    '/articles':     { section: 'articles',      title: 'مضامین' + BRAND,                     desc: 'علمائے کرام کے علمی و تربیتی مضامین — صدر المدرسین اور اساتذہ کے اصلاحی و فکری نگارشات کا مجموعہ۔' },
    '/contact':      { section: 'contact',       title: 'رابطہ' + BRAND,                      desc: 'مدرسہ اسلامیہ بستپور سے رابطہ — پتہ، فون، واٹس ایپ، ای میل اور دفتر اوقات۔' },
    '/hisab':        { section: 'hisab',         title: 'حساب و مالی ریکارڈ (Hisab)' + BRAND, desc: 'مدرسہ اسلامیہ بستپور بارا نیپال کے ہر ماہ کی آمدنی اور اخراجات کا شفاف عوامی حساب کتاب۔' },
    '/privacy-policy': { section: 'privacy-policy', title: 'پرائیویسی پالیسی' + BRAND,        desc: 'مدرسہ اسلامیہ بستپور ویب سائٹ پرائیویسی پالیسی — جمع شدہ معلومات، استعمال، تحفظ اور آپ کے حقوق۔' },
    '/terms':        { section: 'terms',         title: 'شرائط و ضوابط' + BRAND,              desc: 'مدرسہ اسلامیہ بستپور ویب سائٹ کے استعمال کی شرائط — داخلہ، عطیات، مواد کے حقوق اور شرعی رہنمائی۔' }
  };

  var ANCHOR_ROUTES = {
    '#home': '/',
    '#about': '/about',
    '#teachers': '/teachers',
    '#admissions': '/admission',
    '#articles': '/articles',
    '#library': '/library',
    '#prayer': '/islamic-corner',
    '#exam-results': '/results',
    '#gallery': '/gallery',
    '#hisab': '/hisab',
    '#contact': '/contact'
  };

  function normalizePath(path) {
    if (!path || path === '/') return '/';
    return path.replace(/\/+$/, '') || '/';
  }

  function pageSections() {
    return Array.prototype.slice.call(document.querySelectorAll('main > section[id], body > section[id]'));
  }

  function setRobotsMeta(content) {
    var robotsEl = document.querySelector('meta[name="robots"]');
    if (!robotsEl) {
      robotsEl = document.createElement('meta');
      robotsEl.setAttribute('name', 'robots');
      document.head.appendChild(robotsEl);
    }
    robotsEl.setAttribute('content', content);
  }

  function setMeta(route, path) {
    var titleText = path === '/' ? HOME_TITLE : (route.title || HOME_TITLE);
    var descText = path === '/' ? HOME_DESC : (route.desc || HOME_DESC);
    var canonicalUrl = 'https://madrasabasatpur.com' + (path === '/' ? '/' : path);

    document.title = titleText;
    var descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', descText);
    var canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl) canonicalEl.setAttribute('href', canonicalUrl);

    var ogUrl = document.querySelector('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute('content', canonicalUrl);
    var ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', titleText);
    var ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', descText);
    var twTitle = document.querySelector('meta[name="twitter:title"]');
    if (twTitle) twTitle.setAttribute('content', titleText);
    var twDesc = document.querySelector('meta[name="twitter:description"]');
    if (twDesc) twDesc.setAttribute('content', descText);
    setRobotsMeta('index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
  }

  function markActiveNav(path) {
    document.querySelectorAll('a[href^="/"]').forEach(function (a) {
      var href = (a.getAttribute('href') || '').split('#')[0];
      if (href === path && path !== '/') a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  function closePublicOverlays() {
    var closers = [
      'closeMobileMenu',
      'closeNoticeBoardModal',
      'closeNoticeDetailsModal',
      'closeExamResultModal',
      'closeArticleModal',
      'closeBookModal',
      'closeCourseGuidanceModal',
      'closeIdCardModal',
      'closeAdmissionSlipModal',
      'closeDonationSlipModal',
      'closeKafalatPledgeModal',
      'closeStudentProfileModal',
      'closeStudentProfileSlipModal',
      'closePublicStudentsModal',
      'closeVideoModal',
      'closeHijriAdjustModal'
    ];
    closers.forEach(function (fnName) {
      if (typeof window[fnName] === 'function') {
        try { window[fnName](); } catch (e) {}
      }
    });
  }

  function scrollToTopInstant() {
    try { window.scrollTo({ top: 0, left: 0, behavior: 'auto' }); }
    catch (e) { window.scrollTo(0, 0); }
    if (document.documentElement) document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
  }

  function applyRoute(rawPath, opts) {
    var options = opts || {};
    var path = normalizePath(rawPath);
    var route = ROUTES[path];
    if (!route) {
      // Unknown path -> custom 404 view (all other sections hidden).
      pageSections().forEach(function (sec) {
        sec.style.display = sec.id === 'page-404' ? '' : 'none';
      });
      document.title = 'صفحہ نہیں ملا' + BRAND;
      var desc404 = document.querySelector('meta[name="description"]');
      if (desc404) desc404.setAttribute('content', 'یہ صفحہ موجود نہیں — مدرسہ اسلامیہ بستپور ویب سائٹ پر صحیح صفحہ منتخب کریں۔');
      var canon404 = document.querySelector('link[rel="canonical"]');
      if (canon404) canon404.setAttribute('href', 'https://madrasabasatpur.com' + path);
      setRobotsMeta('noindex, nofollow');
      markActiveNav(path);
      if (!options.keepScroll) scrollToTopInstant();
      return;
    }
    var isHome = !!route.all;
    pageSections().forEach(function (sec) {
      sec.style.display = (sec.id !== 'page-404' && (isHome || sec.id === route.section)) ? '' : 'none';
    });
    setMeta(route, path);
    markActiveNav(path);

    var tab = options.tab || route.tab;
    if (tab && typeof window.switchAdmissionTab === 'function') {
      setTimeout(function () {
        try { window.switchAdmissionTab(tab); } catch (e) { console.warn('[Router] Tab switch skipped:', e?.message || e); }
      }, 0);
    }

    if (!options.keepScroll) {
      if (isHome && options.followHash && window.location.hash) {
        var target = document.getElementById(window.location.hash.slice(1));
        if (target) { setTimeout(function () { target.scrollIntoView(); }, 60); }
        else { scrollToTopInstant(); }
      } else {
        scrollToTopInstant();
        if (typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(scrollToTopInstant);
        }
      }
    }
    closePublicOverlays();
  }

  function goHome() {
    if (normalizePath(window.location.pathname) !== '/' || window.location.hash) {
      window.history.pushState({}, '', '/');
    }
    applyRoute('/', { keepScroll: false, followHash: false });
  }

  function navigate(path, tab) {
    var clean = normalizePath(path);
    if (clean === '/' && !tab) {
      goHome();
      return;
    }
    var curClean = normalizePath(window.location.pathname);
    if (curClean !== clean || (!tab && window.location.hash)) {
      window.history.pushState({}, '', clean);
    }
    applyRoute(clean, { tab: tab, keepScroll: false, followHash: false });
  }

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || a.target === '_blank') return;
    var href = (a.getAttribute('href') || '').trim();
    if (!href) return;

    if (href === '/' || href === './' || href === 'index.html' || href === '/#home' || href === '#home') {
      e.preventDefault();
      goHome();
      return;
    }

    if (href.charAt(0) === '#') {
      var onclickAttr = a.getAttribute('onclick') || '';
      var tabMatch = onclickAttr.match(/switchAdmissionTab\('([^']+)'\)/);
      var tab = tabMatch ? tabMatch[1] : null;
      if (ANCHOR_ROUTES[href]) {
        e.preventDefault();
        var dest = ANCHOR_ROUTES[href];
        if (tab && tab !== 'form') dest = '/students';
        navigate(dest, tab);
        return;
      }
      // Unmapped anchors (programs, kafalat, donation, yearly box...)
      if (normalizePath(window.location.pathname) !== '/') {
        e.preventDefault();
        window.history.pushState({}, '', '/' + href);
        applyRoute('/', { keepScroll: false, followHash: true });
      }
      return;
    }

    if (href.charAt(0) === '/') {
      var rawParts = href.split('#');
      var path = normalizePath(rawParts[0]);
      if (ROUTES[path] && path !== '/id-card') {
        e.preventDefault();
        navigate(path, null);
      }
    }
  }, true);

  window.addEventListener('popstate', function () {
    applyRoute(window.location.pathname, { keepScroll: !!window.location.hash, followHash: !!window.location.hash });
  });

  function init() {
    applyRoute(window.location.pathname, { keepScroll: true, followHash: true });
    if (normalizePath(window.location.pathname) === '/' && window.location.hash) {
      var target = document.getElementById(window.location.hash.slice(1));
      if (target) setTimeout(function () { target.scrollIntoView(); }, 250);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.MIB_ROUTER = { navigate: navigate, goHome: goHome, applyRoute: applyRoute, routes: ROUTES };
})();
