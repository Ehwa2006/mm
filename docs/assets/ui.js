/* Umum: format angka dengan titik ribuan, tampilan Won/Rupiah */
function won(n) { return '₩' + Math.round(n).toLocaleString('id-ID'); }
function minus(n) { return n > 0 ? '− ' + won(n) : won(0); }
function rp(n) { return 'Rp' + Math.round(n).toLocaleString('id-ID'); }
function num(el) {
  if (el.type === 'number') return +el.value || 0;
  var v = String(el.value).trim();
  // Kolom desimal (mis. kurs): "11.9" juga diterima sebagai 11,9 jika hanya ada satu titik dan tanpa koma.
  if (el.getAttribute('inputmode') === 'decimal' && v.indexOf(',') === -1 && /^\d*\.\d+$/.test(v)) return +v || 0;
  // Format Indonesia: titik = ribuan, koma = desimal
  return +v.replace(/[^0-9,]/g, '').replace(',', '.') || 0;
}
document.querySelectorAll('input[data-money]').forEach(function (el) {
  el.addEventListener('input', function () {
    var v = el.value.replace(/[^0-9]/g, '');
    el.value = v ? (+v).toLocaleString('id-ID') : '';
  });
});

(function () {
  var ICON_WA = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.9 11.9 0 0 0 4.5 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>';
  var ICON_COPY = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
  var path = location.pathname;
  var store = {
    get: function (k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* abaikan */ } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { /* abaikan */ } }
  };

  function toast(text) {
    var t = document.querySelector('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = text; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast('Tersalin'); }, function () { toast('Gagal menyalin'); });
    } else {
      var ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); toast('Tersalin'); } catch (e) { toast('Gagal menyalin'); }
      document.body.removeChild(ta);
    }
  }
  function waLink(text) { return 'https://wa.me/?text=' + encodeURIComponent(text); }
  var pageUrl = (document.querySelector('link[rel=canonical]') || {}).href || location.href;
  var title = document.querySelector('h1') ? document.querySelector('h1').textContent.trim() : document.title;

  /* 1. Simpan isian kalkulator di perangkat ini, supaya tetap ada saat kembali */
  var form = document.querySelector('main form:not([data-no-store])');
  var key = 'hgk:form:' + path;
  if (form) {
    var fields = form.querySelectorAll('input[id], select[id]');
    var saved = store.get(key);
    if (saved) {
      fields.forEach(function (el) {
        if (!(el.id in saved)) return;
        if (el.type === 'checkbox') el.checked = !!saved[el.id]; else el.value = saved[el.id];
      });
    }
    /* Isian dari tautan (mis. dari Catatan Jam Kerja): ?hourly=10320&ot=12 — menimpa isian tersimpan */
    var params = new URLSearchParams(location.search), fromLink = false;
    fields.forEach(function (el) {
      if (!params.has(el.id)) return;
      var v = params.get(el.id);
      if (el.type === 'checkbox') el.checked = v === '1' || v === 'true';
      else if (el.hasAttribute('data-money')) el.value = (+String(v).replace(/[^0-9.]/g, '') || 0).toLocaleString('id-ID');
      else if (el.type === 'number') el.value = String(+v || 0);
      else el.value = v;
      fromLink = true;
    });
    var save = function () {
      var data = {};
      fields.forEach(function (el) { data[el.id] = el.type === 'checkbox' ? el.checked : el.value; });
      store.set(key, data);
    };
    form.addEventListener('input', save);
    form.addEventListener('change', save);
    var tools = document.createElement('div');
    tools.className = 'form-tools';
    var onlyChecks = Array.prototype.every.call(fields, function (el) { return el.type === 'checkbox'; });
    tools.innerHTML = '<button type="button" class="btn btn-ghost">' + (onlyChecks ? '↺ Hapus semua centang' : '↺ Kembalikan ke contoh') + '</button>';
    tools.querySelector('button').addEventListener('click', function () { store.del(key); location.reload(); });
    form.appendChild(tools);
    if (fromLink) {
      save();
      if (history.replaceState) history.replaceState(null, '', path + location.hash);
      setTimeout(function () { toast('Angka dari catatan jam kerja sudah diisi'); }, 300);
    }
  }

  /* 2. Tombol bagikan hasil ke WhatsApp dan salin hasil */
  document.querySelectorAll('main .result').forEach(function (card) {
    var bar = document.createElement('div');
    bar.className = 'result-actions';
    bar.innerHTML = '<a class="btn btn-wa" target="_blank" rel="noopener">' + ICON_WA + 'Kirim hasil ke WhatsApp</a>' +
      '<button type="button" class="btn">' + ICON_COPY + 'Salin hasil</button>';
    card.appendChild(bar);
    function resultText() {
      var clone = card.cloneNode(true);
      clone.querySelectorAll('.result-actions, .hint, .btn, script').forEach(function (n) { n.remove(); });
      var lines = [];
      clone.querySelectorAll('p, tr').forEach(function (n) {
        var t = n.tagName === 'TR'
          ? Array.prototype.map.call(n.cells, function (c) { return c.textContent.trim(); }).join(': ')
          : n.textContent.trim();
        if (t) lines.push(t);
      });
      return title + '\n' + lines.join('\n') + '\n\nHitung sendiri: ' + pageUrl;
    }
    var wa = bar.querySelector('a');
    wa.addEventListener('click', function () { wa.href = waLink(resultText()); });
    wa.href = waLink(title + ' ' + pageUrl);
    bar.querySelector('button').addEventListener('click', function () { copy(resultText()); });
  });

  /* 3. Bagikan halaman */
  document.querySelectorAll('.share').forEach(function (box) {
    box.querySelector('.share-wa').href = waLink(title + '\n' + pageUrl);
    box.querySelector('.share-copy').addEventListener('click', function () { copy(pageUrl); });
  });

  /* 4. Riwayat kalkulator yang baru dipakai (untuk beranda) */
  if (form && path !== '/') {
    var recent = (store.get('hgk:recent') || []).filter(function (r) { return r.p !== path; });
    recent.unshift({ p: path, t: title.split(':')[0].replace(/\(.*?\)/g, '').trim().slice(0, 40) });
    store.set('hgk:recent', recent.slice(0, 4));
  }
  var recentBox = document.querySelector('.recent');
  if (recentBox) {
    var list = store.get('hgk:recent') || [];
    if (list.length) {
      recentBox.innerHTML = '<span class="label">Terakhir dipakai:</span> ' + list.map(function (r) {
        var a = document.createElement('a'); a.className = 'chip'; a.href = r.p; a.textContent = r.t;
        return a.outerHTML;
      }).join(' ');
    }
  }

  /* 5. Pencarian di beranda */
  var search = document.querySelector('#cari');
  if (search) {
    var cards = document.querySelectorAll('.tools a');
    var empty = document.querySelector('.no-result');
    search.addEventListener('input', function () {
      var q = search.value.toLowerCase().trim();
      var shown = 0;
      cards.forEach(function (c) {
        var hit = !q || (c.textContent + ' ' + (c.dataset.q || '')).toLowerCase().indexOf(q) !== -1;
        c.style.display = hit ? '' : 'none';
        if (hit) shown++;
      });
      document.querySelectorAll('.tools').forEach(function (g) {
        var visible = Array.prototype.some.call(g.children, function (c) { return c.style.display !== 'none'; });
        var h = g.previousElementSibling;
        g.style.display = visible ? '' : 'none';
        if (h && h.tagName === 'H2') h.style.display = visible ? '' : 'none';
      });
      if (empty) empty.style.display = shown ? 'none' : 'block';
    });
  }

  /* 6. Hasil melayang: menampilkan angka hasil saat kartu hasil belum terlihat (form panjang di ponsel) */
  var firstResult = document.querySelector('main .result');
  var bigEl = firstResult && firstResult.querySelector('.big');
  if (bigEl && 'IntersectionObserver' in window) {
    var pill = document.createElement('button');
    pill.type = 'button'; pill.className = 'float-result';
    var label = (firstResult.querySelector('p') || {}).textContent || 'Hasil';
    pill.innerHTML = '<span class="fr-label"></span><b class="fr-value"></b><span class="fr-go">Lihat ↓</span>';
    pill.querySelector('.fr-label').textContent = label.trim();
    document.body.appendChild(pill);
    var sync = function () { pill.querySelector('.fr-value').textContent = bigEl.textContent; };
    sync();
    new MutationObserver(sync).observe(bigEl, { childList: true, characterData: true, subtree: true });
    var formEl = document.querySelector('main form');
    var resultVisible = true, formVisible = false;
    var update = function () {
      var on = formVisible && !resultVisible;
      pill.classList.toggle('show', on);
      document.body.classList.toggle('float-on', on);
    };
    new IntersectionObserver(function (e) { resultVisible = e[0].isIntersecting; update(); }).observe(bigEl);
    if (formEl) new IntersectionObserver(function (e) { formVisible = e[0].isIntersecting; update(); }).observe(formEl);
    pill.addEventListener('click', function () { firstResult.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }

  /* 7. Tombol kembali ke atas */
  var top = document.createElement('button');
  top.className = 'to-top'; top.type = 'button'; top.setAttribute('aria-label', 'Kembali ke atas'); top.textContent = '↑';
  top.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
  document.body.appendChild(top);
  window.addEventListener('scroll', function () { top.classList.toggle('show', window.scrollY > 600); }, { passive: true });

  /* 8. Aplikasi: service worker (bisa dibuka offline) dan tombol pasang ke layar utama */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || /[?&]sw=1\b/.test(location.search))) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () { /* abaikan */ }); });
  }
  var installEvent = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    installEvent = e;
    if (document.querySelector('.install-app')) return;
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'btn install-app';
    btn.textContent = '📲 Pasang di layar utama';
    btn.addEventListener('click', function () {
      if (!installEvent) return;
      installEvent.prompt();
      installEvent.userChoice.then(function () { installEvent = null; btn.remove(); });
    });
    var box = document.querySelector('.share .row') || document.querySelector('footer');
    if (box) box.appendChild(btn);
  });
  window.addEventListener('appinstalled', function () {
    var b = document.querySelector('.install-app'); if (b) b.remove();
  });
})();
