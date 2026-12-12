#!/usr/bin/env node
/*
 * Memeriksa situs hasil build (docs/) di Chromium dengan layar ponsel 390px:
 * tautan internal rusak, error JavaScript, halaman yang melebar ke samping,
 * JSON-LD yang tidak valid, dan elemen wajib (h1, deskripsi, tanggal diperbarui).
 *
 * Pakai: node scripts/check-site.js   (jalankan `python3 build.py` dulu)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function loadPlaywright() {
  try { return require('playwright'); } catch (e) { /* coba instalasi global */ }
  const globalRoot = execSync('npm root -g').toString().trim();
  return require(path.join(globalRoot, 'playwright'));
}

const DOCS = path.join(__dirname, '..', 'docs');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg' };

function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = path.join(DOCS, p);
    if (!file.startsWith(DOCS)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) {
      res.writeHead(404, { 'Content-Type': TYPES['.html'] });
      return res.end(fs.readFileSync(path.join(DOCS, '404.html')));
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    res.end(fs.readFileSync(file));
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server)));
}

(async () => {
  const sitemap = fs.readFileSync(path.join(DOCS, 'sitemap.xml'), 'utf8');
  const pages = [...sitemap.matchAll(/<loc>https?:\/\/[^/]+\/(.*?)<\/loc>/g)].map(m => m[1]);
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.route(/^(?!http:\/\/127\.0\.0\.1)/, r => r.abort());   // tanpa jaringan luar (iklan, dll.)

  const problems = [];
  const jsErrors = [];
  page.on('pageerror', e => jsErrors.push(`${page.url()} → ${e.message}`));
  const links = new Set();
  const resources = new Set();
  let faqPages = 0;

  for (const p of pages) {
    const resp = await page.goto(base + p);
    if (!resp || resp.status() !== 200) { problems.push(`/${p}: status ${resp && resp.status()}`); continue; }
    const info = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      h1: document.querySelectorAll('h1').length,
      desc: (document.querySelector('meta[name=description]') || {}).content || '',
      updated: !!document.querySelector('.updated'),
      ld: [...document.querySelectorAll('script[type="application/ld+json"]')].map(s => s.textContent),
      links: [...document.querySelectorAll('a[href]')].map(a => a.href),
      og: (document.querySelector('meta[property="og:image"]') || {}).content || '',
      res: [...document.querySelectorAll('link[rel=stylesheet][href], link[rel=manifest][href], script[src]')].map(e => e.href || e.src),
      dupIds: (() => { const seen = {}; const d = []; document.querySelectorAll('[id]').forEach(e => { if (seen[e.id]) d.push(e.id); seen[e.id] = 1; }); return d; })()
    }));
    if (info.width > 390) problems.push(`/${p}: lebar ${info.width}px (melebar ke samping)`);
    if (info.h1 !== 1) problems.push(`/${p}: jumlah <h1> = ${info.h1}`);
    if (!info.desc) problems.push(`/${p}: meta description kosong`);
    if (p && !info.updated) problems.push(`/${p}: tanggal "Terakhir diperbarui" tidak ada`);
    if (info.dupIds.length) problems.push(`/${p}: id ganda ${info.dupIds.join(', ')}`);
    for (const raw of info.ld) {
      try { if (JSON.parse(raw)['@type'] === 'FAQPage') faqPages++; }
      catch (e) { problems.push(`/${p}: JSON-LD tidak valid`); }
    }
    info.links.filter(h => h.startsWith(base)).forEach(h => links.add(h.split('#')[0]));
    info.res.filter(h => h.startsWith(base)).forEach(h => resources.add(h));
    const ogPath = info.og ? path.join(DOCS, decodeURIComponent(new URL(info.og).pathname)) : '';
    if (!ogPath || !fs.existsSync(ogPath)) problems.push(`/${p}: gambar og:image tidak ada (${info.og || '-'}); jalankan npm run images`);
  }
  for (const href of resources) {
    const r = await page.request.get(href);
    if (r.status() !== 200) problems.push(`aset tidak ditemukan: ${href.replace(base, '/')} (${r.status()})`);
  }

  // Aplikasi (PWA): manifest, ikon, dan service worker yang benar-benar bekerja saat offline.
  try {
    const man = JSON.parse(fs.readFileSync(path.join(DOCS, 'manifest.webmanifest'), 'utf8'));
    for (const ic of man.icons || []) if (!fs.existsSync(path.join(DOCS, ic.src))) problems.push(`ikon manifest tidak ada: ${ic.src}`);
    if (!(man.icons || []).some(i => i.sizes === '512x512')) problems.push('manifest tanpa ikon 512x512');
  } catch (e) { problems.push('manifest.webmanifest tidak valid: ' + e.message); }
  const swCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await swCtx.route(/^(?!http:\/\/127\.0\.0\.1)/, r => r.abort());
  const sw = await swCtx.newPage();
  sw.on('pageerror', e => jsErrors.push(`[sw] ${sw.url()} → ${e.message}`));
  await sw.goto(base + '?sw=1');
  const ready = await sw.evaluate(() => Promise.race([
    navigator.serviceWorker.ready.then(() => true), new Promise(r => setTimeout(() => r(false), 8000))]));
  if (!ready) problems.push('service worker tidak aktif');
  else {
    await swCtx.setOffline(true);
    const offTool = await sw.goto(base + 'catatan-jam-kerja/').catch(() => null);
    if (!offTool || !(await sw.locator('h1').textContent()).includes('Catatan Jam Kerja')) problems.push('offline: catatan jam kerja tidak terbuka dari cache');
    await sw.goto(base + 'pesangon/').catch(() => null);
    if (!(await sw.content()).includes('Anda sedang offline')) problems.push('offline: halaman offline.html tidak tampil');
    await swCtx.setOffline(false);
  }
  await swCtx.close();

  for (const href of links) {
    const r = await page.request.get(href);
    if (r.status() !== 200) problems.push(`tautan rusak: ${href.replace(base, '/')} (${r.status()})`);
  }
  const notFound = await page.request.get(base + 'halaman-yang-tidak-ada/');
  if (notFound.status() !== 404 || !(await notFound.text()).includes('noindex')) problems.push('halaman 404 tidak benar');

  await browser.close();
  server.close();
  problems.push(...jsErrors.map(e => `error JavaScript: ${e}`));

  console.log(`${pages.length} halaman, ${links.size} tautan internal, ${faqPages} halaman dengan FAQ`);
  if (problems.length) {
    console.log(`\n${problems.length} masalah:\n- ` + problems.join('\n- '));
    process.exit(1);
  }
  console.log('Semua pemeriksaan lulus.');
})().catch(e => { console.error(e); process.exit(1); });
