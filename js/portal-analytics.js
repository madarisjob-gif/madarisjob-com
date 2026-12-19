/* ==============================================================================
 * MADRASA ISLAMIA BASATPUR - PORTAL VISITOR ANALYTICS BRIDGE
 * ----------------------------------------------------------------------------
 * Loaded on job-portal.html. Reuses the EXISTING Supabase project (public
 * anon key, already used by js/supabase-sync.js on the homepage) and the SAME
 * `site_collections` -> `visitorAnalytics` store, so portal + homepage traffic
 * share one privacy-first, zero-PII analytics record. No `site_visits` table
 * is required. Also exposes a minimal `window.supabaseClient` for callers and
 * feeds js/visitor-analytics.js via `window.MIB_SUPABASE`.
 * ========================================================================== */
(function (window, document) {
  'use strict';

  const SUPABASE_URL = 'https://fqcbqoyiiwvsydgvwnsh.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_4SJO2KLLmJZfgmY4ti-zZA_TNdUh_zy';
  const STORAGE_KEY = 'visitorAnalytics';

  let supabaseClient = null;

  function initSupabaseClient() {
    try {
      if (supabaseClient) return supabaseClient;
      const factory =
        (window.supabase && typeof window.supabase.createClient === 'function' && window.supabase.createClient) || null;
      if (!factory) return null;
      supabaseClient = factory(SUPABASE_URL, SUPABASE_ANON_KEY);
      // Compatibility alias: snippets referencing `supabaseClient`.
      window.supabaseClient = supabaseClient;
      return supabaseClient;
    } catch (e) {
      return null;
    }
  }

  function isInitialized() {
    return Boolean(supabaseClient);
  }

  async function fetchCollection(name) {
    if (!supabaseClient || !name) return null;
    try {
      const res = await supabaseClient
        .from('site_collections')
        .select('data')
        .eq('key', String(name))
        .maybeSingle();
      if (!res.error && res.data && res.data.data) return res.data.data;
    } catch (e) {}
    return null;
  }

  async function saveCollection(name, data, options) {
    options = options || {};
    if (!supabaseClient) return false;
    if (!data && !options.allowEmpty) return false;
    try {
      const res = await supabaseClient
        .from('site_collections')
        .upsert(
          { key: String(name), data: data, updated_at: new Date().toISOString() },
          { onConflict: 'key' }
        );
      return !res.error;
    } catch (e) {
      return false;
    }
  }

  function installMIB() {
    // Don't clobber a richer engine if supabase-sync.js is ever added.
    if (!window.MIB_SUPABASE) {
      window.MIB_SUPABASE = { isInitialized, fetchCollection, saveCollection };
    } else {
      // Ensure required hooks exist.
      if (typeof window.MIB_SUPABASE.fetchCollection !== 'function') window.MIB_SUPABASE.fetchCollection = fetchCollection;
      if (typeof window.MIB_SUPABASE.saveCollection !== 'function') window.MIB_SUPABASE.saveCollection = saveCollection;
      if (typeof window.MIB_SUPABASE.isInitialized !== 'function') window.MIB_SUPABASE.isInitialized = isInitialized;
    }
    if (!window.supabaseClient && supabaseClient) window.supabaseClient = supabaseClient;
  }

  function init() {
    initSupabaseClient();
    installMIB();
  }

  // Initialize synchronously so `window.MIB_SUPABASE` is ready before
  // js/visitor-analytics.js runs, then retry once for late-loaded CDN.
  init();
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  }
  setTimeout(init, 1200);

  window.PortalAnalytics = {
    STORAGE_KEY,
    initSupabaseClient,
    isInitialized,
    fetchCollection,
    saveCollection
  };
})(typeof window !== 'undefined' ? window : globalThis, typeof document !== 'undefined' ? document : { readyState: 'complete', addEventListener: function () {} });
