/* Session 2 · Encoding and feature scaling on the data loaded in the site.
   Encode: categorical features → Label encoding (one code per category, 0 … k−1, in sorted order) or One-hot encoding
   (one 0/1 column per category). Scale: numerical features → Min-Max (0–1), Standardization (z-score: mean 0, std 1)
   or Robust (median 0, IQR 1). The new columns are added next to the originals (Age → Age_minmax, Department →
   Department_Sales …) and the site switches to the prepared data; "Save data" downloads it as CSV or Excel. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function bi(en, az) { return '<span class="ci-en">' + en + '</span><span class="ci-az">' + az + '</span>'; }
  function site() { return window.HRSite; }
  var mode = 'scale', method = { scale: 'minmax', encode: 'label' }, prepared = null, lastName = '';
  var METHODS = {
    scale: [['minmax', 'Min-Max', '0 – 1 · (x − min) / (max − min)'], ['z', 'Standardization', 'z-score · (x − mean) / std'], ['robust', 'Robust', '(x − median) / IQR · outliers'],],
    encode: [['label', 'Label encoding', 'one number per category · ordinal'], ['onehot', 'One-hot encoding', 'one 0/1 column per category · nominal']]
  };
  function miss(v) { return v == null || String(v).trim() === ''; }
  function num(v) { var n = Number(String(v).trim()); return miss(v) || !isFinite(n) ? NaN : n; }

  function columns() {
    var T = site().table(), out = [];
    T.head.forEach(function (h, j) {
      var vals = T.rows.map(function (r) { return r[j]; }), lv = {}, k = 0, nn = 0, ok = 0;
      vals.forEach(function (v) { if (miss(v)) return; nn++; if (!isNaN(num(v))) ok++; var s = String(v).trim(); if (!(s in lv)) { lv[s] = 1; k++; } });
      if (k < 2) return;
      var numeric = nn && ok / nn >= 0.9;
      if (numeric) out.push({ name: h, j: j, type: 'num', k: k });
      if ((!numeric && k <= 50) || (numeric && k <= 10)) out.push({ name: h, j: j, type: 'cat', k: k, coded: numeric });
    });
    return out;
  }

  function build() {
    var cs = columns(), box = $('prlist'), keep = {}, want = mode === 'scale' ? 'num' : 'cat';
    box.querySelectorAll('input:checked').forEach(function (c) { keep[c.value] = 1; });
    box.textContent = '';
    var pref = mode === 'scale' ? ['Age', 'MonthlyIncome', 'DistanceFromHome'] : ['Department', 'BusinessTravel'];
    var list = cs.filter(function (c) { return c.type === want; }), hasPref = list.some(function (c) { return pref.indexOf(c.name) >= 0; });
    list.forEach(function (c, i) {
      var lab = document.createElement('label'); lab.className = 'chk';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = c.name;
      cb.checked = Object.keys(keep).length ? !!keep[c.name] : (hasPref ? pref.indexOf(c.name) >= 0 : i < 2);
      var sp = document.createElement('span'); sp.textContent = c.name;
      var em = document.createElement('em'); em.textContent = c.type === 'cat' ? c.k + (c.coded ? ' · coded' : '') : 'num';
      lab.appendChild(cb); lab.appendChild(sp); lab.appendChild(em); box.appendChild(lab);
    });
    if (!list.length) box.innerHTML = '<p class="muted">' + (mode === 'scale' ? 'No numerical columns found.' : 'No categorical columns found.') + '</p>';
    $('prk').textContent = mode === 'scale' ? '2 · NUMERICAL FEATURES' : '2 · CATEGORICAL FEATURES';
    var mb = $('prmethods'); mb.textContent = '';
    METHODS[mode].forEach(function (m) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-m', m[0]);
      b.className = method[mode] === m[0] ? 'on' : ''; b.setAttribute('aria-pressed', method[mode] === m[0]);
      b.innerHTML = '<b>' + m[1] + '</b><span>' + esc(m[2]) + '</span>'; mb.appendChild(b);
    });
    $('prgo').textContent = mode === 'scale' ? 'Add scaled features →' : 'Add encoded features →';
    $('prdsname').textContent = site().dsName();
    count();
  }
  function setMode(m) {
    mode = m; ['scale', 'encode'].forEach(function (k) { var b = $('pm-' + k); b.classList.toggle('on', k === m); b.setAttribute('aria-pressed', k === m); });
    $('prlist').textContent = ''; build();
  }
  function chosen() { return [].map.call($('prlist').querySelectorAll('input:checked'), function (c) { return c.value; }); }
  function count() { var n = chosen().length; $('prcount').textContent = n + (n === 1 ? ' feature selected' : ' features selected'); }

  function quant(a, p) { var s = a.slice().sort(function (x, y) { return x - y; }), i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); }
  function r4(x) { return Math.round(x * 10000) / 10000; }
  function fmt(x) { return typeof x === 'number' ? (Math.abs(x) >= 1000 ? x.toLocaleString('en-US', { maximumFractionDigits: 1 }) : String(r4(x))) : esc(x); }

  function apply() {
    var msg = $('prmsg'); msg.textContent = '';
    var names = chosen(); if (!names.length) { msg.textContent = 'Select at least one feature.'; return; }
    var T = site().table(), head = T.head.slice(), rows = T.rows.map(function (r) { return r.slice(); }), m = method[mode], info = [], added = [];
    function insertCol(after, name, vals) { // put the new column right after `after` (and after earlier new ones of the same feature)
      var at = head.indexOf(after) + 1; while (at < head.length && head[at].indexOf(after + '_') === 0) at++;
      var nm = name, n = 2; while (head.indexOf(nm) >= 0) nm = name + '_' + n++;
      head.splice(at, 0, nm); rows.forEach(function (r, i) { r.splice(at, 0, vals[i]); }); added.push(nm); return nm;
    }
    names.forEach(function (nm) {
      var j = head.indexOf(nm); if (j < 0) return;
      var raw = rows.map(function (r) { return r[j]; });
      if (mode === 'scale') {
        var x = raw.map(num), ok = x.filter(function (v) { return !isNaN(v); });
        var mn = Math.min.apply(null, ok), mx = Math.max.apply(null, ok), mean = ok.reduce(function (s, v) { return s + v; }, 0) / ok.length;
        var sd = Math.sqrt(ok.reduce(function (s, v) { return s + (v - mean) * (v - mean); }, 0) / (ok.length - 1));
        var med = quant(ok, 0.5), iqr = quant(ok, 0.75) - quant(ok, 0.25);
        var f = m === 'minmax' ? function (v) { return (v - mn) / ((mx - mn) || 1); } : m === 'z' ? function (v) { return (v - mean) / (sd || 1); } : function (v) { return (v - med) / (iqr || 1); };
        var out = x.map(function (v) { return isNaN(v) ? '' : r4(f(v)); });
        var col = insertCol(nm, nm + '_' + (m === 'minmax' ? 'minmax' : m === 'z' ? 'z' : 'robust'), out);
        var o = out.filter(function (v) { return v !== ''; }), om = o.reduce(function (s, v) { return s + v; }, 0) / o.length;
        var osd = Math.sqrt(o.reduce(function (s, v) { return s + (v - om) * (v - om); }, 0) / (o.length - 1));
        info.push({ kind: 'scale', name: nm, col: col, before: [mn, mx, mean, sd], after: [Math.min.apply(null, o), Math.max.apply(null, o), om, osd], params: m === 'minmax' ? 'min = ' + fmt(mn) + ', max = ' + fmt(mx) : m === 'z' ? 'mean = ' + fmt(mean) + ', std = ' + fmt(sd) : 'median = ' + fmt(med) + ', IQR = ' + fmt(iqr) });
      } else {
        var vals = raw.map(function (v) { return miss(v) ? null : String(v).trim(); });
        var levels = vals.filter(function (v) { return v != null; }).filter(function (v, i, a) { return a.indexOf(v) === i; });
        var allNum = levels.every(function (v) { return !isNaN(num(v)); });
        levels.sort(function (a, b) { return allNum ? num(a) - num(b) : a.localeCompare(b); });
        if (m === 'label') {
          var code = {}; levels.forEach(function (v, i) { code[v] = i; });
          var c1 = insertCol(nm, nm + '_code', vals.map(function (v) { return v == null ? '' : code[v]; }));
          info.push({ kind: 'label', name: nm, cols: [c1], map: levels.map(function (v) { return [v, code[v]]; }) });
        } else {
          var cols = levels.map(function (lv) { return insertCol(nm, nm + '_' + String(lv).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, ''), vals.map(function (v) { return v == null ? '' : (v === lv ? 1 : 0); })); });
          info.push({ kind: 'onehot', name: nm, cols: cols, map: levels.map(function (v, i) { return [v, cols[i]]; }) });
        }
      }
    });
    var base = T.name.replace(/\.(csv|xlsx|tsv|txt)$/i, '').replace(/_prepared$/, '');
    prepared = { head: head, rows: rows, name: base + '_prepared' };
    lastName = prepared.name + '.csv';
    site().replace([head].concat(rows), lastName);
    render(info, added);
  }

  function render(info, added) {
    var P = prepared, h = '<p class="cik">' + (mode === 'scale' ? 'FEATURE SCALING' : 'ENCODING') + ' · ' + esc(lastName) + '</p>';
    h += '<p class="dup-done" data-noi18n>✓ ' + bi(added.length + ' new column' + (added.length === 1 ? '' : 's') + ' added: ', added.length + ' yeni sütun əlavə olundu: ') + added.map(function (c) { return '<b>' + esc(c) + '</b>'; }).join(', ') + '. ' +
      bi('All sessions now use the prepared data.', 'Bütün sessiyalar indi hazırlanmış datadan istifadə edir.') + '</p>';
    info.forEach(function (x) {
      if (x.kind === 'scale') {
        h += '<div class="pr-card"><p class="cin">' + esc(x.name) + ' → ' + esc(x.col) + '</p><p class="dg-note">' + esc(x.params) + '</p>' +
          '<table class="citbl pr-mini"><thead><tr><th></th><th>min</th><th>max</th><th>mean</th><th>std</th></tr></thead><tbody>' +
          '<tr><td>' + esc(x.name) + '</td>' + x.before.map(function (v) { return '<td>' + fmt(v) + '</td>'; }).join('') + '</tr>' +
          '<tr class="new"><td>' + esc(x.col) + '</td>' + x.after.map(function (v) { return '<td>' + fmt(v) + '</td>'; }).join('') + '</tr></tbody></table></div>';
      } else {
        h += '<div class="pr-card"><p class="cin">' + esc(x.name) + ' → ' + (x.kind === 'label' ? 'Label encoding' : 'One-hot encoding') + '</p>' +
          '<table class="citbl pr-mini"><thead><tr><th>Category</th><th>' + (x.kind === 'label' ? 'Code' : 'New column = 1') + '</th></tr></thead><tbody>' +
          x.map.slice(0, 30).map(function (p) { return '<tr><td>' + esc(p[0]) + '</td><td class="new">' + esc(p[1]) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      }
    });
    // preview: the chosen features and their new columns, first rows
    var show = [];
    info.forEach(function (x) { show.push(x.name); (x.col ? [x.col] : x.cols).forEach(function (c) { show.push(c); }); });
    show = show.slice(0, 12);
    var idx = show.map(function (c) { return P.head.indexOf(c); });
    h += '<p class="dg-h">' + bi('Preview · first 8 rows', 'Baxış · ilk 8 sətir') + '</p><div class="citw"><table class="citbl dup-t"><thead><tr>' + show.map(function (c) { return '<th' + (added.indexOf(c) >= 0 ? ' class="key"' : '') + '>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      P.rows.slice(0, 8).map(function (r) { return '<tr>' + idx.map(function (j, k) { return '<td' + (added.indexOf(show[k]) >= 0 ? ' class="key"' : '') + '>' + esc(r[j]) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="dup-act"><button id="prcsv" type="button" class="btn">Save data · CSV</button><button id="prxlsx" type="button" class="btn ghostb">Save data · Excel</button></div>';
    var out = $('prout'); out.innerHTML = h; out.hidden = false; out.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    if (!$('prbtn')) return;
    $('prbtn').addEventListener('click', function () {
      var p = $('prpanel'), open = p.hidden; p.hidden = !open; this.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { build(); setTimeout(function () { p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 30); }
    });
    $('pm-scale').addEventListener('click', function () { setMode('scale'); });
    $('pm-encode').addEventListener('click', function () { setMode('encode'); });
    $('prmethods').addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (!b) return; method[mode] = b.getAttribute('data-m'); build(); });
    $('prlist').addEventListener('change', count);
    $('prsearch').addEventListener('input', function () { var q = this.value.toLowerCase(); $('prlist').querySelectorAll('label').forEach(function (l) { l.hidden = !!q && l.textContent.toLowerCase().indexOf(q) < 0; }); });
    $('prall').addEventListener('click', function () { $('prlist').querySelectorAll('label:not([hidden]) input').forEach(function (c) { c.checked = true; }); count(); });
    $('prnone').addEventListener('click', function () { $('prlist').querySelectorAll('input').forEach(function (c) { c.checked = false; }); count(); });
    $('prgo').addEventListener('click', apply);
    $('prout').addEventListener('click', function (e) { if (e.target.id === 'prcsv') save('csv'); else if (e.target.id === 'prxlsx') save('xlsx'); });
    var wait = setInterval(function () { if (site() && site().table) { clearInterval(wait); site().onData(function () { if (site().dsName() !== lastName) { $('prout').hidden = true; prepared = null; } if (!$('prpanel').hidden) { $('prlist').textContent = ''; build(); } }); } }, 100);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
