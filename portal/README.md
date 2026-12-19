# Madaris & Masajid Job & Services Portal
مدارس و مساجد جاب و خدمات پورٹل

A clean, production-grade, static portal. No Tailwind CDN, no external JS SDK, no debug/admin clutter in the public UI.

## Files
- `index.html` — public portal (RTL, Urdu default, Arabic + English switcher)
- `admin.html` — isolated admin panel behind a PIN gate
- `css/styles.css` — full design system (fonts, emerald/gold, glass cards, responsive)
- `js/config.js` — public Supabase URL + publishable key
- `js/i18n.js` — ur / ar / en UI strings
- `js/supabase.js` — tiny REST client (no SDK)
- `js/image.js` — client-side WebP compression
- `js/store.js` — data layer (Supabase + localStorage fallback)
- `js/app.js` — public UI logic
- `js/admin.js` — admin gate and management
- `supabase/schema.sql` — database tables + policies

## Deploy
Publish the whole `portal/` folder as the site root.

- Cloudflare Pages / Workers static assets: `pages_build_output_dir = "portal"`
- Netlify: `publish = "portal"`, no build command

## Admin
Open `/admin.html`. On first visit you set a PIN (min 4 digits). It is stored as a SHA-256 hash in this browser's localStorage, and a session flag unlocks subsequent tabs.

**Security note:** a purely static site cannot keep an admin secret truly private. The PIN gate hides the panel and deters casual access, but for real production use, move admin writes behind a server-side endpoint / Supabase admin role. Never ship the service-role/secret key to the browser.

## Supabase
Run `supabase/schema.sql` in the Supabase SQL Editor. Only the publishable (anon) key is used client-side.
