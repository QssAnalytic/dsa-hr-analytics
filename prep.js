/* Session 2 · Encoding and feature scaling, one feature at a time (same workflow as Data quality).
   Each feature row has its own button (Encode / Scale) that opens an editor under the row: pick the method and see a preview.
   Encoding (categorical features): Label encoding (0 … k−1, sorted) or One-hot encoding (one 0/1 column per category).
   Scaling (numerical features): Min-Max (0–1), Standardization (z-score: mean 0, std 1) or Robust ((x − median) / IQR).
   Apply stores the plan (✓, Edit, ×). "Complete encoding" / "Complete scaling" adds all the new columns at once, next to their
   originals (Age → Age_minmax, Department → Department_Sales …); the site switches to the prepared data and Save data downloads it. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function bi(en, az) { return '<span class="ci-en">' + en + '</span><span class="ci-az">' + az + '</span>'; }
  function site() { return window.HRSite; }
  function miss(v) { return v == null || String(v).trim() === ''; }
  function num(v) { var n = Number(String(v).trim()); return miss(v) || !isFinite(n) ? NaN : n; }
  function quant(s, p) { var i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); }
  function r4(x) { return Math.round(x * 10000) / 10000; }
  function fmt(x) { return typeof x === 'number' ? (Math.abs(x) >= 1000 ? x.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(r4(x))) : esc(x); }

  var mode = 'encode', plans = { encode: {}, scale: {} }, openF = null, draft = null, CS = [], lastName = '', done = null;
  var M = {
    encode: [['label', 'Label encoding', 'one number per category (0 … k−1) · ordinal data'], ['onehot', 'One-hot encoding', 'one 0/1 column per category · nominal data']],
    scale: [['minmax', 'Min-Max', '0 – 1 · (x − min) / (max − min)'], ['z', 'Standardization', 'z-score · (x − mean) / std'], ['robust', 'Robust', '(x − median) / IQR · with outliers']]
  };
  var SUF = { minmax: 'minmax', z: 'z', robust: 'robust' };

  function columns() {
    var T = site().table(), out = [];
    T.head.forEach(function (h, j) {
      var vals = T.rows.map(function (r) { return r[j]; }), lv = {}, k = 0, nn = 0, ok = 0;
      vals.forEach(function (v) { if (miss(v)) return; nn++; if (!isNaN(num(v))) ok++; var s = String(v).trim(); if (!(s in lv)) { lv[s] = 1; k++; } });
      if (k < 2) return;
      var numeric = nn && ok / nn >= 0.9, c = { name: h, j: j, k: k, numeric: numeric, nn: nn };
      if (numeric) { var a = vals.map(num).filter(function (v) { return !isNaN(v); }), s = a.slice().sort(function (x, y) { return x - y; }), mean = 0; a.forEach(function (v) { mean += v; }); mean /= a.length;
        var sd = 0; a.forEach(function (v) { sd += (v - mean) * (v - mean); }); sd = Math.sqrt(sd / Math.max(1, a.length - 1));
        c.st = { min: s[0], max: s[s.length - 1], mean: mean, sd: sd, med: quant(s, 0.5), iqr: quant(s, 0.75) - quant(s, 0.25) }; }
      c.enc = (!numeric && k <= 50) || (numeric && k <= 10); c.sc = numeric;
      out.push(c);
    });
    return out;
  }
  function colOf(n) { return CS.filter(function (c) { return c.name === n; })[0]; }
  function rawOf(c) { return site().table().rows.map(function (r) { return r[c.j]; }); }
  function levelsOf(c) {
    var vals = rawOf(c).map(function (v) { return miss(v) ? null : String(v).trim(); });
    var lv = vals.filter(function (v) { return v != null; }).filter(function (v, i, a) { return a.indexOf(v) === i; }), allNum = lv.every(function (v) { return !isNaN(num(v)); });
    lv.sort(function (a, b) { return allNum ? num(a) - num(b) : a.localeCompare(b); }); return { vals: vals, lv: lv };
  }
  // one feature: the new columns [{name, vals}] and a description
  function one(c, p) {
    if (mode === 'encode' || p.kind === 'encode') {
      var L = levelsOf(c);
      if (p.m === 'label') { var code = {}; L.lv.forEach(function (v, i) { code[v] = i; });
        return { cols: [{ name: c.name + '_code', vals: L.vals.map(function (v) { return v == null ? '' : code[v]; }) }], map: L.lv.map(function (v) { return [v, code[v]]; }), what: 'Label · ' + L.lv.length + ' codes (0 … ' + (L.lv.length - 1) + ')' }; }
      var cols = L.lv.map(function (lv) { return { name: c.name + '_' + String(lv).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, ''), vals: L.vals.map(function (v) { return v == null ? '' : (v === lv ? 1 : 0); }) }; });
      return { cols: cols, map: L.lv.map(function (v, i) { return [v, cols[i].name]; }), what: 'One-hot · ' + cols.length + ' new columns' };
    }
    var s = c.st, m = p.m, f = m === 'minmax' ? function (v) { return (v - s.min) / ((s.max - s.min) || 1); } : m === 'z' ? function (v) { return (v - s.mean) / (s.sd || 1); } : function (v) { return (v - s.med) / (s.iqr || 1); };
    var out = rawOf(c).map(function (v) { var x = num(v); return isNaN(x) ? '' : r4(f(x)); }), o = out.filter(function (v) { return v !== ''; }), om = o.reduce(function (a, v) { return a + v; }, 0) / o.length;
    var osd = Math.sqrt(o.reduce(function (a, v) { return a + (v - om) * (v - om); }, 0) / Math.max(1, o.length - 1));
    return { cols: [{ name: c.name + '_' + SUF[m], vals: out }], before: [s.min, s.max, s.mean, s.sd], after: [Math.min.apply(null, o), Math.max.apply(null, o), om, osd],
      params: m === 'minmax' ? 'min = ' + fmt(s.min) + ', max = ' + fmt(s.max) : m === 'z' ? 'mean = ' + fmt(r4(s.mean)) + ', std = ' + fmt(r4(s.sd)) : 'median = ' + fmt(s.med) + ', IQR = ' + fmt(s.iqr),
      what: { minmax: 'Min-Max', z: 'Standardization', robust: 'Robust' }[m] + ' → ' + c.name + '_' + SUF[m] };
  }

  // encoding: text categories first, then number-coded ones (Education 1–5 …), which are already numbers
  function list() { var L = CS.filter(function (c) { return mode === 'encode' ? c.enc : c.sc; }); return mode === 'encode' ? L.filter(function (c) { return !c.numeric; }).concat(L.filter(function (c) { return c.numeric; })) : L; }
  function work() {
    var W = $('prwork'), P = plans[mode], n = Object.keys(P).length, enc = mode === 'encode', L = list();
    var h = '<div class="tw"><table class="ot dqw"><thead><tr><th>Feature</th>' + (enc ? '<th class="n">Categories</th><th>Examples</th>' : '<th class="n">min</th><th class="n">max</th><th class="n">mean</th><th class="n">std</th>') + '<th>Plan</th><th></th></tr></thead><tbody>';
    if (!L.length) h += '<tr><td colspan="7" class="muted">' + (enc ? 'No categorical columns in this data.' : 'No numerical columns in this data.') + '</td></tr>';
    L.forEach(function (c) {
      var p = P[c.name], open = openF === c.name;
      var btn = p ? '<button type="button" class="dqb ghost" data-act="open" data-f="' + esc(c.name) + '">Edit</button> <button type="button" class="dqx" data-act="unplan" data-f="' + esc(c.name) + '" title="Remove this plan" aria-label="Remove the plan for ' + esc(c.name) + '">×</button>'
        : '<button type="button" class="dqb" data-act="open" data-f="' + esc(c.name) + '">' + (enc ? 'Encode' : 'Scale') + '</button>';
      var cells = enc ? '<td class="n"><b>' + c.k + '</b></td><td class="muted">' + esc(levelsOf(c).lv.slice(0, 3).join(', ')) + (c.k > 3 ? ' …' : '') + (c.numeric ? ' · coded' : '') + '</td>'
        : ['min', 'max', 'mean', 'sd'].map(function (k) { return '<td class="n">' + fmt(r4(c.st[k])) + '</td>'; }).join('');
      h += '<tr class="' + (p ? 'dq-done' : '') + (open ? ' dq-open' : '') + '"><td><b>' + esc(c.name) + '</b></td>' + cells + '<td class="dq-plan">' + (p ? '<span class="dq-ok">✓</span> ' + esc(p.label) : '') + '</td><td class="dq-act">' + (open ? '' : btn) + '</td></tr>';
      if (open) h += '<tr class="dq-edrow"><td colspan="' + (enc ? 5 : 7) + '">' + editor(c) + '</td></tr>';
    });
    h += '</tbody></table></div><div class="dq-done-bar"><p class="muted">' + (n ? n + (n === 1 ? ' feature ready: ' : ' features ready: ') + Object.keys(P).map(esc).join(', ') : 'Choose a feature and click ' + (enc ? 'Encode' : 'Scale') + '. Do one, a few or all.') + '</p>' +
      '<button type="button" class="btn" data-act="complete"' + (n ? '' : ' disabled') + '>' + (enc ? 'Complete encoding →' : 'Complete scaling →') + '</button></div>';
    W.innerHTML = h;
  }
  function editor(c) {
    var d = draft, r = one(c, d), enc = mode === 'encode';
    var h = '<div class="dq-ed"><div class="dq-edc"><p class="dpk">METHOD · ' + esc(c.name) + '</p><div class="pr-methods dq-ms">' + M[mode].map(function (m) {
      return '<button type="button" data-act="m" data-v="' + m[0] + '" class="' + (d.m === m[0] ? 'on' : '') + '" aria-pressed="' + (d.m === m[0]) + '"><b>' + m[1] + '</b><span>' + esc(m[2]) + '</span></button>'; }).join('') + '</div>';
    if (enc && d.m === 'onehot' && c.k > 12) h += '<p class="dq-tip">' + c.k + ' categories → ' + c.k + ' new columns. With many categories one-hot makes the table very wide.</p>';
    if (enc && d.m === 'label' && !c.numeric) h += '<p class="dq-tip">Label codes follow alphabetical order. Use them when the categories have a real order (Low &lt; Medium &lt; High); for names without order (departments) one-hot is safer.</p>';
    h += '</div><div class="dq-edc"><p class="dpk">PREVIEW</p>';
    if (enc) h += '<table class="ot dq-mini"><thead><tr><th>' + esc(c.name) + '</th><th>' + (d.m === 'label' ? esc(c.name) + '_code' : 'New column (= 1 for this category)') + '</th></tr></thead><tbody>' +
      r.map.slice(0, 10).map(function (p2) { return '<tr><td>' + esc(p2[0]) + '</td><td class="dq-new"><b>' + esc(p2[1]) + '</b></td></tr>'; }).join('') + '</tbody></table>' + (r.map.length > 10 ? '<p class="dqfoot">first 10 of ' + r.map.length + '</p>' : '');
    else { var raw = rawOf(c), nc = r.cols[0];
      h += '<table class="ot dq-mini"><thead><tr><th></th><th class="n">min</th><th class="n">max</th><th class="n">mean</th><th class="n">std</th></tr></thead><tbody><tr><td>' + esc(c.name) + '</td>' + r.before.map(function (v) { return '<td class="n">' + fmt(r4(v)) + '</td>'; }).join('') + '</tr>' +
        '<tr class="dq-new"><td><b>' + esc(nc.name) + '</b></td>' + r.after.map(function (v) { return '<td class="n"><b>' + fmt(r4(v)) + '</b></td>'; }).join('') + '</tr></tbody></table><p class="dqfoot">' + esc(r.params) + '</p>' +
        '<table class="ot dq-mini"><thead><tr><th class="n">Row</th><th class="n">' + esc(c.name) + '</th><th class="n">' + esc(nc.name) + '</th></tr></thead><tbody>' +
        raw.slice(0, 5).map(function (v, i) { return '<tr><td class="n">' + (i + 1) + '</td><td class="n">' + fmt(num(v)) + '</td><td class="n dq-new"><b>' + nc.vals[i] + '</b></td></tr>'; }).join('') + '</tbody></table>'; }
    h += '</div><div class="dq-edf"><button type="button" class="dqb ghost" data-act="cancel">Cancel</button><button type="button" class="btn" data-act="apply">Apply to ' + esc(c.name) + ' ✓</button></div></div>';
    return h;
  }

  function complete() {
    var P = plans[mode], names = Object.keys(P); if (!names.length) return;
    var T = site().table(), head = T.head.slice(), rows = T.rows.map(function (r) { return r.slice(); }), info = [], added = [];
    function insertCol(after, name, vals) {
      var at = head.indexOf(after) + 1; while (at < head.length && head[at].indexOf(after + '_') === 0) at++;
      var nm = name, n = 2; while (head.indexOf(nm) >= 0) nm = name + '_' + n++;
      head.splice(at, 0, nm); rows.forEach(function (r, i) { r.splice(at, 0, vals[i]); }); added.push(nm); return nm;
    }
    names.forEach(function (nm) { var c = colOf(nm); if (!c) return; var r = one(c, P[nm]);
      var cols = r.cols.map(function (x) { return insertCol(nm, x.name, x.vals); });
      info.push({ name: nm, cols: cols, what: P[nm].label, r: r }); });
    var base = T.name.replace(/\.(csv|xlsx|tsv|txt)$/i, '').replace(/_prepared$/, ''); lastName = base + '_prepared.csv';
    var m = mode, q = function (s) { return JSON.stringify(s); }, py = [];
    names.forEach(function (nm) { var p = P[nm], c = 'df[' + q(nm) + ']';
      py.push({ label: 'df[' + q(nm + '_code') + '] = ' + c + ".astype('category').cat.codes", onehot: 'df = df.join(pd.get_dummies(' + c + ', prefix=' + q(nm) + ', dtype=int))',
        minmax: 'df[' + q(nm + '_minmax') + '] = (' + c + ' - ' + c + '.min()) / (' + c + '.max() - ' + c + '.min())', z: 'df[' + q(nm + '_z') + '] = (' + c + ' - ' + c + '.mean()) / ' + c + '.std()',
        robust: 'df[' + q(nm + '_robust') + '] = (' + c + ' - ' + c + '.median()) / (' + c + '.quantile(0.75) - ' + c + '.quantile(0.25))' }[p.m]); });
    var meta = { tool: mode === 'encode' ? 'Encoding' : 'Scaling', label: (mode === 'encode' ? 'Encoding · ' : 'Scaling · ') + names.map(function (n) { return n + ' ' + P[n].label.split(' ')[0].replace('Standardization', 'z-score'); }).join(', ') + ' (+' + added.length + ')', features: names, py: py };
    plans[mode] = {}; openF = null;
    done = { head: head, rows: rows, added: added, names: names, view: 'new' };
    site().replace([head].concat(rows), lastName, meta);
    render(m, info);
  }
  function render(m, info) {
    var h = '<p class="cik">' + (m === 'encode' ? 'ENCODING' : 'FEATURE SCALING') + ' · ' + esc(lastName) + '</p>';
    h += '<div class="dup-kpi"><div><b>' + info.length + '</b><span>features ' + (m === 'encode' ? 'encoded' : 'scaled') + '</span></div><div><b>' + done.added.length + '</b><span>new columns</span></div><div><b>' + done.rows.length.toLocaleString('en-US') + '</b><span>rows</span></div><div><b>' + done.head.length + '</b><span>columns now</span></div></div>';
    h += '<div class="citw"><table class="citbl dup-t"><thead><tr><th>Feature</th><th>Plan</th><th>New columns</th></tr></thead><tbody>' +
      info.map(function (x) { return '<tr><td><b>' + esc(x.name) + '</b></td><td>' + esc(x.what) + (x.r.params ? '<br><small class="muted">' + esc(x.r.params) + '</small>' : '') + '</td><td class="dq-rng">' + x.cols.map(esc).join(', ') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="dq-dv"><div class="dq-dvh"><p class="cik">DATA AFTER ' + (m === 'encode' ? 'ENCODING' : 'SCALING') + '</p><div class="dup-mode dq-dvt"><button type="button" data-v="new" class="on">Features and new columns</button><button type="button" data-v="all">All columns</button></div></div>' +
      '<p class="dq-lg"><span class="dq-n">new column</span> added next to its original</p><div id="prdv"></div></div>';
    h += '<p class="dup-done" data-noi18n>✓ ' + bi('All sessions now use the prepared data.', 'Bütün sessiyalar indi hazırlanmış datadan istifadə edir.') + '</p>';
    h += '<div class="dup-act"><button id="prcsv" type="button" class="btn">Save data · CSV</button><button id="prxlsx" type="button" class="btn ghostb">Save data · Excel + Steps</button></div>';
    var out = $('prout'); out.innerHTML = h; out.hidden = false; dataView(); out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function dataView() {
    var D = done, box = $('prdv'); if (!D || !box) return;
    var js = D.head.map(function (_, j) { return j; }).filter(function (j) { var nm = D.head[j]; return D.view === 'all' || D.added.indexOf(nm) >= 0 || D.names.indexOf(nm) >= 0; });
    var isNew = function (j) { return D.added.indexOf(D.head[j]) >= 0; };
    box.innerHTML = '<div class="dq-tw"><table class="ot dq-t"><thead><tr><th class="n">Row</th>' + js.map(function (j) { return '<th' + (isNew(j) ? ' class="dq-tn"' : '') + '>' + esc(D.head[j]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      D.rows.slice(0, 200).map(function (r, i) { return '<tr><td class="n">' + (i + 1) + '</td>' + js.map(function (j) { var v = r[j]; return '<td' + (isNew(j) ? ' class="dq-nw"' : '') + '>' + (v === '' || v == null ? '' : typeof v === 'number' || !isNaN(num(v)) ? fmt(num(v)) : esc(v)) + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody></table></div><p class="dqfoot">' + D.added.length + ' new columns · first ' + Math.min(200, D.rows.length) + ' of ' + D.rows.length.toLocaleString('en-US') + ' rows shown; Save data has every row.</p>';
    document.querySelectorAll('#prout .dq-dvt button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === D.view); });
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
  function build() { CS = columns(); $('prdsname').textContent = site().dsName(); work(); }
  function setMode(m) { mode = m; openF = null; ['encode', 'scale'].forEach(function (k) { var b = $('pm-' + k); b.classList.toggle('on', k === m); b.setAttribute('aria-selected', k === m); }); build(); }
  function open(name) { var c = colOf(name); if (!c) return; openF = name; var p = plans[mode][name];
    draft = p ? { m: p.m } : { m: mode === 'encode' ? (c.numeric ? 'label' : 'onehot') : 'minmax' }; work(); }
  function mount() {
    if (!$('prbtn')) return;
    $('prbtn').addEventListener('click', function () {
      var p = $('prpanel'), o = p.hidden; p.hidden = !o; this.setAttribute('aria-expanded', o ? 'true' : 'false');
      if (o) { build(); setTimeout(function () { p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 30); }
    });
    $('pm-encode').addEventListener('click', function () { setMode('encode'); });
    $('pm-scale').addEventListener('click', function () { setMode('scale'); });
    $('prwork').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b || b.disabled) return; var a = b.getAttribute('data-act'), f = b.getAttribute('data-f');
      if (a === 'open') open(f); else if (a === 'unplan') { delete plans[mode][f]; if (openF === f) openF = null; work(); }
      else if (a === 'cancel') { openF = null; work(); } else if (a === 'm') { draft.m = b.getAttribute('data-v'); work(); }
      else if (a === 'apply') { var c = colOf(openF); plans[mode][openF] = { m: draft.m, label: one(c, draft).what }; openF = null; work(); }
      else if (a === 'complete') { if (window.HRSteps) HRSteps.check(mode, Object.keys(plans[mode]), plans[mode], complete); else complete(); }
    });
    $('prout').addEventListener('click', function (e) { var v = e.target.closest('[data-v]'); if (v && done) { done.view = v.getAttribute('data-v'); dataView(); return; }
      if (e.target.id === 'prcsv') save('csv'); else if (e.target.id === 'prxlsx') save('xlsx'); });
    var wait = setInterval(function () { if (site() && site().table) { clearInterval(wait); site().onData(function () { if (site().dsName() !== lastName) { $('prout').hidden = true; plans = { encode: {}, scale: {} }; openF = null; } if (!$('prpanel').hidden) build(); }); } }, 100);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
