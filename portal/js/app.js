/* Public portal behaviour — vanilla JS, no framework, no debug output. */
(function (w) {
  'use strict';

  var state = { jobs: [], candidates: [], dept: 'all', country: 'ALL' };
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function t(key) { return w.I18N.t(key); }

  /* Return the field in the active language, falling back to the base value. */
  function loc(row, field) {
    var lang = w.I18N.getLang();
    if (row && row[field + '_' + lang]) return row[field + '_' + lang];
    return row ? row[field] : '';
  }

  function toast(msg) {
    var el = document.createElement('div');
    el.className = 'notice';
    el.setAttribute('role', 'status');
    el.textContent = msg;
    el.style.cssText = 'position:fixed;inset-inline:5%;bottom:110px;z-index:99;max-width:520px;margin-inline:auto;box-shadow:0 18px 40px -20px rgba(0,0,0,.5)';
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 3500);
  }

  function normalizePhone(phone, country) {
    var digits = String(phone || '').replace(/\D/g, '');
    if (!digits) return '';
    var dial = country === 'NP' ? '977' : '91';
    if (digits.indexOf(dial) === 0 && digits.length >= dial.length + 7) return digits;
    if (digits.charAt(0) === '0') digits = digits.slice(1);
    return dial + digits;
  }

  function deptLabel(code) {
    var key = { hifz: 'tabHifz', nazra: 'tabNazra', aalim: 'tabAalim', imam: 'tabImam' }[code] || 'tabAll';
    return t(key);
  }

  function facilityLabel(code) {
    if (code === 'lodging') return t('lodging');
    if (code === 'food') return t('food');
    return code;
  }

  function flagEmoji(code) { return code === 'NP' ? '🇳🇵' : '🇮🇳'; }

  function cardHtml(job) {
    var lang = w.I18N.getLang();
    var countryEmoji = flagEmoji(job.country);
    var countryLabel = loc(job, 'country') || (job.country === 'NP' ? t('countryNP') : t('countryIN'));
    var cityLabel = loc(job, 'city') || countryLabel;
    var phone = normalizePhone(job.phone, job.country);

    var chips = '' +
      '<span class="meta-chip flag">' + countryEmoji + ' ' + esc(countryLabel) + '</span>' +
      '<span class="meta-chip gold">' + esc(deptLabel(job.department)) + '</span>';

    var facilities = (job.facilities || []).map(function (f) {
      return '<span class="tag">🛏 ' + esc(facilityLabel(f)) + '</span>';
    }).join('');

    var views = job.views || Math.floor(Math.random() * 12) + 4;

    return '' +
      '<article class="job-card">' +
        '<div class="job-meta">' + chips + '</div>' +
        '<h3>' + esc(loc(job, 'title')) + '</h3>' +
        '<span class="org">' + esc(loc(job, 'org')) + '</span>' +
        '<div class="job-footer">' +
          '<div class="view-badge">' + esc(views) + '</div>' +
          '<div class="tags">' +
            '<span class="tag">📍 ' + esc(cityLabel) + '</span>' +
            (job.salary ? '<span class="tag">💰 ' + esc(job.salary) + '</span>' : '') +
            facilities +
          '</div>' +
        '</div>' +
        (loc(job, 'description') ? '<p class="muted">' + esc(loc(job, 'description')) + '</p>' : '') +
        '<div class="card-actions">' +
          (phone ? '<a class="btn btn-gold" href="https://wa.me/' + esc(phone) + '" target="_blank" rel="noopener">' + esc(t('whatsapp')) + '</a>' +
            '<a class="btn btn-emerald" href="tel:' + esc(phone) + '">' + esc(t('call')) + '</a>' : '') +
        '</div>' +
      '</article>';
  }

  function visibleJobs() {
    return state.jobs.filter(function (j) {
      if (state.dept !== 'all' && j.department !== state.dept) return false;
      if (state.country !== 'ALL' && j.country !== state.country) return false;
      return true;
    });
  }

  function render() {
    var jobs = visibleJobs();
    var grid = $('#jobsGrid');
    grid.innerHTML = jobs.length ? jobs.map(cardHtml).join('') : '<p class="notice">' + esc(t('noResults')) + '</p>';
    var statSpans = $$('.hero-stats .stat-box span');
    if (statSpans[0]) statSpans[0].textContent = state.jobs.filter(function (j) { return j.status === 'active' || j.status === 'approved'; }).length;
    if (statSpans[1]) statSpans[1].textContent = state.candidates.length;
    if (statSpans[2]) statSpans[2].textContent = state.jobs.filter(function (j) { return j.department === 'imam'; }).length;
  }

  function openDialog(id) {
    var d = document.getElementById(id);
    if (d && typeof d.showModal === 'function') d.showModal();
    else if (d) d.setAttribute('open', '');
  }

  function closeDialog(id) {
    var d = document.getElementById(id);
    if (d && typeof d.close === 'function') d.close();
    else if (d) d.removeAttribute('open');
  }

  function formToObject(form) {
    var obj = {};
    $$('input, select, textarea', form).forEach(function (el) {
      if (!el.name || el.name === 'image') return;
      obj[el.name] = el.value.trim();
    });
    return obj;
  }

  async function attachForm(formId, dialogId, type) {
    var form = document.getElementById(formId);
    if (!form) return;
    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      var fileInput = form.querySelector('input[type=file]');
      var row = formToObject(form);
      row.status = 'active';
      row.views = 0;
      row.created_at = new Date().toISOString();
      if (fileInput && fileInput.files && fileInput.files[0]) {
        try { row.image_url = await w.ImageTools.toWebP(fileInput.files[0], 1280, 0.78); } catch (err) {}
      }
      if (type === 'job') {
        var created = await w.Store.addJob(row);
        state.jobs.unshift(created);
      } else {
        var c = await w.Store.addCandidate(row);
        state.candidates.unshift(c);
      }
      form.reset();
      closeDialog(dialogId);
      render();
      toast(t('saved'));
    });
  }

  function wire() {
    w.I18N.apply(document);

    $$('[data-lang-btn]').forEach(function (b) {
      b.addEventListener('click', function () {
        w.I18N.setLang(b.getAttribute('data-lang-btn'));
        w.I18N.apply(document);
        render();
      });
    });

    $$('[data-dept]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.dept = b.getAttribute('data-dept');
        $$('[data-dept]').forEach(function (x) { x.setAttribute('aria-selected', String(x === b)); });
        render();
      });
    });

    var country = $('#countrySelect');
    if (country) {
      try {
        var saved = localStorage.getItem(w.PORTAL_CONFIG.countryKey);
        if (saved) country.value = saved;
      } catch (e) {}
      state.country = country.value;
      country.addEventListener('change', function () {
        state.country = country.value;
        try { localStorage.setItem(w.PORTAL_CONFIG.countryKey, country.value); } catch (e) {}
        render();
      });
    }

    $('#openJobBtn').addEventListener('click', function () { openDialog('jobDialog'); });
    $('#openCvBtn').addEventListener('click', function () { openDialog('cvDialog'); });
    var openAdmin = $('#openAdmin');
    if (openAdmin) openAdmin.addEventListener('click', function () { location.href = 'admin.html'; });
    $$('[data-close-dialog]').forEach(function (b) {
      b.addEventListener('click', function () { closeDialog(b.getAttribute('data-close-dialog')); });
    });

    attachForm('jobForm', 'jobDialog', 'job');
    attachForm('cvForm', 'cvDialog', 'cv');

    Promise.all([w.Store.jobs(), w.Store.candidates()]).then(function (res) {
      state.jobs = res[0] || [];
      state.candidates = res[1] || [];
      render();
    });
    w.Store.logVisit();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})(window);
