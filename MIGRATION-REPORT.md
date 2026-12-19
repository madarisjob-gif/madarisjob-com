# Madrasa Islamia Basatpur — Hybrid Multi-Page Migration Report
Date: 2026-12-12 · Site: https://madrasabasatpur.com · Hosting: Firebase Hosting (project `madrasa-basatpur`, sites `madrasabasatpur` + `madrasa-basatpur`, public dir `dist-firebase`)

## Architecture (before → after)
- Before: one long single-page portal (`index.html`, anchor sections) + separate `student-id-card.html`, data in Supabase (PostgreSQL + Storage + Realtime), admin as WP-style modal dashboard inside the page. No framework/build step for the madrasa site (static HTML/CSS/JS, Tailwind Play CDN).
- After: **Hybrid** — same proven bundle and design system, plus a small client router (`js/router.js`) and Firebase Hosting rewrites. Every major section is now a clean path URL; refreshing any URL works (rewrite → index.html → router shows that section). Home (`/`) keeps the full original page. No framework/database replacement was needed or done.

## Routes
| URL | View |
|---|---|
| `/` | Home — full original page (all sections) |
| `/about` | About section |
| `/admission` | Admissions section (online form tab) |
| `/students` | Admissions section (resident students tab; local/archive tabs inside) |
| `/teachers` | Teachers section |
| `/results` (alias `/exam-results`) | Examination results portal |
| `/id-card` (alias `/student-id-card.html`) | CR80 PVC ID Card Studio (Firebase rewrite) |
| `/library` | Digital library |
| `/islamic-corner` | Prayer timetable / Islamic corner |
| `/gallery` | Photo & video gallery |
| `/articles` | Articles |
| `/contact` | Contact section |
| `/privacy-policy` | New privacy policy page |
| `/terms` | New terms & conditions page |
| *(unknown path)* | Custom 404 view (`#page-404`) with home/admission/contact links |

Per-route: unique Urdu `<title>`, meta description, canonical URL (updated by router), `aria-current` on nav. `sitemap.xml` now lists 20 URLs. Programs/Kafalat/News/Donation remain Home sections reachable via the original anchors (router returns to `/` + scroll).

## Preserved (verified, not rebuilt)
Supabase connection & realtime sync, admin dashboard + PIN login, student/teacher management, admission form + terms lock + slip, ID-card generation (student & faculty, PNG/PDF), exam result search/marksheet, kafalat, gallery/video CMS, articles, library, prayer timetable, photo processing (background replacement), camera-capture buttons on every photo upload, 4-language system (Urdu/Hindi/English/Nepali), original seed data (restored from the owner's `madrasa.zip`).

## New / modified files (this migration)
- NEW `js/router.js` — hybrid router (paths, popstate/back-forward, click interception, per-route SEO meta, custom 404).
- NEW `js/photo-capture.js` — camera button injected at every photo upload (static + dynamically rendered), forwards captures to the original inputs.
- NEW sections in `index.html`: `#privacy-policy`, `#terms`, `#page-404`; footer Privacy/Terms links; nav links switched from `#anchors` to clean paths; Students + ID Card entries added to desktop/mobile menus.
- `index.html` / `student-id-card.html` — path links, router/photo-capture script tags, version bumps (`audit_v2`, `router_v1`, `camera_v1`).
- `firebase.json` — rewrites: `/id-card → /student-id-card.html`, `** → /index.html`; security + cache headers.
- `sitemap.xml` — routes added.
- `scripts/build-firebase.mjs` — includes `manifest.json` in the production build.
- Earlier audit-cycle fixes retained: font preloads (woff2-first Jameel Noori), unified geo coordinates, map/OG image correctness, form labels/ARIA, optimized logo/icon, security/cache headers.

## Performance notes
Sections render lazily per route (only the active section is shown/composited); below-fold images use `loading="lazy"`; fonts serve woff2-first with swap; HTML is revalidated (`must-revalidate`) while versioned CSS/JS/assets cache for a week. The JS bundle remains the existing monolith (`app.js`) by design — splitting it was deliberately avoided because the proven init depends on full-script execution order (a `defer` experiment broke init and was reverted). Route-level *visual* loading is lazy; full code-splitting of `app.js` is a possible future phase behind the test suite.

## Security notes
- Supabase *publishable* (anon) key is public by design; real protection depends on Supabase Row-Level Security policies — verify RLS on sensitive tables (students) in the Supabase dashboard.
- Admin auth remains the existing client-side PIN + session model (preserved as-is); for stronger guarantees, move admin checks server-side in a future phase.
- Security headers live: `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS. No service-role keys or passwords in frontend code (`.env` stays out of the deploy folder).

## Testing (2026-12-12)
Local jsdom suite against the production build (cloud writes stubbed; no production data modified):
- All routes (`/`, `/about`, `/admission`, `/students`, `/teachers`, `/results`, `/exam-results`, `/library`, `/islamic-corner`, `/gallery`, `/articles`, `/contact`, `/privacy-policy`, `/terms`, unknown→404): correct section visible, title/canonical updated, **no JS errors**.
- Nav click navigation + browser Back: pass.
- Admission submit (local): record stored + slip rendered: pass.
- Exam result search (MIB-02): marksheet rendered: pass.
- Admin wrong PIN: correctly rejected, no session: pass.
- ID Card Studio: loads, photo input + camera button present: pass.
- Static audit: HTML nesting OK, 0 duplicate IDs, 0 unlabeled controls (265), JSON-LD valid, i18n keys complete in 4 languages.
Production after deploy: every route returns 200 on direct access/refresh (`web.app` + custom domain where DNS resolves); `/id-card` and `/student-id-card.html` both serve the studio; sitemap lists 20 URLs.
Known external dependency: the custom domain's Namecheap WHOIS email verification is pending on the owner side; until the registrant clicks the verification email, some networks show Namecheap's suspension page for `madrasabasatpur.com` (the `*.web.app` URLs are unaffected).

## Deployment
```
node scripts/build-firebase.mjs
firebase deploy --only hosting --project madrasa-basatpur
```
(Requires the existing logged-in Firebase account on this machine; `dist-firebase/` is the publish folder. Backups: `backups/audit-fix-20261212/`, `backups/pre-hybrid-master-20261212/`.)
