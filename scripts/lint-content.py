#!/usr/bin/env python3
"""Pemeriksaan kualitas isi halaman sebelum build.

Gagal (exit 1) jika:
- halaman di src/pages tidak terdaftar di PAGES, atau sebaliknya;
- halaman konten (bukan halaman situs) kurang dari 400 kata, tanpa bagian "Pertanyaan umum"
  dengan minimal 2 tanya-jawab, atau tidak ditautkan dari beranda;
- tautan internal {{prefix}}slug/ mengarah ke halaman yang tidak ada;
- halaman konten tidak punya ikon.
Peringatan (tidak gagal): judul/deskripsi terlalu panjang atau pendek, tanpa sumber resmi.
"""
import importlib.util
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("build", os.path.join(ROOT, "build.py"))
build = importlib.util.module_from_spec(spec)
spec.loader.exec_module(build)

MIN_WORDS = 400
SITE_PAGES = {"", "tentang", "kontak", "syarat-ketentuan", "kebijakan-privasi"}


def text_words(html):
    html = re.sub(r"<script.*?</script>", "", html, flags=re.S)
    return len(re.sub(r"<[^>]+>", " ", html).split())


errors, warnings = [], []
slugs = {p[0] for p in build.PAGES}
files = {f[:-5] for f in os.listdir(os.path.join(ROOT, "src", "pages")) if f.endswith(".html")}
files_as_slugs = {"" if f == "index" else f for f in files}

for missing in sorted(files_as_slugs - slugs):
    errors.append(f"src/pages/{missing or 'index'}.html tidak terdaftar di PAGES")
for missing in sorted(slugs - files_as_slugs):
    errors.append(f"PAGES '{missing}' tidak punya file src/pages")

index_html = open(os.path.join(ROOT, "src", "pages", "index.html"), encoding="utf-8").read()
total_words = 0
for slug, group, name, title, desc in build.PAGES:
    path = os.path.join(ROOT, "src", "pages", (slug or "index") + ".html")
    if not os.path.exists(path):
        continue
    body = open(path, encoding="utf-8").read()
    words = text_words(body)
    total_words += words
    for target in re.findall(r'href="\{\{prefix\}\}([a-z0-9-]+)/', body):
        if target not in slugs:
            errors.append(f"{slug}: tautan ke halaman yang tidak ada '{target}/'")
    if len(title) > 100:
        warnings.append(f"{slug or 'beranda'}: judul {len(title)} karakter (terlalu panjang)")
    if not 70 <= len(desc) <= 175:
        warnings.append(f"{slug or 'beranda'}: deskripsi {len(desc)} karakter (ideal 70–175)")
    if slug in SITE_PAGES:
        continue
    if words < MIN_WORDS:
        errors.append(f"{slug}: {words} kata (minimal {MIN_WORDS})")
    faq = re.search(r"<h2>Pertanyaan umum</h2>(.*?)(?=<h2>|<script|$)", body, re.S)
    pairs = re.findall(r"<p><strong>.*?</strong><br>.*?</p>", faq.group(1), re.S) if faq else []
    if len(pairs) < 2:
        errors.append(f"{slug}: bagian 'Pertanyaan umum' kurang dari 2 tanya-jawab")
    if f'href="{slug}/"' not in index_html:
        errors.append(f"{slug}: tidak ditautkan dari beranda (src/pages/index.html)")
    if slug not in build.ICONS:
        errors.append(f"{slug}: tidak punya ikon di ICONS")
    if not build.SOURCES.get(slug):
        warnings.append(f"{slug}: tanpa sumber resmi di SOURCES")

print(f"{len(build.PAGES)} halaman, {total_words} kata")
for w in warnings:
    print("peringatan:", w)
for e in errors:
    print("GAGAL:", e)
sys.exit(1 if errors else 0)
