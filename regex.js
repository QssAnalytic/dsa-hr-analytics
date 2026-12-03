/* Session 2 · Text patterns (regular expressions) without code.
   Pick a text column and one of 10 ready use cases (or write a custom pattern); the result is added as a new column
   next to the original, matches are highlighted in a preview, and "Save data" downloads the data. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function bi(en, az) { return '<span class="ci-en">' + en + '</span><span class="ci-az">' + az + '</span>'; }
  function site() { return window.HRSite; }
  function blank(v) { return v == null || /^\s*$/.test(String(v)); }

  // kind: valid → Yes/No, extract → first match (or group), replace → cleaned text
  var CASES = [
    { id: 'email_ok', name: 'Validate email', az: 'Email düzgündürmü', pat: '^[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+$', kind: 'valid', suf: 'email_valid' },
    { id: 'email', name: 'Extract email', az: 'Mətndən email çıxar', pat: '[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+', kind: 'extract', suf: 'email' },
    { id: 'domain', name: 'Email domain', az: 'Email domeni', pat: '@([\\w-]+(\\.[\\w-]+)+)', kind: 'extract', grp: 1, suf: 'domain' },
    { id: 'phone', name: 'Standardize phone', az: 'Telefonu vahid formata sal', pat: '(?:\\+?994|0)?\\D*(\\d{2})\\D*(\\d{3})\\D*(\\d{2})\\D*(\\d{2})\\b', kind: 'extract', fmt: '+994 $1 $2 $3 $4', suf: 'phone' },
    { id: 'number', name: 'Extract number', az: 'Rəqəmi çıxar (qiymət)', pat: '\\d{1,3}(?:[ ,]\\d{3})+(?:[.,]\\d+)?|\\d+(?:[.,]\\d+)?', kind: 'extract', num: true, suf: 'number' },
    { id: 'digits', name: 'Keep digits only', az: 'Yalnız rəqəmlər', pat: '\\D', kind: 'replace', repl: '', suf: 'digits' },
    { id: 'date', name: 'Extract date', az: 'Tarixi çıxar', pat: '\\b(\\d{1,2})[./-](\\d{1,2})[./-](\\d{4})\\b', kind: 'extract', fmt: '$3-$2-$1', pad: true, suf: 'date' },
    { id: 'url', name: 'Extract URL', az: 'Link çıxar', pat: 'https?://[^\\s,;]+|www\\.[^\\s,;]+', kind: 'extract', suf: 'url' },
    { id: 'spaces', name: 'Remove extra spaces', az: 'Artıq boşluqları sil', pat: '\\s{2,}|^\\s+|\\s+$', kind: 'replace', repl: ' ', trim: true, suf: 'clean' },
    { id: 'special', name: 'Remove special characters', az: 'Xüsusi simvolları sil', pat: '[^\\p{L}\\p{N}\\s]+', kind: 'replace', repl: ' ', flags: 'u', trim: true, squeeze: true, suf: 'letters' },
    { id: 'custom', name: 'Custom pattern', az: 'Öz pattern-in', pat: '', kind: 'extract', suf: 'match' }
  ];
  var col = null, cs = CASES[0], lastName = '';

  function textCols() {
    var T = site().table();
    return T.head.map(function (h, j) {
      var vals = T.rows.map(function (r) { return r[j]; }).filter(function (v) { return !blank(v); });
      var txt = vals.filter(function (v) { return isNaN(Number(String(v).trim())); }).length;
      return { name: h, j: j, text: vals.length && txt / vals.length > 0.2, ex: vals[0] };
    }).filter(function (c) { return c.text; });
  }

  function build() {
    var list = textCols(), box = $('rxcols');
    if (!list.some(function (c) { return c.name === col; })) col = list.length ? list[0].name : null;
    box.innerHTML = list.length ? list.map(function (c) {
      return '<label class="chk rx-c"><input type="radio" name="rxcol" value="' + esc(c.name) + '"' + (c.name === col ? ' checked' : '') + '><span><b>' + esc(c.name) + '</b><em>' + esc(String(c.ex).slice(0, 40)) + '</em></span></label>';
    }).join('') : '<p class="muted" data-noi18n>' + bi('No text columns in this data. Load the text sample.', 'Bu datada mətn sütunu yoxdur. Text sample-ı yükləyin.') + '</p>';
    $('rxcases').innerHTML = CASES.map(function (c, i) {
      return '<button type="button" data-c="' + c.id + '" class="' + (c === cs ? 'on' : '') + '" aria-pressed="' + (c === cs) + '"><b data-noi18n>' + (i < 10 ? (i + 1) + ' · ' : '') + bi(c.name, c.az) + '</b>' + (c.pat ? '<code>' + esc(c.pat) + '</code>' : '') + '</button>';
    }).join('');
    $('rxcustom').hidden = cs.id !== 'custom';
    $('rxds').textContent = site().dsName();
  }

  function rule() {
    if (cs.id !== 'custom') return cs;
    var kind = $('rxkind').value, pat = $('rxpat').value;
    return { id: 'custom', pat: pat, kind: kind, repl: $('rxrepl').value, flags: $('rxcase').checked ? 'i' : '', suf: kind === 'valid' ? 'match' : kind === 'replace' ? 'replaced' : 'extract' };
  }
  function run(r, v) {
    var s = blank(v) ? '' : String(v), re = new RegExp(r.pat, (r.flags || '') + (r.kind === 'replace' ? 'g' : ''));
    if (r.kind === 'valid') { var ok = re.test(s.trim()); return { out: ok ? 'Yes' : 'No', hit: ok, at: ok ? [0, s.length] : null }; }
    if (r.kind === 'replace') {
      var at = []; s.replace(re, function (m0) { var i = arguments[arguments.length - 2]; if (m0.length) at.push([i, i + m0.length]); return m0; });
      var o = s.replace(re, r.repl || ''); if (r.squeeze) o = o.replace(/\s{2,}/g, ' '); if (r.trim) o = o.trim(); return { out: o, hit: o !== s, ats: at }; }
    var m = re.exec(s); if (!m) return { out: '', hit: false };
    var o2 = r.grp ? m[r.grp] : m[0];
    if (r.fmt) { o2 = r.fmt.replace(/\$(\d)/g, function (_, k) { var g = m[k] || ''; return r.pad && g.length === 1 ? '0' + g : g; }); }
    if (r.num) { o2 = o2.replace(/\s/g, ''); o2 = Number(/,\d{1,2}$/.test(o2) ? o2.replace(/,(?=\d{1,2}$)/, '#').replace(/,/g, '').replace('#', '.') : o2.replace(/,/g, '')); }
    return { out: o2, hit: true, at: [m.index, m.index + m[0].length] };
  }
  function mark(s, at, ats) { s = blank(s) ? '' : String(s);
    if (ats && ats.length) { var o = '', p = 0; ats.forEach(function (a) { o += esc(s.slice(p, a[0])) + '<mark>' + esc(s.slice(a[0], a[1])) + '</mark>'; p = a[1]; }); return o + esc(s.slice(p)); }
    if (!at) return esc(s); return esc(s.slice(0, at[0])) + '<mark>' + esc(s.slice(at[0], at[1])) + '</mark>' + esc(s.slice(at[1])); }

  function apply() {
    var msg = $('rxmsg'); msg.textContent = '';
    if (!col) { msg.textContent = 'Select a text column.'; return; }
    var r = rule();
    if (!r.pat) { msg.textContent = 'Write a pattern.'; $('rxpat').focus(); return; }
    try { new RegExp(r.pat, r.flags || ''); } catch (e) { msg.textContent = 'Pattern error: ' + e.message; return; }
    var T = site().table(), j = T.head.indexOf(col), name = col + '_' + r.suf, k = 2;
    while (T.head.indexOf(name) >= 0) name = col + '_' + r.suf + (k++);
    var res = T.rows.map(function (row) { return run(r, row[j]); });
    var head = T.head.slice(0, j + 1).concat([name], T.head.slice(j + 1));
    var rows = T.rows.map(function (row, i) { return row.slice(0, j + 1).concat([res[i].out], row.slice(j + 1)); });
    var base = T.name.replace(/\.(csv|xlsx|tsv|txt)$/i, '').replace(/_text$/, '');
    lastName = base + '_text.csv';
    var orig = T.rows.map(function (row) { return row[j]; });
    site().replace([head].concat(rows), lastName);
    render(r, name, orig, res);
  }

  function render(r, name, orig, res) {
    var hits = res.filter(function (x) { return x.hit; }).length, n = res.length;
    var lab = r.kind === 'valid' ? bi('valid', 'düzgün') : r.kind === 'replace' ? bi('values changed', 'dəyər dəyişdi') : bi('matches found', 'tapıldı');
    var h = '<p class="cik">' + (cs.id === 'custom' ? 'CUSTOM PATTERN' : esc(cs.name).toUpperCase()) + ' · ' + esc(col) + ' → ' + esc(name) + '</p>';
    h += '<p class="rx-pat"><code>' + esc(r.pat) + '</code>' + (r.kind === 'replace' ? ' → <code>' + esc(r.repl === ' ' ? '␣' : r.repl || '""') + '</code>' : '') + (r.fmt ? ' → <code>' + esc(r.fmt) + '</code>' : '') + '</p>';
    h += '<div class="dup-kpi"><div><b>' + n.toLocaleString('en-US') + '</b><span data-noi18n>' + bi('rows', 'sətir') + '</span></div><div><b>' + hits.toLocaleString('en-US') + '</b><span data-noi18n>' + lab + '</span></div>' +
      '<div><b>' + (n - hits).toLocaleString('en-US') + '</b><span data-noi18n>' + (r.kind === 'valid' ? bi('not valid', 'düzgün deyil') : r.kind === 'replace' ? bi('unchanged', 'dəyişməyib') : bi('no match', 'tapılmadı')) + '</span></div>' +
      '<div><b>' + Math.round(hits / n * 100) + '%</b><span data-noi18n>' + bi('match rate', 'uyğunluq') + '</span></div></div>';
    h += '<div class="citw"><table class="citbl rx-t"><thead><tr><th>' + esc(col) + '</th><th>' + esc(name) + '</th></tr></thead><tbody>' +
      res.slice(0, 10).map(function (x, i) { return '<tr' + (x.hit ? '' : ' class="rx-no"') + '><td>' + mark(orig[i], x.at, x.ats) + '</td><td><b>' + esc(x.out === '' ? '—' : x.out) + '</b></td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<p class="dup-done" data-noi18n>✓ ' + bi('New column added next to ' + esc(col) + '. All sessions use the updated data.', 'Yeni sütun ' + esc(col) + ' sütununun yanına əlavə olundu. Bütün sessiyalar yenilənmiş datadan istifadə edir.') + '</p>';
    h += '<div class="dup-act"><button id="rxcsv" type="button" class="btn">Save data · CSV</button><button id="rxxlsx" type="button" class="btn ghostb">Save data · Excel</button></div>';
    var out = $('rxout'); out.innerHTML = h; out.hidden = false; out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    build();
  }

  function save(kind) {
    var T = site().table(), blob, nm = T.name.replace(/\.(csv|xlsx|tsv|txt)$/i, '');
    if (kind === 'csv') {
      var q = function (v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      blob = new Blob(['﻿' + [T.head.map(q).join(',')].concat(T.rows.map(function (r) { return r.map(q).join(','); })).join('\r\n')], { type: 'text/csv;charset=utf-8' }); nm += '.csv';
    } else { blob = new Blob([site().xlsxOf(T.head, T.rows)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); nm += '.xlsx'; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nm; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  // A small messy customer file so the tool can be tried without one's own text data.
  var SAMPLE = [['CustomerID', 'Name', 'Email', 'Phone', 'Price', 'Note', 'Website'],
    ['C001', '  Aysel   Məmmədova ', 'aysel.m@gmail.com', '+994 50 123 45 67', '1,250 AZN', 'Sifariş 12.03.2025 tarixində verildi!!', 'https://shop.az/p/101'],
    ['C002', 'Rauf Əliyev', 'rauf.aliyev@mail.ru', '050-234-56-78', '89.90 AZN', 'Çatdırılma: 5/4/2025, zəng edin', 'www.example.az'],
    ['C003', 'Nigar  Hüseynova', 'nigar@ gmail.com', '(055) 345 67 89', 'Qiymət: 420 manat', 'Geri qaytarma ### 21-04-2025', ''],
    ['C004', 'Elvin Quliyev', 'elvin.quliyev@company.az', '0703456789', '15,000.00', 'VIP müştəri :) əlaqə: elvin.q@company.az', 'https://company.az'],
    ['C005', 'Leyla Kərimova', 'leyla.kerimova@yahoo', '+994-77-456-78-90', '2 500 AZN', 'Ödəniş 01.05.2025 gecikdi', ''],
    ['C006', 'Tural   Nəsirov', 'tural_n@outlook.com', '99412 567 89 01', '320 AZN', 'Endirim kodu: SPRING25 ***', 'http://tural.dev/portfolio'],
    ['C007', 'Səbinə Rzayeva', 'sabina.rzayeva@gmail.com', '051 678 90 12', '$75', 'Zəng: 051 678 90 12, səhər', ''],
    ['C008', 'Orxan Babayev', 'orxan.babayev@@gmail.com', '+994 (10) 789 01 23', '1 200,50', 'Sifariş 30/06/2025 – 3 ədəd', 'www.orxan.az'],
    ['C009', 'Günel Abbasova', 'gunel.a@bk.ru', '0558901234', '64 AZN', 'Yeni müştəri!!! 15.07.2025', ''],
    ['C010', 'Kamran İsmayılov', 'kamran.ismayilov@company.az', '+994 50 901 23 45', '990 AZN', 'Saytdan: https://shop.az/p/245', 'https://shop.az'],
    ['C011', 'Fidan  Cəfərova', 'fidan.cafarova@gmail.com', '050 012 34 56', '45.5 AZN', 'Təkrar sifariş - 02.08.2025', ''],
    ['C012', 'Murad Həsənov', 'murad.hasanov@gmail', '70 123 45 67', '3,300 AZN', 'Korporativ ### müqavilə 10-09-2025', 'www.murad-hasanov.com']];

  function mount() {
    if (!$('rxbtn')) return;
    $('rxbtn').addEventListener('click', function () {
      var p = $('rxpanel'), open = p.hidden; p.hidden = !open; this.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { build(); setTimeout(function () { p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 30); }
    });
    $('rxcols').addEventListener('change', function (e) { if (e.target.name === 'rxcol') col = e.target.value; });
    $('rxcases').addEventListener('click', function (e) { var b = e.target.closest('[data-c]'); if (!b) return; cs = CASES.filter(function (c) { return c.id === b.getAttribute('data-c'); })[0]; build(); });
    $('rxsample').addEventListener('click', function () { col = 'Email'; site().replace(SAMPLE, 'customers_text_sample.csv'); });
    $('rxgo').addEventListener('click', apply);
    $('rxout').addEventListener('click', function (e) { if (e.target.id === 'rxcsv') save('csv'); else if (e.target.id === 'rxxlsx') save('xlsx'); });
    var wait = setInterval(function () { if (site() && site().table) { clearInterval(wait); site().onData(function () { if (site().dsName() !== lastName) $('rxout').hidden = true; if (!$('rxpanel').hidden) build(); }); } }, 100);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
