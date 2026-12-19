// ============================================================================
// Assemble a CLEAN static publish folder `dist/` for Netlify.
// Only public web assets. NEVER copies secrets/backups/server/node_modules.
// ============================================================================
import { rmSync, mkdirSync, cpSync, copyFileSync, readFileSync, writeFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';

const ROOT = process.cwd();
const DIST = join(ROOT, 'dist');

// This deployment is a SEPARATE brand: madarisjob.com.
// The job portal is the root page; the old madrasa homepage is NOT published.
const HTML_FILES = [
  ['job-portal.html', 'index.html'],       // root = madarisjob.com
  ['job-portal.html', 'job-portal.html'],  // back-compat path
  ['google37abc2835f187a03.html', 'google37abc2835f187a03.html']
];

// Public root files. CNAME is intentionally EXCLUDED: it points to the old
// Surge host. Add it back only when deploying to Surge / your own domain.
const PUBLIC_FILES = ['robots.txt', 'sitemap.xml'];

// Never publish these (secrets, backups, server, source maps noise).
const EXCLUDE_RE = /(^\.|\.bak$|\.orig$|\.tmp$|\.env$|\.sql$|\.md$|node_modules|server\.js|\.firebase|\.surge)/i;

function copyDir(src, dest, filter = () => true) {
  if (!existsSync(src)) return;
  cpSync(src, dest, { recursive: true, filter: (s) => filter(s) });
}

// 1. clean
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });

// 2. HTML pages
for (const [srcName, destName] of HTML_FILES) {
  const src = join(ROOT, srcName);
  if (existsSync(src)) copyFileSync(src, join(DIST, destName));
}

// 3. public root files
for (const f of PUBLIC_FILES) {
  const src = join(ROOT, f);
  if (existsSync(src)) copyFileSync(src, join(DIST, basename(f)));
}

// 4. css + assets (full folders, minus backups/dotfiles)
copyDir(join(ROOT, 'css'), join(DIST, 'css'), (s) => !EXCLUDE_RE.test(basename(s)) && !EXCLUDE_RE.test(s));
copyDir(join(ROOT, 'assets'), join(DIST, 'assets'), (s) => !EXCLUDE_RE.test(basename(s)) && !EXCLUDE_RE.test(s));

// 5. js — only the files the job portal actually loads (smaller deploy).
const NEEDED_JS = ['portal-analytics.js', 'visitor-analytics.js'];
mkdirSync(join(DIST, 'js'), { recursive: true });
for (const f of NEEDED_JS) {
  const src = join(ROOT, 'js', f);
  if (existsSync(src)) copyFileSync(src, join(DIST, 'js', f));
}

// Netlify headers: long-lived cache for versioned assets + security headers.
writeFileSync(join(DIST, '_headers'), `/*
  X-Frame-Options: SAMEORIGIN
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), microphone=(), camera=(), payment=()
  Cache-Control: public, max-age=0, must-revalidate

/*.html
  Cache-Control: public, max-age=0, must-revalidate

/css/*
  Cache-Control: public, max-age=31536000, immutable

/js/*
  Cache-Control: public, max-age=31536000, immutable

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`);

// 6. Brand rewrite: old domains must NEVER point a visitor to
//    madrasabasatpur.com. Everything becomes madarisjob.com.
const OLD_DOMAINS = [
  /https?:\/\/madrasabasatpur\.com/gi,
  /https?:\/\/madrasabasatpur\.web\.app/gi,
  /https?:\/\/madrasaislamiabasatpur\.surge\.sh/gi,
  /\bmadrasabasatpur\.com\b/gi,
  /\bmadrasaislamiabasatpur\.surge\.sh\b/gi
];
const TEXT_EXT = /\.(html|js|css|txt|xml|json|toml|md)$/i;
function rewriteBrand(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { rewriteBrand(p); continue; }
    if (!TEXT_EXT.test(name)) continue;
    let text = readFileSync(p, 'utf8');
    let out = text;
    for (const re of OLD_DOMAINS) out = out.replace(re, (m) =>
      m.toLowerCase().startsWith('http') ? 'https://madarisjob.com' : 'madarisjob.com');
    if (out !== text) writeFileSync(p, out);
  }
}
rewriteBrand(DIST);

// 7. SAFETY: assert no secrets/backups leaked into dist.
const leaks = [];
function scan(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) { scan(p); continue; }
    if (/(\.env$|sb_secret|service_role|\.bak$|\.sql$|node_modules)/i.test(name) || /(\.env$|\.bak$)/i.test(p)) leaks.push(p);
  }
}
scan(DIST);
if (leaks.length) {
  console.error('BUILD FAILED: secret/backup leaked into dist:', leaks);
  process.exit(1);
}

console.log('✅ Netlify dist ready:', DIST);
