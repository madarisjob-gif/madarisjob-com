/* Isolated admin panel. PIN gate runs before any admin content is revealed. */
(function (w) {
  'use strict';
  var cfg = w.PORTAL_CONFIG;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  var state = { jobs: [], candidates: [], visitors: [], section: 'jobs' };

  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function t(k) { return w.I18N.t(k); }

  function loc(row, field) {
    var lang = w.I18N.getLang();
    return (row && row[field + '_' + lang]) || (row ? row[field] : '');
  }

  function statusLabel(s) {
    var key = { active: 'statusActive', approved: 'statusApproved', filled: 'statusFilled', expired: 'statusExpired' }[s];
    return key ? t(key) : (s || '');
  }

  async function sha(text) {
    var data = new TextEncoder().encode(String(text));
    if (w.crypto && w.crypto.subtle && w.crypto.subtle.digest) {
      var buf = await w.crypto.subtle.digest('SHA-256', data);
      return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
    }
    // Fallback for non-secure test contexts only.
    var h = 0, s = String(text);
    for (var i = 0; i < s.length; i++) { h = ((h << 5) - h + s.charCodeAt(i)) | 0; }
    return 'fb-' + Math.abs(h).toString(16);
  }

  function storedHash() {
    try { return localStorage.getItem(cfg.adminStorageKey) || ''; } catch (e) { return ''; }
  }

  function sessionOk() {
    try { return sessionStorage.getItem(cfg.adminSessionKey) === '1'; } catch (e) { return false; }
  }

  function setSession(on) {
    try { on ? sessionStorage.setItem(cfg.adminSessionKey, '1') : sessionStorage.removeItem(cfg.adminSessionKey); } catch (e) {}
  }

  function initGate() {
    var gate = $('#adminGate');
    var shell = $('#adminShell');
    if (sessionOk()) { reveal(); return; }

    var isFirst = !storedHash();
    $('#pinLabel').textContent = t(isFirst ? 'setPin' : 'enterPin');
    $('#gateTitle').textContent = t('adminGateTitle');
    $('#gateHint').textContent = t('pinHint');
    $('#unlockBtn').textContent = t('unlock');
    gate.hidden = false;
    shell.hidden = true;

    $('#unlockBtn').onclick = async function () {
      var pin = $('#pinInput').value || '';
      var err = $('#pinError');
      err.textContent = '';
      if (pin.length < 4) { err.textContent = t('pinHint'); return; }
      var hash = await sha(pin);
      if (isFirst) {
        try { localStorage.setItem(cfg.adminStorageKey, hash); } catch (e) {}
        setSession(true); reveal();
      } else if (hash === storedHash()) {
        setSession(true); reveal();
      } else {
        err.textContent = t('wrongPin');
      }
      $('#pinInput').value = '';
    };
    $('#pinInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') $('#unlockBtn').click();
    });
  }

  function reveal() {
    $('#adminGate').hidden = true;
    $('#adminShell').hidden = false;
    w.I18N.apply($('#adminShell'));
    loadAll();
  }

  function statusLabel(s) {
    var m = { active: 'statusActive', approved: 'statusApproved', filled: 'statusFilled', expired: 'statusExpired' };
    return t(m[s] || s || 'statusActive');
  }
  function loc(row, field) {
    var lang = w.I18N.getLang();
    if (row && row[field + '_' + lang]) return row[field + '_' + lang];
    return row ? (row[field] || '') : '';
  }

  function actionsHtml(kind, id) {
    var b = function (act, label, cls) {
      return '<button type="button" class="btn ' + cls + '" data-action="' + act + '" data-kind="' + kind + '" data-id="' + esc(id) + '">' + esc(label) + '</button>';
    };
    if (kind === 'jobs') {
      return '<div class="row-actions">' + b('approve', t('approve'), 'btn-gold') + b('edit', t('edit'), 'btn-emerald') +
        b('filled', t('filled'), 'btn-ghost') + b('expired', t('expired'), 'btn-ghost') + b('delete', t('remove'), 'btn-ghost') + '</div>';
    }
    return '<div class="row-actions">' + b('approve', t('approve'), 'btn-gold') + b('edit', t('edit'), 'btn-emerald') + b('delete', t('remove'), 'btn-ghost') + '</div>';
  }

  function renderJobs() {
    $('#jobsTableBody').innerHTML = state.jobs.map(function (j) {
      return '<tr><td>' + esc(loc(j, 'title')) + '</td><td>' + esc(loc(j, 'org')) + '</td><td>' + esc(loc(j, 'city')) + '</td><td>' + esc(statusLabel(j.status)) + '</td><td>' + actionsHtml('jobs', j.id) + '</td></tr>';
    }).join('') || '<tr><td colspan="5">' + esc(t('noResults')) + '</td></tr>';
  }

  function renderCandidates() {
    $('#candidatesTableBody').innerHTML = state.candidates.map(function (c) {
      return '<tr><td>' + esc(loc(c, 'name')) + '</td><td>' + esc(t(({ hifz: 'deptHifz', nazra: 'deptNazra', aalim: 'deptAalim', imam: 'deptImam' })[c.department] || 'tabAll')) + '</td><td>' + esc(loc(c, 'city')) + '</td><td>' + esc(statusLabel(c.status)) + '</td><td>' + actionsHtml('candidates', c.id) + '</td></tr>';
    }).join('') || '<tr><td colspan="5">' + esc(t('noResults')) + '</td></tr>';
  }

  function renderVisitors() {
    $('#visitorsTableBody').innerHTML = state.visitors.map(function (v) {
      var d = new Date(v.created_at);
      var date = isNaN(d.getTime()) ? '' : d.toLocaleString();
      return '<tr><td>' + esc(date) + '</td><td>' + esc(v.country || t('cityUnknown')) + ' · ' + esc(v.city || '') + '</td><td>' + esc(v.device || '') + '</td><td>' + esc(v.path || '') + '</td></tr>';
    }).join('') || '<tr><td colspan="4">' + esc(t('noResults')) + '</td></tr>';
  }

  async function loadAll() {
    var res = await Promise.all([w.Store.jobs(), w.Store.candidates(), w.Store.visitors()]);
    state.jobs = res[0] || []; state.candidates = res[1] || []; state.visitors = res[2] || [];
    renderJobs(); renderCandidates(); renderVisitors();
  }

  function findRow(kind, id) {
    return (kind === 'jobs' ? state.jobs : state.candidates).filter(function (r) { return r.id === id; })[0];
  }

  async function handleAction(btn) {
    var kind = btn.getAttribute('data-kind');
    var id = btn.getAttribute('data-id');
    var act = btn.getAttribute('data-action');
    var row = findRow(kind, id);
    if (!row) return;

    if (act === 'edit') {
      $('#editId').value = id;
      $('#editKind').value = kind;
      $('#editTitle').value = loc(row, kind === 'jobs' ? 'title' : 'name');
      $('#editOrg').value = loc(row, kind === 'jobs' ? 'org' : 'degree');
      $('#editCity').value = loc(row, 'city');
      $('#editStatus').value = row.status || 'active';
      var d = $('#editDialog');
      if (d.showModal) d.showModal(); else d.setAttribute('open', '');
      return;
    }

    if (act === 'delete') {
      if (!w.confirm(t('remove') + '?')) return;
      if (kind === 'jobs') state.jobs = await w.Store.deleteJob(id);
      else state.candidates = await w.Store.deleteCandidate(id);
    } else {
      var patch = { status: act === 'approve' ? 'approved' : act };
      if (kind === 'jobs') state.jobs = await w.Store.updateJob(id, patch);
      else state.candidates = await w.Store.updateCandidate(id, patch);
    }
    renderJobs(); renderCandidates();
  }

  function wire() {
    w.I18N.apply(document);
    initGate();

    $('#adminLogout').onclick = function () {
      setSession(false);
      $('#adminShell').hidden = true;
      $('#adminGate').hidden = false;
      $('#pinLabel').textContent = t('enterPin');
    };

    $$('.admin-tab').forEach(function (b) {
      b.onclick = function () {
        state.section = b.getAttribute('data-admin-section');
        $$('.admin-tab').forEach(function (x) {
          x.setAttribute('aria-selected', String(x === b));
          x.className = 'btn ' + (x === b ? 'btn-gold' : 'btn-ghost') + ' admin-tab';
        });
        $$('.admin-section').forEach(function (s) { s.classList.toggle('active', s.id === state.section + 'Section'); });
      };
    });

    ['jobsTableBody', 'candidatesTableBody'].forEach(function (id) {
      $('#' + id).addEventListener('click', function (e) {
        var btn = e.target.closest('[data-action]');
        if (btn) handleAction(btn);
      });
    });

    $('#editForm').addEventListener('submit', async function (e) {
      e.preventDefault();
      var id = $('#editId').value;
      var kind = $('#editKind').value;
      var patch = {
        status: $('#editStatus').value,
        city: $('#editCity').value.trim()
      };
      if (kind === 'jobs') { patch.title = $('#editTitle').value.trim(); patch.org = $('#editOrg').value.trim(); }
      else { patch.name = $('#editTitle').value.trim(); patch.degree = $('#editOrg').value.trim(); }
      if (kind === 'jobs') state.jobs = await w.Store.updateJob(id, patch);
      else state.candidates = await w.Store.updateCandidate(id, patch);
      var d = $('#editDialog'); if (d.close) d.close(); else d.removeAttribute('open');
      renderJobs(); renderCandidates();
    });

    $$('[data-close-dialog]').forEach(function (b) {
      b.onclick = function () {
        var d = document.getElementById(b.getAttribute('data-close-dialog'));
        if (d && d.close) d.close(); else if (d) d.removeAttribute('open');
      };
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
  else wire();
})(window);
