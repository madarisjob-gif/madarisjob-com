// Build the clean production folder deployed to Firebase Hosting.
// Only public web assets are copied: no .env, SQL, backups, zips, legacy portals or unused fonts.
import { rmSync, mkdirSync, copyFileSync, cpSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, basename } from 'node:path';

const ROOT = process.cwd();
const OUT = join(ROOT, 'dist-firebase');

const HTML_FILES = [
  'index.html',
  'admin.html',
  'student-id-card.html',
  'google37abc2835f187a03.html'
];
const ROOT_FILES = ['robots.txt', 'sitemap.xml', 'manifest.json'];

const EXCLUDED_CSS = new Set([
  'premium.css',
  'mobile-responsive.css'
]);

const EXCLUDED_JS = new Set([
  'portal-analytics.js'
]);

const EXCLUDED_ASSETS = new Set([
  'Jameel-Noori-Nastaleeq.woff2',
  'Jameel-Noori-Nastaleeq-Kasheeda.woff2',
  'NotoNastaliqUrdu-Regular.ttf',
  'NotoNastaliqUrdu-Bold.ttf',
  'hologram_star_faculty.png',
  'smart_chip_faculty.png'
]);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

// 1) HTML pages
for (const f of HTML_FILES) {
  if (existsSync(join(ROOT, f))) copyFileSync(join(ROOT, f), join(OUT, f));
}

// 2) Public root files
for (const f of ROOT_FILES) {
  if (existsSync(join(ROOT, f))) copyFileSync(join(ROOT, f), join(OUT, f));
}

// 3) Stylesheets (skip dead unused files)
mkdirSync(join(OUT, 'css'), { recursive: true });
for (const f of readdirSync(join(ROOT, 'css'))) {
  const src = join(ROOT, 'css', f);
  if (!statSync(src).isFile()) continue;
  if (!f.endsWith('.css') || EXCLUDED_CSS.has(f)) continue;
  copyFileSync(src, join(OUT, 'css', f));
}

// 4) Assets (filtered to exclude unused heavy fonts/legacy assets & dotfiles)
cpSync(join(ROOT, 'assets'), join(OUT, 'assets'), {
  recursive: true,
  filter: (src) => {
    const name = basename(src);
    if (name.startsWith('.') || EXCLUDED_ASSETS.has(name)) return false;
    return true;
  }
});

// 5) JS: only top-level runtime scripts (no .bak files, no portal-analytics, no nested sub-projects)
mkdirSync(join(OUT, 'js'), { recursive: true });
for (const f of readdirSync(join(ROOT, 'js'))) {
  const src = join(ROOT, 'js', f);
  if (!statSync(src).isFile()) continue;
  if (!f.endsWith('.js') || f.endsWith('.bak') || EXCLUDED_JS.has(f)) continue;
  copyFileSync(src, join(OUT, 'js', f));
}

console.log(`Firebase build ready in ${OUT}`);
