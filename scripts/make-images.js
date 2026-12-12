#!/usr/bin/env node
/*
 * Membuat gambar pratinjau berbagi (Open Graph, 1200×630) untuk setiap halaman dan ikon aplikasi (PWA).
 * Hasil disimpan di src/assets/og/<slug>.jpg dan src/assets/icon-*.png, lalu ikut tersalin saat build.
 *
 * Pakai: npm run images   (jalankan lagi setelah menambah halaman atau mengubah judul)
 */
const fs = require('fs');
const path = require('path');
const { execFileSync, execSync } = require('child_process');

function loadPlaywright() {
  try { return require('playwright'); } catch (e) { /* coba instalasi global */ }
  const globalRoot = execSync('npm root -g').toString().trim();
  return require(path.join(globalRoot, 'playwright'));
}

const ROOT = path.join(__dirname, '..');
const ASSETS = path.join(ROOT, 'src', 'assets');
const OG_DIR = path.join(ASSETS, 'og');

const meta = JSON.parse(execFileSync('python3', ['-c', `
import importlib.util, json
spec = importlib.util.spec_from_file_location("build", "build.py")
b = importlib.util.module_from_spec(spec); spec.loader.exec_module(b)
print(json.dumps({"pages": [dict(slug=s, group=g, name=n, title=t) for s, g, n, t, d in b.PAGES],
                  "icons": b.ICONS, "groups": b.GROUPS, "site": b.SITE_NAME,
                  "domain": b.CONFIG.get("custom_domain", "")}, ensure_ascii=False))
`], { cwd: ROOT }).toString());

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const FONT = "Inter, 'WenQuanYi Zen Hei', 'Noto Color Emoji', sans-serif";

function ogHtml(p) {
  const [head, ...rest] = p.title.split(/:\s+/);
  const sub = rest.join(': ');
  const icon = p.slug ? (meta.icons[p.slug] || '📌') : '₩';
  const tag = p.slug ? (meta.groups[p.group] || '') : 'Kalkulator & panduan';
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  body { margin: 0; }
  .c { box-sizing: border-box; width: 1200px; height: 630px; padding: 60px 72px; position: relative; overflow: hidden;
    background: linear-gradient(135deg, #0a6b50 0%, #0b7a5b 45%, #12a57b 100%); color: #fff; font-family: ${FONT};
    display: flex; flex-direction: column; justify-content: space-between; }
  .blob { position: absolute; right: -140px; bottom: -180px; width: 560px; height: 560px; border-radius: 50%;
    background: rgba(255,255,255,.07); }
  .blob2 { position: absolute; right: 180px; top: -220px; width: 380px; height: 380px; border-radius: 50%;
    background: rgba(255,255,255,.05); }
  .top { display: flex; align-items: center; gap: 18px; font-size: 32px; font-weight: 800; position: relative; }
  .logo { width: 60px; height: 60px; border-radius: 15px; background: #fff; color: #0b7a5b; display: flex;
    align-items: center; justify-content: center; font-size: 38px; font-weight: 800; }
  .tag { margin-left: auto; font-size: 24px; font-weight: 700; background: rgba(255,255,255,.16);
    padding: 8px 20px; border-radius: 999px; }
  .main { display: flex; align-items: center; gap: 44px; position: relative; }
  .ico { flex: none; width: 168px; height: 168px; border-radius: 40px; background: rgba(255,255,255,.14);
    display: flex; align-items: center; justify-content: center; font-size: 104px; line-height: 1; }
  .ico.won { font-weight: 800; font-size: 120px; }
  .txt { min-width: 0; }
  h1 { margin: 0; font-size: 64px; line-height: 1.08; font-weight: 800; letter-spacing: -.015em; }
  p { margin: 16px 0 0; font-size: 30px; line-height: 1.3; font-weight: 500; opacity: .92; }
  .bottom { display: flex; justify-content: space-between; align-items: center; font-size: 26px; font-weight: 600;
    position: relative; opacity: .95; }
  </style></head><body><div class="c"><div class="blob"></div><div class="blob2"></div>
  <div class="top"><div class="logo">₩</div>${esc(meta.site)}<span class="tag">${esc(tag)}</span></div>
  <div class="main"><div class="ico${p.slug ? '' : ' won'}">${esc(icon)}</div>
    <div class="txt"><h1 id="h">${esc(head)}</h1>${sub ? `<p id="s">${esc(sub)}</p>` : ''}</div></div>
  <div class="bottom"><span>${esc(meta.domain || '')}</span><span>Bahasa Indonesia · Gratis</span></div>
  </div></body></html>`;
}

function iconHtml(size, maskable) {
  const radius = maskable ? 0 : Math.round(size * 0.22);
  const font = Math.round(size * (maskable ? 0.42 : 0.56));
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { margin: 0; background: transparent; }
  .i { width: ${size}px; height: ${size}px; border-radius: ${radius}px; background: #0b7a5b; color: #fff;
    display: flex; align-items: center; justify-content: center; font: 800 ${font}px ${FONT}; }
  </style></head><body><div class="i">₩</div></body></html>`;
}

(async () => {
  fs.mkdirSync(OG_DIR, { recursive: true });
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const wanted = new Set();
  for (const p of meta.pages) {
    const file = (p.slug || 'index') + '.jpg';
    wanted.add(file);
    await page.setContent(ogHtml(p));
    // Kecilkan judul sampai muat (maks. 3 baris judul + 2 baris subjudul).
    await page.evaluate(() => {
      const h = document.getElementById('h'), s = document.getElementById('s');
      let size = 64;
      while (h.offsetHeight > 64 * 1.08 * 2.05 && size > 44) { size -= 2; h.style.fontSize = size + 'px'; }
      let sub = 30;
      while (s && s.offsetHeight > 30 * 1.3 * 2.05 && sub > 22) { sub -= 1; s.style.fontSize = sub + 'px'; }
      if (s && s.offsetHeight > 30 * 1.3 * 2.05) { s.style.display = '-webkit-box'; s.style.webkitLineClamp = '2';
        s.style.webkitBoxOrient = 'vertical'; s.style.overflow = 'hidden'; }
    });
    await page.screenshot({ path: path.join(OG_DIR, file), type: 'jpeg', quality: 84 });
  }
  // Hapus gambar halaman yang sudah tidak ada.
  for (const f of fs.readdirSync(OG_DIR)) if (!wanted.has(f)) fs.unlinkSync(path.join(OG_DIR, f));

  for (const [name, size, maskable] of [['icon-192.png', 192, false], ['icon-512.png', 512, false], ['icon-maskable-512.png', 512, true]]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(iconHtml(size, maskable));
    await page.screenshot({ path: path.join(ASSETS, name), omitBackground: !maskable });
  }
  await browser.close();
  console.log(`${wanted.size} gambar OG + 3 ikon dibuat`);
})();
