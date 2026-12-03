/* Session 2 · Data quality: missing value imputation and outlier treatment on the data loaded in the site.
   Missing values — numerical: Mean, Median, Mode, Constant, Drop rows; categorical: Mode, Constant, Drop rows.
   Outliers — detection: IQR rule (below Q1 − 1.5·IQR or above Q3 + 1.5·IQR) or Z-score (|z| > 3);
   treatment: Cap (coerce to the bounds), Remove rows, Replace with median, Log transform (log(1 + x)).
   The changes are applied to the chosen columns, the site switches to the cleaned data and "Save data" downloads it. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function bi(en, az) { return '<span class="ci-en">' + en + '</span><span class="ci-az">' + az + '</span>'; }
  function site() { return window.HRSite; }
  function miss(v) { return v == null || /^\s*$|^(na|nan|null|none|n\/a)$/i.test(String(v).trim()); }
  function num(v) { if (miss(v)) return NaN; var n = Number(String(v).trim()); return isFinite(n) ? n : NaN; }
  function r4(x) { return Math.round(x * 10000) / 10000; }
  function fmt(x) { return typeof x === 'number' ? (Math.abs(x) >= 1000 ? x.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(r4(x))) : esc(x); }
  function quant(s, p) { var i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); }

  var mode = 'miss', meth = { miss: 'median', out: 'cap' }, detect = 'iqr', lastName = '';
  var M = {
    miss: [['mean', 'Mean', 'numerical · sensitive to outliers'], ['median', 'Median', 'numerical · robust to outliers'], ['mode', 'Mode (most frequent)', 'numerical or categorical'],
      ['constant', 'Constant value', 'a value you type, e.g. 0 or Unknown'], ['drop', 'Drop rows', 'remove rows with a missing value']],
    out: [['cap', 'Cap (coerce)', 'values beyond the bounds are set to the bound'], ['remove', 'Remove rows', 'drop the rows with an outlier'],
      ['median', 'Replace with median', 'outliers become the median'], ['log', 'Log transform', 'log(1 + x) on the whole column · reduces a long right tail']]
  };

  function cols() {
    var T = site().table();
    return T.head.map(function (h, j) {
      var raw = T.rows.map(function (r) { return r[j]; }), m = 0, nn = 0, ok = 0, lv = {}, k = 0;
      raw.forEach(function (v) { if (miss(v)) { m++; return; } nn++; if (!isNaN(num(v))) ok++; var s = String(v).trim(); if (!(s in lv)) { lv[s] = 1; k++; } });
      var numeric = nn > 0 && ok / nn >= 0.9, out = 0, b = null;
      if (numeric && k > 10) { b = bounds(raw.map(num).filter(function (v) { return !isNaN(v); })); raw.forEach(function (v) { var x = num(v); if (!isNaN(x) && (x < b.lo || x > b.hi)) out++; }); }
      return { name: h, j: j, numeric: numeric, k: k, missing: m, outliers: out, b: b };
    });
  }
  function bounds(a) {
    var s = a.slice().sort(function (x, y) { return x - y; });
    if (detect === 'iqr') { var q1 = quant(s, 0.25), q3 = quant(s, 0.75), iqr = q3 - q1; return { lo: q1 - 1.5 * iqr, hi: q3 + 1.5 * iqr, how: 'Q1 = ' + fmt(q1) + ', Q3 = ' + fmt(q3) + ', IQR = ' + fmt(iqr) }; }
    var m = 0; a.forEach(function (v) { m += v; }); m /= a.length; var sd = 0; a.forEach(function (v) { sd += (v - m) * (v - m); }); sd = Math.sqrt(sd / (a.length - 1));
    return { lo: m - 3 * sd, hi: m + 3 * sd, how: 'mean = ' + fmt(m) + ', std = ' + fmt(sd) };
  }

  function build() {
    var cs = cols(), box = $('dqlist2'), keep = {}, had = false;
    box.querySelectorAll('input').forEach(function (c) { had = true; if (c.checked) keep[c.value] = 1; });
    box.textContent = '';
    var list = mode === 'miss' ? cs.filter(function (c) { return c.missing > 0; }) : cs.filter(function (c) { return c.outliers > 0; });
    list.forEach(function (c) {
      var lab = document.createElement('label'); lab.className = 'chk';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = c.name; cb.checked = had ? !!keep[c.name] : true;
      var sp = document.createElement('span'); sp.textContent = c.name;
      var em = document.createElement('em'); em.textContent = (mode === 'miss' ? c.missing : c.outliers) + (c.numeric ? '' : ' · cat');
      lab.appendChild(cb); lab.appendChild(sp); lab.appendChild(em); box.appendChild(lab);
    });
    if (!list.length) box.innerHTML = '<p class="muted">' + (mode === 'miss' ? 'No missing values in this data. ✓' : 'No outliers found with this rule. ✓') + '</p>';
    $('dqk2').textContent = mode === 'miss' ? '2 · FEATURES WITH MISSING VALUES' : '2 · FEATURES WITH OUTLIERS';
    var mb = $('dqmethods'); mb.textContent = '';
    M[mode].forEach(function (m) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-m', m[0]); b.className = meth[mode] === m[0] ? 'on' : ''; b.setAttribute('aria-pressed', meth[mode] === m[0]);
      b.innerHTML = '<b>' + m[1] + '</b><span>' + esc(m[2]) + '</span>'; mb.appendChild(b);
    });
    $('dqconst').hidden = !(mode === 'miss' && meth.miss === 'constant');
    $('dqdetect').hidden = mode !== 'out';
    ['iqr', 'z'].forEach(function (k) { var b = $('dd-' + k); b.classList.toggle('on', detect === k); b.setAttribute('aria-pressed', detect === k); });
    $('dqgo').textContent = mode === 'miss' ? 'Impute missing values →' : 'Treat outliers →';
    $('dqds').textContent = site().dsName();
    count();
  }
  function setMode(m) { mode = m; ['miss', 'out'].forEach(function (k) { var b = $('qm-' + k); b.classList.toggle('on', k === m); b.setAttribute('aria-pressed', k === m); }); $('dqlist2').textContent = ''; build(); }
  function chosen() { return [].map.call($('dqlist2').querySelectorAll('input:checked'), function (c) { return c.value; }); }
  function count() { var n = chosen().length; $('dqcount2').textContent = n + (n === 1 ? ' feature selected' : ' features selected'); }

  function apply() {
    var msg = $('dqmsg2'); msg.textContent = '';
    var names = chosen(); if (!names.length) { msg.textContent = 'Select at least one feature.'; return; }
    var T = site().table(), head = T.head, rows = T.rows.map(function (r) { return r.slice(); }), info = [], drop = {}, m = meth[mode];
    var byName = {}; cols().forEach(function (c) { byName[c.name] = c; });
    if (mode === 'miss' && m === 'constant' && $('dqconstv').value.trim() === '') { msg.textContent = 'Type the constant value.'; $('dqconstv').focus(); return; }
    names.forEach(function (nm) {
      var c = byName[nm]; if (!c) return; var j = c.j, raw = rows.map(function (r) { return r[j]; });
      if (mode === 'miss') {
        var idx = []; raw.forEach(function (v, i) { if (miss(v)) idx.push(i); });
        if (m === 'drop') { idx.forEach(function (i) { drop[i] = 1; }); info.push({ name: nm, n: idx.length, what: bi('rows dropped', 'sətir silindi') }); return; }
        var fill, xs = raw.filter(function (v) { return !miss(v); });
        if (m === 'constant') { var cv = $('dqconstv').value.trim(); fill = c.numeric && !isNaN(num(cv)) ? num(cv) : cv; }
        else if (m === 'mode') { var cnt = {}, best = null; xs.forEach(function (v) { var k = String(v).trim(); cnt[k] = (cnt[k] || 0) + 1; if (best == null || cnt[k] > cnt[best]) best = k; }); fill = c.numeric ? num(best) : best; }
        else if (!c.numeric) { // categorical: mean / median are not possible, use the most frequent category
          var cn = {}, bs = null; xs.forEach(function (v) { var k = String(v).trim(); cn[k] = (cn[k] || 0) + 1; if (bs == null || cn[k] > cn[bs]) bs = k; });
          idx.forEach(function (i) { rows[i][j] = bs; });
          info.push({ name: nm, n: idx.length, what: bi('values filled with ', 'dəyər dolduruldu: ') + '<b>' + esc(bs) + '</b> (mode · ' + bi('categorical column', 'kateqorik sütun') + ')' }); return; }
        else { var a = xs.map(num).sort(function (x, y) { return x - y; }); fill = m === 'mean' ? r4(a.reduce(function (s, v) { return s + v; }, 0) / a.length) : quant(a, 0.5); }
        idx.forEach(function (i) { rows[i][j] = fill; });
        info.push({ name: nm, n: idx.length, what: bi('values filled with ', 'dəyər dolduruldu: ') + '<b>' + fmt(fill) + '</b>' + ' (' + (m === 'constant' ? 'constant' : m) + ')' });
      } else {
        var x = raw.map(num), ok = x.filter(function (v) { return !isNaN(v); }), b = bounds(ok), oi = [];
        x.forEach(function (v, i) { if (!isNaN(v) && (v < b.lo || v > b.hi)) oi.push(i); });
        var rng = bi('bounds ', 'sərhədlər ') + fmt(r4(b.lo)) + ' … ' + fmt(r4(b.hi)) + ' (' + (detect === 'iqr' ? '1.5 × IQR' : '|z| > 3') + '; ' + b.how + ')';
        if (m === 'remove') { oi.forEach(function (i) { drop[i] = 1; }); info.push({ name: nm, n: oi.length, what: bi('rows with an outlier removed', 'outlier olan sətir silindi'), rng: rng }); return; }
        if (m === 'log') {
          if (Math.min.apply(null, ok) <= -1) { info.push({ name: nm, n: 0, what: bi('skipped: log needs values above −1', 'ötürüldü: log üçün dəyərlər −1-dən böyük olmalıdır'), skip: true }); return; }
          x.forEach(function (v, i) { if (!isNaN(v)) rows[i][j] = r4(Math.log1p(v)); });
          var after = x.filter(function (v) { return !isNaN(v); }).map(Math.log1p), b2 = bounds(after), left = after.filter(function (v) { return v < b2.lo || v > b2.hi; }).length;
          info.push({ name: nm, n: oi.length, what: bi('column log-transformed; outliers left: ', 'sütuna log tətbiq olundu; qalan outlier: ') + '<b>' + left + '</b>', rng: rng }); return;
        }
        var s = ok.slice().sort(function (p, q) { return p - q; }), med = quant(s, 0.5);
        oi.forEach(function (i) { rows[i][j] = m === 'cap' ? r4(x[i] < b.lo ? b.lo : b.hi) : med; });
        info.push({ name: nm, n: oi.length, what: m === 'cap' ? bi('values capped to the bounds', 'dəyər sərhədə çəkildi') : bi('values replaced with the median ', 'dəyər median ilə əvəzləndi: ') + '<b>' + fmt(med) + '</b>', rng: rng });
      }
    });
    var keepRows = rows.filter(function (r, i) { return !drop[i]; });
    var base = T.name.replace(/\.(csv|xlsx|tsv|txt)$/i, '').replace(/_clean$/, '');
    lastName = base + '_clean.csv';
    site().replace([head].concat(keepRows), lastName);
    render(info, T.rows.length, keepRows.length);
  }

  function render(info, n0, n1) {
    var h = '<p class="cik">' + (mode === 'miss' ? 'MISSING VALUE IMPUTATION' : 'OUTLIER TREATMENT') + ' · ' + esc(lastName) + '</p>';
    h += '<div class="dup-kpi"><div><b>' + n0.toLocaleString('en-US') + '</b><span data-noi18n>' + bi('rows before', 'əvvəl sətir') + '</span></div><div><b>' + n1.toLocaleString('en-US') + '</b><span data-noi18n>' + bi('rows after', 'sonra sətir') + '</span></div>' +
      '<div><b>' + info.filter(function (x) { return !x.skip; }).length + '</b><span data-noi18n>' + bi('features treated', 'emal olunan sütun') + '</span></div><div><b>' + info.reduce(function (s, x) { return s + (x.skip ? 0 : x.n); }, 0).toLocaleString('en-US') + '</b><span data-noi18n>' + bi(mode === 'miss' ? 'missing values handled' : 'outliers handled', mode === 'miss' ? 'çatışmayan dəyər emal olundu' : 'outlier emal olundu') + '</span></div></div>';
    h += '<div class="citw"><table class="citbl dup-t"><thead><tr><th>Feature</th><th>' + (mode === 'miss' ? 'Missing' : 'Outliers') + '</th><th>Result</th>' + (mode === 'out' ? '<th>Detection</th>' : '') + '</tr></thead><tbody>' +
      info.map(function (x) { return '<tr' + (x.skip ? ' class="dup"' : '') + '><td><b>' + esc(x.name) + '</b></td><td>' + x.n.toLocaleString('en-US') + '</td><td data-noi18n>' + x.what + '</td>' + (mode === 'out' ? '<td data-noi18n class="dq-rng">' + (x.rng || '') + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table></div>';
    h += '<p class="dup-done" data-noi18n>✓ ' + bi('All sessions now use the cleaned data.', 'Bütün sessiyalar indi təmizlənmiş datadan istifadə edir.') + '</p>';
    h += '<div class="dup-act"><button id="dqcsv" type="button" class="btn">Save data · CSV</button><button id="dqxlsx" type="button" class="btn ghostb">Save data · Excel</button></div>';
    var out = $('dqout2'); out.innerHTML = h; out.hidden = false; out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    build();
  }

  function save(kind) {
    var T = site().table(), blob, name = T.name.replace(/\.(csv|xlsx|tsv|txt)$/i, '');
    if (kind === 'csv') {
      var q = function (v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      blob = new Blob(['﻿' + [T.head.map(q).join(',')].concat(T.rows.map(function (r) { return r.map(q).join(','); })).join('\r\n')], { type: 'text/csv;charset=utf-8' }); name += '.csv';
    } else { blob = new Blob([site().xlsxOf(T.head, T.rows)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); name += '.xlsx'; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function mount() {
    if (!$('dq2btn')) return;
    $('dq2btn').addEventListener('click', function () {
      var p = $('dq2panel'), open = p.hidden; p.hidden = !open; this.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { build(); setTimeout(function () { p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 30); }
    });
    $('qm-miss').addEventListener('click', function () { setMode('miss'); });
    $('qm-out').addEventListener('click', function () { setMode('out'); });
    $('dd-iqr').addEventListener('click', function () { detect = 'iqr'; $('dqlist2').textContent = ''; build(); });
    $('dd-z').addEventListener('click', function () { detect = 'z'; $('dqlist2').textContent = ''; build(); });
    $('dqmethods').addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (!b) return; meth[mode] = b.getAttribute('data-m'); build(); });
    $('dqlist2').addEventListener('change', count);
    $('dqall2').addEventListener('click', function () { $('dqlist2').querySelectorAll('input').forEach(function (c) { c.checked = true; }); count(); });
    $('dqnone2').addEventListener('click', function () { $('dqlist2').querySelectorAll('input').forEach(function (c) { c.checked = false; }); count(); });
    $('dqgo').addEventListener('click', apply);
    $('dqout2').addEventListener('click', function (e) { if (e.target.id === 'dqcsv') save('csv'); else if (e.target.id === 'dqxlsx') save('xlsx'); });
    var wait = setInterval(function () { if (site() && site().table) { clearInterval(wait); site().onData(function () { if (site().dsName() !== lastName) $('dqout2').hidden = true; if (!$('dq2panel').hidden) { $('dqlist2').textContent = ''; build(); } }); } }, 100);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
