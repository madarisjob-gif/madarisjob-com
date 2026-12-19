/* Minimal Supabase REST client (no external SDK). Public anon key only. */
(function (w) {
  'use strict';
  var cfg = w.PORTAL_CONFIG;

  function headers(extra) {
    var h = {
      apikey: cfg.supabaseAnonKey,
      Authorization: 'Bearer ' + cfg.supabaseAnonKey,
      Accept: 'application/json'
    };
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }

  function qs(params) {
    var p = params || {};
    var out = [];
    if (p.select) out.push('select=' + encodeURIComponent(p.select));
    if (p.order) out.push('order=' + encodeURIComponent(p.order));
    if (p.limit) out.push('limit=' + encodeURIComponent(p.limit));
    Object.keys(p).forEach(function (k) {
      if (k.indexOf('eq:') === 0) out.push(k + '=' + encodeURIComponent(p[k]));
    });
    return out.length ? '?' + out.join('&') : '';
  }

  async function request(path, options) {
    var url = cfg.supabaseUrl.replace(/\/$/, '') + '/rest/v1/' + path;
    var res = await fetch(url, options);
    if (!res.ok) {
      var body = await res.text().catch(function () { return ''; });
      var err = new Error('Supabase ' + res.status + ': ' + body.slice(0, 160));
      err.status = res.status;
      throw err;
    }
    var text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  w.DB = {
    list: function (table, params) {
      return request(table + qs(params), { headers: headers() });
    },
    insert: function (table, row) {
      return request(table, {
        method: 'POST',
        headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=representation' }),
        body: JSON.stringify(row)
      });
    },
    update: function (table, id, patch) {
      return request(table + '?id=eq.' + encodeURIComponent(id), {
        method: 'PATCH',
        headers: headers({ 'Content-Type': 'application/json', Prefer: 'return=representation' }),
        body: JSON.stringify(patch)
      });
    },
    remove: function (table, id) {
      return request(table + '?id=eq.' + encodeURIComponent(id), {
        method: 'DELETE',
        headers: headers()
      });
    },
    available: function () { return !!(cfg.supabaseUrl && cfg.supabaseAnonKey); }
  };
})(window);
