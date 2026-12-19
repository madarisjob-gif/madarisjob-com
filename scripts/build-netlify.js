#!/usr/bin/env node
/**
 * MADRASA ISLAMIA BASATPUR — Netlify static build
 * ------------------------------------------------
 * Copies ONLY the public web assets into `dist/`.
 * Never copies secrets (.env*), node_modules, the local Express
 * server, SQL migrations, backups, or platform metadata.
 * No compilation is needed; the site is hand-written static HTML/CSS/JS.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

// Top-level files to publish (if present).
const TOP_LEVEL_FILES = [
  'index.html',
  'job-portal.html',
  'student-id-card.html',
  'admin.html',
  'robots.txt',
  'sitemap.xml',
  'CNAME',
  'google37abc2835f187a03.html',
  '_headers',
  '_redirects',
  'favicon.ico',
  'favicon.png',
  'apple-touch-icon.png',
  'manifest.webmanifest',
  'site.webmanifest'
];

// Directories to publish recursively (if present).
const TOP_LEVEL_DIRS = ['css', 'js', 'assets', 'fonts', 'images', 'img'];

// Never copy these.
const EXCLUDE = /(^|[\\/])(\.env(\..*)?|\.git|\.netlify|node_modules|\.firebase|\.surge|android_build|dist)([\\/]|$)/;
const EXCLUDE_FILE = /(\.bak|\.sql|\.apk.*|\.idsig|\.map|\.sh|\.log|\.DS_Store)$/i;
// `js` contains *.bak backups that must not ship.
const EXCLUDE_IN_JS = /(\.bak|\.sql)$/i;

function rmrf(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
}

function copyFileSafe(src, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function copyDirRecursive(src, dest, depth) {
  if (!fs.existsSync(src)) return;
  const base = path.basename(src);
  if (EXCLUDE.test(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    const rel = path.relative(ROOT, s);
    if (EXCLUDE.test(s) || EXCLUDE.test(rel)) continue;
    if (entry.isDirectory()) {
      copyDirRecursive(s, d, (depth || 0) + 1);
    } else if (entry.isFile()) {
      if (EXCLUDE_FILE.test(entry.name)) continue;
      if (/[\\/]js$/.test(path.dirname(s)) && EXCLUDE_IN_JS.test(entry.name)) continue;
      if (base === 'js' && EXCLUDE_IN_JS.test(entry.name)) continue;
      copyFileSafe(s, d);
    }
  }
}

function main() {
  rmrf(DIST);
  fs.mkdirSync(DIST, { recursive: true });

  for (const f of TOP_LEVEL_FILES) {
    const src = path.join(ROOT, f);
    if (fs.existsSync(src) && fs.statSync(src).isFile()) copyFileSafe(src, path.join(DIST, f));
  }

  for (const d of TOP_LEVEL_DIRS) {
    const src = path.join(ROOT, d);
    if (fs.existsSync(src) && fs.statSync(src).isDirectory()) copyDirRecursive(src, path.join(DIST, d), 0);
  }

  // Copy Netlify control files from source root if present.
  for (const f of ['_headers', '_redirects']) {
    const src = path.join(ROOT, f);
    if (fs.existsSync(src)) copyFileSafe(src, path.join(DIST, f));
  }

  const count = countFiles(DIST);
  console.log(`[netlify-build] Published ${count} files to dist/`);
}

function countFiles(dir) {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) n += countFiles(p);
    else n += 1;
  }
  return n;
}

main();
