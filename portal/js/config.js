/* Portal configuration. Only the PUBLIC publishable key is used in the browser.
   The service-role/secret key must NEVER be placed here. */
window.PORTAL_CONFIG = {
  supabaseUrl: 'https://fqcbqoyiiwvsydgvwnsh.supabase.co',
  supabaseAnonKey: 'sb_publishable_4SJO2KLLmJZfgmY4ti-zZA_TNdUh_zy',
  adminStorageKey: 'madaris_admin_pin_hash_v1',
  adminSessionKey: 'madaris_admin_session_v1',
  visitorKey: 'madaris_visitor_logged_v1',
  localeKey: 'madaris_lang',
  countryKey: 'madaris_country',
  defaultLang: 'ur',
  supportedLangs: ['ur', 'ar', 'en'],
  countries: [
    { code: 'NP', dial: '977', label: { ur: 'نیپال', ar: 'نيبال', en: 'Nepal' } },
    { code: 'IN', dial: '91', label: { ur: 'بھارت', ar: 'الهند', en: 'India' } }
  ]
};
