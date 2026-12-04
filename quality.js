/* Session 2 · Data quality: the Session 1 report (missing values, outliers) plus treatment, one feature at a time.
   Each feature row has its own button (Impute missing / Treat outliers). It opens an editor under the row: pick the method
   (only methods valid for that feature's type are active) and, for outliers, the bound rule — IQR (Q1 − 1.5·IQR … Q3 + 1.5·IQR),
   Z-score (mean ± 3·std), Percentile (e.g. 1st … 99th) or Custom min / max — with a live chart of what falls outside.
   Apply stores the plan for that feature (✓, Edit). Nothing changes in the data until "Complete …": then every planned feature
   is treated at once, the site switches to the cleaned data, the changed cells are shown as old → new and Save data downloads it. */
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
  // dates: 2025-03-12 (optionally with a time), 12.03.2025, 12/03/2025, 12-03-2025 (day first) → ms since 1970 (UTC)
  function dt(v) {
    if (miss(v)) return NaN; var s = String(v).trim(), m;
    if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s))) return Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    if ((m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s)) && +m[2] <= 12 && +m[1] <= 31) return Date.UTC(+m[3], m[2] - 1, +m[1]);
    return NaN;
  }
  var withTime = false; // set per column: keep the time when the column has one
  function iso(ms) { var s = new Date(Math.round(ms / 60000) * 60000).toISOString(); return withTime ? s.slice(0, 10) + ' ' + s.slice(11, 16) : s.slice(0, 10); }
  function quant(s, p) { var i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); }

  var mode = 'miss', lastName = '', diff = null, CS = [], openF = null, draft = null;
  var plans = { miss: {}, out: {} };
  var M = {
    miss: [['mean', 'Mean', 'average · numbers, dates'], ['median', 'Median', 'middle value · robust to outliers'], ['mode', 'Mode', 'most frequent value · any type'],
      ['constant', 'Constant', 'a value you type'], ['ffill', 'Forward fill', 'previous row’s value · time-ordered data'], ['bfill', 'Backward fill', 'next row’s value · time-ordered data'],
      ['interp', 'Interpolate', 'line between the rows before and after'], ['drop', 'Drop rows', 'remove rows with a missing value']],
    out: [['cap', 'Coerce', 'beyond the bound → the bound · row stays'], ['remove', 'Remove rows', 'drop rows beyond the bounds'],
      ['median', 'Replace with median', 'outliers treated as errors'], ['log', 'Log transform', 'log(1 + x) on the whole column']],
    rule: [['iqr', 'IQR rule', 'Q1 − 1.5·IQR … Q3 + 1.5·IQR'], ['z', 'Z-score', 'mean ± 3·std'], ['pct', 'Percentile', 'e.g. 1st … 99th'], ['custom', 'Custom', 'your min / max']]
  };
  var VALID = { mean: ['num', 'date'], median: ['num', 'date'], interp: ['num', 'date'] }; // others: every type
  var TYPE_NAME = { num: 'numerical', date: 'date', cat: 'categorical' };
  function ok4(m, type) { return !VALID[m] || VALID[m].indexOf(type) >= 0; }
  function cols() {
    var T = site().table();
    return T.head.map(function (h, j) {
      var raw = T.rows.map(function (r) { return r[j]; }), m = 0, nn = 0, ok = 0, lv = {}, k = 0;
      raw.forEach(function (v) { if (miss(v)) { m++; return; } nn++; if (!isNaN(num(v))) ok++; var s = String(v).trim(); if (!(s in lv)) { lv[s] = 1; k++; } });
      var dts = 0; if (nn) raw.forEach(function (v) { if (!miss(v) && !isNaN(dt(v))) dts++; });
      var numeric = nn > 0 && ok / nn >= 0.9, isDate = !numeric && nn > 0 && dts / nn >= 0.9, c = { type: numeric ? 'num' : isDate ? 'date' : 'cat', name: h, j: j, numeric: numeric, k: k, missing: m, n: raw.length, outliers: 0, iqr: 0, z: 0, mz: 0 };
      if (numeric && k > 1) {
        var a = raw.map(num).filter(function (v) { return !isNaN(v); }), s = a.slice().sort(function (x, y) { return x - y; });
        var q1 = quant(s, 0.25), q3 = quant(s, 0.75), lo = q1 - 1.5 * (q3 - q1), hi = q3 + 1.5 * (q3 - q1), mean = 0; a.forEach(function (v) { mean += v; }); mean /= a.length;
        var sd = 0; a.forEach(function (v) { sd += (v - mean) * (v - mean); }); sd = Math.sqrt(sd / (a.length - 1));
        a.forEach(function (v) { if (v < lo || v > hi) c.iqr++; var z = Math.abs((v - mean) / sd); if (z > 3) c.z++; if (z > c.mz) c.mz = z; });
        var m3 = 0; a.forEach(function (v) { m3 += Math.pow((v - mean) / sd, 3); }); c.skew = m3 / a.length; c.min = s[0];
        c.lo = lo; c.hi = hi; c.nn = a.length; c.outliers = c.iqr; c.var = true;
      }
      return c;
    });
  }
  function report(cs) {
    var B = $('dq2rep'), n = cs.length ? cs[0].n : 0, h = '';
    var k = function (v, l) { return '<div><b>' + v + '</b><span>' + l + '</span></div>'; };
    if (mode === 'miss') {
      var tot = 0, wm = 0; cs.forEach(function (c) { tot += c.missing; if (c.missing) wm++; });
      h += '<div class="dqsum">' + k(tot.toLocaleString('en-US'), 'missing values') + k(wm, 'columns with missing') + k((100 * tot / Math.max(1, n * cs.length)).toFixed(2) + '%', 'of all cells') + '</div>';
      h += '<div class="sblg"><span><i class="sw sw-p"></i>Present</span><span><i class="sw sw-m"></i>Missing</span></div><div class="sbc">' +
        cs.slice().sort(function (a, b) { return b.missing - a.missing; }).map(function (c) {
          var pm = 100 * c.missing / Math.max(1, n);
          return '<div class="sbr' + (c.missing ? '' : ' ok') + '"><span class="sbn" title="' + esc(c.name) + '">' + esc(c.name) + '</span><span class="sbv">' + (c.missing ? r4(pm).toFixed(1) + '% missing' : 'complete') + '</span>' +
            '<div class="sbb" title="' + esc(c.name) + ': ' + c.missing + ' missing"><i class="pr" style="width:' + (100 - pm) + '%"></i>' + (c.missing ? '<i class="ms" style="width:' + Math.max(pm, 0.6) + '%"></i>' : '') + '</div></div>';
        }).join('') + '</div>';
    } else {
      var f = cs.filter(function (c) { return c.var; });
      h += '<div class="dqsum">' + k(f.length, 'numerical features') + k(f.filter(function (c) { return c.iqr; }).length, 'with IQR outliers') + k(f.filter(function (c) { return c.z; }).length, 'with z-score outliers') + '</div>';
      h += '<div class="tw"><table class="ot"><thead><tr><th>Feature</th><th class="n">IQR method<span class="sub">below Q1 − 1.5·IQR or above Q3 + 1.5·IQR</span></th><th class="n">Z-score method<span class="sub">|z| &gt; 3</span></th></tr></thead><tbody>' +
        f.map(function (c) { return '<tr><td>' + esc(c.name) + '</td><td class="n' + (c.iqr ? ' hit' : '') + '"><b>' + c.iqr + '</b><small>' + (100 * c.iqr / c.nn).toFixed(1) + '% · range ' + fmt(r4(c.lo)) + ' to ' + fmt(r4(c.hi)) + '</small></td>' +
          '<td class="n' + (c.z ? ' hit' : '') + '"><b>' + c.z + '</b><small>' + (100 * c.z / c.nn).toFixed(1) + '% · max |z| ' + c.mz.toFixed(2) + '</small></td></tr>'; }).join('') + '</tbody></table></div>';
    }
    B.innerHTML = h;
  }
  function ord(n) { var k = Math.abs(n) % 100, s = k >= 11 && k <= 13 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[k % 10] || 'th'; return n + s; }
  function numv(v, d) { return v === '' || v == null || isNaN(Number(v)) ? d : Number(v); }
  function stats(a) {
    var s = a.slice().sort(function (x, y) { return x - y; }), mean = 0; a.forEach(function (v) { mean += v; }); mean /= a.length;
    var sd = 0; a.forEach(function (v) { sd += (v - mean) * (v - mean); }); sd = Math.sqrt(sd / Math.max(1, a.length - 1));
    return { s: s, mean: mean, sd: sd, q1: quant(s, 0.25), q3: quant(s, 0.75), med: quant(s, 0.5) };
  }
  function bounds(a, p) {
    var t = stats(a);
    if (p.rule === 'iqr') { var iqr = t.q3 - t.q1; return { lo: t.q1 - 1.5 * iqr, hi: t.q3 + 1.5 * iqr, how: 'Q1 = ' + fmt(r4(t.q1)) + ', Q3 = ' + fmt(r4(t.q3)) + ', IQR = ' + fmt(r4(iqr)), name: '1.5 × IQR', t: t }; }
    if (p.rule === 'z') return { lo: t.mean - 3 * t.sd, hi: t.mean + 3 * t.sd, how: 'mean = ' + fmt(r4(t.mean)) + ', std = ' + fmt(r4(t.sd)), name: 'mean ± 3·std', t: t };
    if (p.rule === 'pct') { var pl = Math.min(Math.max(numv(p.pl, 1), 0), 50), ph = Math.max(Math.min(numv(p.ph, 99), 100), 50);
      return { lo: quant(t.s, pl / 100), hi: quant(t.s, ph / 100), how: ord(pl) + ' = ' + fmt(r4(quant(t.s, pl / 100))) + ', ' + ord(ph) + ' = ' + fmt(r4(quant(t.s, ph / 100))), name: ord(pl) + ' … ' + ord(ph) + ' percentile', t: t, pl: pl, ph: ph }; }
    var cl = numv(p.cl, -Infinity), ch = numv(p.ch, Infinity);
    return { lo: cl, hi: ch, how: 'min = ' + (isFinite(cl) ? fmt(cl) : '—') + ', max = ' + (isFinite(ch) ? fmt(ch) : '—'), name: 'custom bounds', t: t };
  }
  function colOf(name) { return CS.filter(function (c) { return c.name === name; })[0]; }
  function rawOf(c) { var T = site().table(); return T.rows.map(function (r) { return r[c.j]; }); }
  function numsOf(c) { return rawOf(c).map(num).filter(function (v) { return !isNaN(v); }); }
  function logWhy(c) { var a = numsOf(c), t = stats(a), m3 = 0; a.forEach(function (v) { m3 += Math.pow((v - t.mean) / (t.sd || 1), 3); });
    return t.s[0] < 0 ? 'needs values ≥ 0' : !(m3 / a.length > 0) ? 'only for right-skewed data' : ''; }

  // ---------- one feature: what the plan does (new values, dropped rows, a short description) ----------
  function missOne(c, raw, p) {
    var idx = []; raw.forEach(function (v, i) { if (miss(v)) idx.push(i); });
    var vals = raw.slice(), drop = [], m = p.m, ty = c.type, xs = raw.filter(function (v) { return !miss(v); });
    withTime = ty === 'date' && xs.some(function (v) { return /\d:\d/.test(String(v)); });
    var val = ty === 'date' ? dt : num;
    if (m === 'drop') return { vals: vals, drop: idx, n: idx.length, what: idx.length + ' rows dropped' };
    if (m === 'ffill' || m === 'bfill' || m === 'interp') {
      var prev = [], next = [], last = -1; raw.forEach(function (v, i) { if (!miss(v)) last = i; prev[i] = last; });
      last = -1; for (var i2 = raw.length - 1; i2 >= 0; i2--) { if (!miss(raw[i2])) last = i2; next[i2] = last; }
      var done = 0;
      idx.forEach(function (i) { var a = prev[i], b = next[i], v = null;
        if (m === 'ffill') v = a >= 0 ? raw[a] : null; else if (m === 'bfill') v = b >= 0 ? raw[b] : null;
        else if (a >= 0 && b >= 0) { var a0 = val(raw[a]), a1 = val(raw[b]), x = a0 + (a1 - a0) * (i - a) / (b - a); v = ty === 'date' ? iso(x) : r4(x); }
        else if (a >= 0 || b >= 0) v = raw[a >= 0 ? a : b];
        if (v != null) { vals[i] = v; done++; } });
      return { vals: vals, drop: [], n: done, what: { ffill: 'previous row’s value', bfill: 'next row’s value', interp: 'interpolated' }[m] + (done < idx.length ? ' · ' + (idx.length - done) + ' left empty' : '') };
    }
    var fill;
    if (m === 'constant') { var cv = String(p.cv == null ? '' : p.cv).trim(); fill = ty === 'num' && !isNaN(num(cv)) ? num(cv) : ty === 'date' && !isNaN(dt(cv)) ? iso(dt(cv)) : cv; }
    else if (m === 'mode') { var cnt = {}, best = null; xs.forEach(function (v) { var k = String(v).trim(); cnt[k] = (cnt[k] || 0) + 1; if (best == null || cnt[k] > cnt[best]) best = k; }); fill = ty === 'num' ? num(best) : best; }
    else { var a = xs.map(val).filter(function (v) { return !isNaN(v); }).sort(function (x, y) { return x - y; }); var st = m === 'mean' ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : quant(a, 0.5);
      fill = ty === 'date' ? iso(st) : m === 'mean' ? r4(st) : st; }
    idx.forEach(function (i) { vals[i] = fill; });
    return { vals: vals, drop: [], n: idx.length, fill: fill, what: m + ' → ' + (typeof fill === 'number' ? fmt(fill) : String(fill)) };
  }
  function outOne(c, raw, p) {
    var x = raw.map(num), ok = x.filter(function (v) { return !isNaN(v); }), b = bounds(ok, p), oi = [], vals = raw.slice();
    x.forEach(function (v, i) { if (!isNaN(v) && (v < b.lo || v > b.hi)) oi.push(i); });
    var rng = fmt(r4(b.lo)) + ' … ' + fmt(r4(b.hi)) + ' (' + b.name + '; ' + b.how + ')';
    if (p.m === 'remove') return { vals: vals, drop: oi, n: oi.length, what: oi.length + ' rows removed', rng: rng, b: b };
    if (p.m === 'log') { x.forEach(function (v, i) { if (!isNaN(v)) vals[i] = r4(Math.log1p(v)); }); return { vals: vals, drop: [], n: ok.length, what: 'log(1 + x) on all ' + ok.length + ' values', rng: rng, b: b }; }
    var med = b.t.med; oi.forEach(function (i) { vals[i] = p.m === 'cap' ? r4(x[i] < b.lo ? b.lo : b.hi) : med; });
    return { vals: vals, drop: [], n: oi.length, what: p.m === 'cap' ? oi.length + ' coerced to the bounds' : oi.length + ' → median ' + fmt(med), rng: rng, b: b };
  }

  // ---------- the feature list with one button per feature, and the editor ----------
  // features with something to fix first (most first), then the rest in their data order
  function list() { var L = mode === 'miss' ? CS.slice() : CS.filter(function (c) { return c.var; }), k = mode === 'miss' ? 'missing' : 'iqr';
    return L.map(function (c, i) { return [c, i]; }).sort(function (x, y) { return (y[0][k] > 0) - (x[0][k] > 0) || (x[0][k] > 0 ? y[0][k] - x[0][k] : 0) || x[1] - y[1]; }).map(function (x) { return x[0]; }); }
  function work() {
    var W = $('dqwork'), P = plans[mode], n = Object.keys(P).length;
    var h = '<div class="tw"><table class="ot dqw"><thead><tr><th>Feature</th><th>Type</th><th class="n">' + (mode === 'miss' ? 'Missing' : 'IQR outliers') + '</th>' + (mode === 'out' ? '<th class="n">Z-score outliers</th>' : '') + '<th>Plan</th><th></th></tr></thead><tbody>';
    list().forEach(function (c) {
      var cnt = mode === 'miss' ? c.missing : c.iqr, p = P[c.name], open = openF === c.name;
      var btn = p ? '<button type="button" class="dqb ghost" data-act="open" data-f="' + esc(c.name) + '">Edit</button> <button type="button" class="dqx" data-act="unplan" data-f="' + esc(c.name) + '" title="Remove this plan" aria-label="Remove the plan for ' + esc(c.name) + '">×</button>'
        : (mode === 'miss' && !cnt ? '<span class="muted">complete</span>' : '<button type="button" class="dqb" data-act="open" data-f="' + esc(c.name) + '">' + (mode === 'miss' ? 'Impute missing' : 'Treat outliers') + '</button>');
      h += '<tr class="' + (p ? 'dq-done' : '') + (open ? ' dq-open' : '') + (cnt ? '' : ' dq-zero') + '"><td><b>' + esc(c.name) + '</b></td><td class="muted">' + TYPE_NAME[c.type] + '</td><td class="n' + (cnt ? ' hit' : '') + '"><b>' + cnt + '</b></td>' +
        (mode === 'out' ? '<td class="n' + (c.z ? ' hit' : '') + '"><b>' + c.z + '</b></td>' : '') +
        '<td class="dq-plan">' + (p ? '<span class="dq-ok">✓</span> ' + esc(p.label) : '') + '</td><td class="dq-act">' + (open ? '' : btn) + '</td></tr>';
      if (open) h += '<tr class="dq-edrow"><td colspan="' + (mode === 'out' ? 6 : 5) + '">' + editor(c) + '</td></tr>';
    });
    h += '</tbody></table></div>';
    h += '<div class="dq-done-bar"><p class="muted">' + (n ? n + (n === 1 ? ' feature ready: ' : ' features ready: ') + Object.keys(P).map(esc).join(', ') : (mode === 'miss' ? 'Choose a feature and click Impute missing. Do one, a few or all.' : 'Choose a feature and click Treat outliers. Do one, a few or all.')) + '</p>' +
      '<button type="button" class="btn" data-act="complete"' + (n ? '' : ' disabled') + '>' + (mode === 'miss' ? 'Complete missing value imputation →' : 'Complete outlier treatment →') + '</button></div>';
    W.innerHTML = h;
    if (openF) pvUpdate();
  }
  function btns(list2, cur, act, why, cls) {
    return '<div class="pr-methods dq-ms' + (cls ? ' ' + cls : '') + '"' + (cls ? ' role="radiogroup"' : '') + '>' + list2.map(function (m) { var w = why ? why(m[0]) : '';
      return '<button type="button" data-act="' + act + '" data-v="' + m[0] + '" class="' + (cur === m[0] ? 'on' : '') + (w ? ' off' : '') + '"' + (w ? ' disabled title="' + esc(m[1] + ': ' + w) + '"' : '') + ' aria-pressed="' + (cur === m[0]) + '"><b>' + m[1] + '</b><span>' + esc(w || m[2]) + '</span></button>'; }).join('') + '</div>';
  }
  // bounds: a segmented switch (not a list like the treatments) and the bound values themselves, always editable
  function seg(list2, cur) {
    return '<div class="dq-seg" role="radiogroup" aria-label="Bound rule">' + list2.map(function (m) {
      return '<button type="button" data-act="r" data-v="' + m[0] + '" class="' + (cur === m[0] ? 'on' : '') + '" role="radio" aria-checked="' + (cur === m[0]) + '"><b>' + m[1] + '</b><span>' + esc(SHORT[m[0]] || m[2]) + '</span></button>'; }).join('') + '</div>';
  }
  var SHORT = { iqr: '1.5 × IQR', z: 'mean ± 3·std', pct: '1st … 99th', custom: 'type your own' };
  function bVal(v) { return isFinite(v) ? String(r4(v)) : ''; }
  function bHint(rule) { return rule === 'custom' ? 'Your own constant bounds. Leave one empty for no limit on that side.' : 'Calculated by the rule above. Type a number to set your own constant bound.'; }
  function bBox(c, d) {
    var a = numsOf(c), b = a.length >= 3 ? bounds(a, d) : { lo: NaN, hi: NaN }, cu = d.rule === 'custom';
    return '<div class="dq-bx' + (cu ? ' cus' : '') + '"><label><span>Lower bound</span><input data-in="cl" data-bd="1" type="number" step="any" value="' + esc(cu ? d.cl : bVal(b.lo)) + '" placeholder="no limit"></label>' +
      '<i aria-hidden="true">≤ kept ≤</i><label><span>Upper bound</span><input data-in="ch" data-bd="1" type="number" step="any" value="' + esc(cu ? d.ch : bVal(b.hi)) + '" placeholder="no limit"></label></div>' +
      '<p class="dq-bxh">' + bHint(d.rule) + '</p>';
  }
  function editor(c) {
    var d = draft, h = '<div class="dq-ed">';
    if (mode === 'miss') {
      h += '<div class="dq-edc"><p class="dpk">METHOD · ' + esc(c.name) + ' (' + TYPE_NAME[c.type] + ')</p>' + btns(M.miss, d.m, 'm', function (m) { return ok4(m, c.type) ? '' : 'not for ' + TYPE_NAME[c.type] + ' data'; });
      if (d.m === 'constant') h += '<label class="dq-in">Value <input data-in="cv" type="text" value="' + esc(d.cv || '') + '" placeholder="' + (c.type === 'date' ? '2025-01-01' : c.type === 'num' ? '0' : 'Unknown') + '"></label>';
      if (c.type === 'date') h += '<p class="dq-tip" data-noi18n>' + bi('<b>Date column.</b> Rows in time order → <b>Interpolate</b> or <b>Forward fill</b>. No time order → <b>Median</b> date. If an empty date means something (no exit date = still employed), keep it empty.', '<b>Tarix sütunu.</b> Sətirlər zamana görə düzülübsə → <b>Interpolate</b> və ya <b>Forward fill</b>. Zaman sırası yoxdursa → <b>Median</b> tarix. Boş tarixin mənası varsa (çıxış tarixi yoxdur = hələ işləyir), boş saxlayın.') + '</p>';
      h += '</div><div class="dq-edc"><p class="dpk">PREVIEW</p><div id="dqpv"></div></div>';
    } else {
      h += '<div class="dq-edc"><p class="dpk">1 · BOUNDS · ' + esc(c.name) + '</p>' + seg(M.rule, d.rule);
      if (d.rule === 'pct') h += '<div class="dq-in"><label>Lower <input data-in="pl" type="number" min="0" max="50" step="0.5" value="' + esc(d.pl) + '"> pct</label><label>Upper <input data-in="ph" type="number" min="50" max="100" step="0.5" value="' + esc(d.ph) + '"> pct</label></div>';
      h += bBox(c, d);
      var lw = logWhy(c);
      h += '<p class="dpk" style="margin-top:18px">2 · TREATMENT · what happens beyond the bounds</p>' + btns(M.out, d.m, 'm', function (m) { return m === 'log' ? lw : ''; }, 'dq-tr') + '</div>';
      h += '<div class="dq-edc dq-edw"><div id="dqpv"></div></div>';
    }
    h += '<div class="dq-edf"><p id="dqedmsg" class="err" role="alert"></p><button type="button" class="dqb ghost" data-act="cancel">Cancel</button><button type="button" class="btn" data-act="apply">Apply to ' + esc(c.name) + ' ✓</button></div></div>';
    return h;
  }
  function pvUpdate() {
    var box = $('dqpv'), c = colOf(openF); if (!box || !c) return;
    if (mode === 'miss') {
      var raw = rawOf(c), r = missOne(c, raw, draft), ex = [];
      raw.forEach(function (v, i) { if (ex.length < 6 && miss(v)) ex.push('<tr><td class="n">' + (i + 1) + '</td><td class="dq-ch"><i class="dq-na">NaN</i> → <b>' + (r.drop.indexOf(i) >= 0 ? 'row removed' : miss(r.vals[i]) ? 'stays empty' : esc(typeof r.vals[i] === 'number' ? fmt(r.vals[i]) : r.vals[i])) + '</b></td></tr>'); });
      box.innerHTML = '<p class="dq-pvl"><b>' + c.missing + '</b> missing · ' + esc(r.what) + '</p><table class="ot dq-mini"><thead><tr><th class="n">Row</th><th>' + esc(c.name) + '</th></tr></thead><tbody>' + ex.join('') + '</tbody></table>' + (c.missing > 6 ? '<p class="dqfoot">first 6 of ' + c.missing + '</p>' : '');
      return;
    }
    box.innerHTML = chart(c, draft);
    if (draft.rule !== 'custom') { var a = numsOf(c); if (a.length >= 3) { var b = bounds(a, draft);
      [['cl', b.lo], ['ch', b.hi]].forEach(function (x) { var el = document.querySelector('#dqwork input[data-in="' + x[0] + '"]'); if (el && document.activeElement !== el) el.value = bVal(x[1]); }); } }
  }
  // histogram with the bounds, the zones beyond them and what happens on each side
  function chart(c, p) {
    var a = numsOf(c); if (a.length < 3) return '';
    var b = bounds(a, p), t = b.t, s = t.s, mn = s[0], mx = s[s.length - 1], m = p.m;
    var nLo = a.filter(function (v) { return v < b.lo; }).length, nHi = a.filter(function (v) { return v > b.hi; }).length;
    var span = (mx - mn) || 1, x0 = mn - span * 0.04, x1 = mx + span * 0.04, inLo = isFinite(b.lo) && b.lo > x0, inHi = isFinite(b.hi) && b.hi < x1;
    var W = 900, H = 240, L = 16, Rr = 16, top = 58, base = 180, X = function (v) { return L + (Math.min(Math.max(v, x0), x1) - x0) / (x1 - x0) * (W - L - Rr); };
    var nb = Math.min(40, Math.max(8, c.k)), bw = (mx - mn) / nb || 1, cnt = [], i; for (i = 0; i < nb; i++) cnt.push({ lo: 0, mid: 0, hi: 0 });
    a.forEach(function (v) { var k = Math.min(nb - 1, Math.floor((v - mn) / bw)); cnt[k][v < b.lo ? 'lo' : v > b.hi ? 'hi' : 'mid']++; });
    var cmax = 1; cnt.forEach(function (q) { cmax = Math.max(cmax, q.lo + q.mid + q.hi); });
    var g = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + esc(c.name) + ': ' + nLo + ' values below ' + fmt(r4(b.lo)) + ', ' + nHi + ' above ' + fmt(r4(b.hi)) + '">';
    if (inLo) g += '<rect x="' + L + '" y="' + (top - 8) + '" width="' + (X(b.lo) - L) + '" height="' + (base - top + 8) + '" fill="#FDECEC"/>';
    if (inHi) g += '<rect x="' + X(b.hi) + '" y="' + (top - 8) + '" width="' + (W - Rr - X(b.hi)) + '" height="' + (base - top + 8) + '" fill="#FDECEC"/>';
    cnt.forEach(function (q, k) { var xa = X(mn + k * bw) + 1, w = Math.max(1, X(mn + (k + 1) * bw) - X(mn + k * bw) - 2), y = base;
      [['mid', '#2E2E38', 0.75], ['lo', '#E0362C', 1], ['hi', '#E0362C', 1]].forEach(function (z) { var hg = q[z[0]] / cmax * (base - top); if (!hg) return; y -= hg; g += '<rect x="' + xa.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hg.toFixed(1) + '" fill="' + z[1] + '" fill-opacity="' + z[2] + '"/>'; }); });
    g += '<line x1="' + L + '" y1="' + base + '" x2="' + (W - Rr) + '" y2="' + base + '" stroke="#2E2E38" stroke-width="1.5"/>';
    g += '<text x="' + L + '" y="' + (base + 20) + '" font-size="13" fill="#747480">min ' + fmt(r4(mn)) + '</text><text x="' + (W - Rr) + '" y="' + (base + 20) + '" font-size="13" fill="#747480" text-anchor="end">max ' + fmt(r4(mx)) + '</text>';
    var refs = p.rule === 'z' ? [[t.mean, 'mean']] : p.rule === 'iqr' ? [[t.q1, 'Q1'], [t.q3, 'Q3']] : [[t.med, 'median']];
    refs.forEach(function (rf) { g += '<line x1="' + X(rf[0]) + '" y1="' + (base - 4) + '" x2="' + X(rf[0]) + '" y2="' + (base + 6) + '" stroke="#188CE5" stroke-width="2"/><text x="' + X(rf[0]) + '" y="' + (base + 38) + '" font-size="12.5" fill="#188CE5" text-anchor="middle">' + rf[1] + ' ' + fmt(r4(rf[0])) + '</text>'; });
    var tag = { iqr: ['Q1 − 1.5·IQR', 'Q3 + 1.5·IQR'], z: ['−3σ', '+3σ'], pct: [ord(b.pl) + ' pct', ord(b.ph) + ' pct'], custom: ['min', 'max'] }[p.rule];
    [[b.lo, inLo, tag[0]], [b.hi, inHi, tag[1]]].forEach(function (q) {
      if (!isFinite(q[0])) return; var xx = X(q[0]), anc = xx < 170 ? 'start' : xx > W - 170 ? 'end' : 'middle';
      g += '<line x1="' + xx + '" y1="' + (top - 14) + '" x2="' + xx + '" y2="' + base + '" stroke="#B0241B" stroke-width="2.5" stroke-dasharray="6 4"' + (q[1] ? '' : ' opacity=".35"') + '/>';
      g += '<text x="' + xx + '" y="' + (top - 40) + '" font-size="13" fill="#B0241B" text-anchor="' + anc + '">' + q[2] + (q[1] ? '' : ' · outside the data') + '</text><text x="' + xx + '" y="' + (top - 21) + '" font-size="17" font-weight="700" fill="#B0241B" text-anchor="' + anc + '">' + fmt(r4(q[0])) + '</text>';
    });
    g += '</svg>';
    var act = function (n, bnd) { if (!n) return 'none';
      return '<b>' + n + '</b> ' + (m === 'cap' ? 'values → <b>' + fmt(r4(bnd)) + '</b>' : m === 'remove' ? 'rows removed' : m === 'median' ? 'values → median <b>' + fmt(r4(t.med)) + '</b>' : 'values · log changes every value'); };
    g += '<div class="dq-pvk"><div><span>Below ' + (isFinite(b.lo) ? fmt(r4(b.lo)) : '—') + '</span><p>' + act(nLo, b.lo) + '</p></div><div><span>Kept</span><p><b>' + (a.length - nLo - nHi) + '</b> values unchanged</p></div><div><span>Above ' + (isFinite(b.hi) ? fmt(r4(b.hi)) : '—') + '</span><p>' + act(nHi, b.hi) + '</p></div></div>';
    if (p.rule === 'z') g += '<p class="dqfoot">z = (x − mean) / std · mean = ' + fmt(r4(t.mean)) + ', std = ' + fmt(r4(t.sd)) + ' → −3σ = ' + fmt(r4(b.lo)) + ', +3σ = ' + fmt(r4(b.hi)) + '</p>';
    return g;
  }
  function label(c, p) {
    if (mode === 'miss') { var r = missOne(c, rawOf(c), p); return r.what; }
    var r2 = outOne(c, rawOf(c), p), nm = { cap: 'Coerce', remove: 'Remove rows', median: 'Median', log: 'Log' }[p.m];
    return nm + ' · ' + r2.b.name + (p.m === 'log' ? '' : ' · ' + r2.n + (p.m === 'remove' ? ' rows' : ' values'));
  }

  // ---------- complete: treat every planned feature at once ----------
  function complete() {
    var P = plans[mode], names = Object.keys(P); if (!names.length) return;
    var T = site().table(), head = T.head, rows = T.rows.map(function (r) { return r.slice(); }), drop = {}, info = [];
    names.forEach(function (nm) { var c = colOf(nm); if (!c) return; var raw = T.rows.map(function (r) { return r[c.j]; });
      var res = mode === 'miss' ? missOne(c, raw, P[nm]) : outOne(c, raw, P[nm]);
      res.vals.forEach(function (v, i) { rows[i][c.j] = v; }); res.drop.forEach(function (i) { drop[i] = 1; });
      info.push({ name: nm, n: res.n, what: esc(P[nm].label), rng: res.rng }); });
    var keep = rows.filter(function (r, i) { return !drop[i]; });
    var js = names.map(function (nm) { var c = colOf(nm); return c && c.j; }).filter(function (j) { return j != null; }), ch = {};
    T.rows.forEach(function (r, i) { js.forEach(function (j) { if (!drop[i] && String(r[j] == null ? '' : r[j]) !== String(rows[i][j] == null ? '' : rows[i][j])) (ch[i] = ch[i] || {})[j] = 1; }); });
    diff = { head: head, js: js, old: T.rows, neu: rows, drop: drop, ch: ch, view: 'changed' };
    var base = T.name.replace(/\.(csv|xlsx|tsv|txt)$/i, '').replace(/_clean$/, ''); lastName = base + '_clean.csv';
    var doneMode = mode, py = pyOf(mode, names, P), lab = (mode === 'miss' ? 'Missing values · ' : 'Outliers · ') + names.map(function (n) { return n + ' ' + P[n].label.split(' · ')[0].split(' → ')[0]; }).join(', ');
    plans[mode] = {}; openF = null;
    site().replace([head].concat(keep), lastName, { tool: doneMode === 'miss' ? 'Missing values' : 'Outliers', label: lab, features: names, py: py });
    render(doneMode, info, T.rows.length, keep.length);
  }
  // the same treatment in pandas, for the steps' Python code
  function pyOf(m, names, P) {
    var q = function (s) { return JSON.stringify(s); }, out = [];
    if (m === 'miss') names.forEach(function (n) { var p = P[n], c = 'df[' + q(n) + ']', ty = (colOf(n) || {}).type;
      var pre = ty === 'date' ? [c + ' = pd.to_datetime(' + c + ', dayfirst=True)'] : [];
      out = out.concat(pre, [{ mean: c + ' = ' + c + '.fillna(' + c + '.mean())', median: c + ' = ' + c + '.fillna(' + c + '.median())', mode: c + ' = ' + c + '.fillna(' + c + '.mode()[0])',
        constant: c + ' = ' + c + '.fillna(' + (ty === 'num' && !isNaN(num(p.cv)) ? num(p.cv) : q(String(p.cv))) + ')', ffill: c + ' = ' + c + '.ffill()', bfill: c + ' = ' + c + '.bfill()',
        interp: c + ' = ' + c + '.interpolate()', drop: 'df = df.dropna(subset=[' + q(n) + '])' }[p.m]]); });
    else {
      out.push('bounds = {}  # all bounds from the same data, before any change');
      names.forEach(function (n) { var p = P[n], c = 'df[' + q(n) + ']';
        out.push({ iqr: 'q1, q3 = ' + c + '.quantile([0.25, 0.75]); bounds[' + q(n) + '] = (q1 - 1.5 * (q3 - q1), q3 + 1.5 * (q3 - q1))',
          z: 'bounds[' + q(n) + '] = (' + c + '.mean() - 3 * ' + c + '.std(), ' + c + '.mean() + 3 * ' + c + '.std())',
          pct: 'bounds[' + q(n) + '] = tuple(' + c + '.quantile([' + numv(p.pl, 1) / 100 + ', ' + numv(p.ph, 99) / 100 + ']))',
          custom: 'bounds[' + q(n) + '] = (' + (p.cl === '' ? '-np.inf' : numv(p.cl, 0)) + ', ' + (p.ch === '' ? 'np.inf' : numv(p.ch, 0)) + ')' }[p.rule]); });
      var rm = [];
      names.forEach(function (n) { var p = P[n], c = 'df[' + q(n) + ']', b = 'lo, hi = bounds[' + q(n) + ']; ';
        if (p.m === 'cap') out.push(b + c + ' = ' + c + '.clip(lo, hi)');
        else if (p.m === 'median') out.push(b + 'df.loc[~' + c + '.between(lo, hi) & ' + c + '.notna(), ' + q(n) + '] = ' + c + '.median()');
        else if (p.m === 'log') out.push(c + ' = np.log1p(' + c + ')');
        else rm.push('(df[' + q(n) + '].between(*bounds[' + q(n) + ']) | df[' + q(n) + '].isna())'); });
      if (rm.length) out.push('df = df[' + rm.join(' & ') + ']');
    }
    return out;
  }
  function render(m, info, n0, n1) {
    var h = '<p class="cik">' + (m === 'miss' ? 'MISSING VALUE IMPUTATION' : 'OUTLIER TREATMENT') + ' · ' + esc(lastName) + '</p>';
    h += '<div class="dup-kpi"><div><b>' + n0.toLocaleString('en-US') + '</b><span>rows before</span></div><div><b>' + n1.toLocaleString('en-US') + '</b><span>rows after</span></div><div><b>' + info.length + '</b><span>features treated</span></div><div><b>' + info.reduce(function (s, x) { return s + x.n; }, 0).toLocaleString('en-US') + '</b><span>' + (m === 'miss' ? 'values filled' : 'values handled') + '</span></div></div>';
    h += '<div class="citw"><table class="citbl dup-t"><thead><tr><th>Feature</th><th>Plan</th>' + (m === 'out' ? '<th>Bounds</th>' : '') + '</tr></thead><tbody>' +
      info.map(function (x) { return '<tr><td><b>' + esc(x.name) + '</b></td><td>' + x.what + '</td>' + (m === 'out' ? '<td class="dq-rng">' + (x.rng || '') + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="dq-dv"><div class="dq-dvh"><p class="cik">DATA AFTER ' + (m === 'miss' ? 'IMPUTATION' : 'TREATMENT') + '</p><div class="dup-mode dq-dvt"><button type="button" data-v="changed" class="on">Changed rows</button><button type="button" data-v="all">All rows</button></div></div>' +
      '<p class="dq-lg"><span class="dq-c">old → <b>new</b></span> changed value &nbsp; <span class="dq-d">removed row</span></p><div id="dqdv"></div></div>';
    h += '<p class="dup-done" data-noi18n>✓ ' + bi('All sessions now use the cleaned data.', 'Bütün sessiyalar indi təmizlənmiş datadan istifadə edir.') + '</p>';
    h += '<div class="dup-act"><button id="dqcsv" type="button" class="btn">Save data · CSV</button><button id="dqxlsx" type="button" class="btn ghostb">Save data · Excel</button></div>';
    var out = $('dqout2'); out.innerHTML = h; out.hidden = false; dataView(); out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function dataView() {
    var D = diff, box = $('dqdv'); if (!D || !box) return;
    var cell = function (v) { return v == null || /^\s*$/.test(String(v)) || miss(v) ? '<i class="dq-na">NaN</i>' : (isNaN(num(v)) ? esc(v) : fmt(num(v))); };
    var idx = []; D.old.forEach(function (r, i) { if (D.view === 'all' || D.ch[i] || D.drop[i]) idx.push(i); });
    var LIM = 500, shown = idx.slice(0, LIM);
    // treated columns first, then the rest of the data
    var cols = D.js.concat(D.head.map(function (_, j) { return j; }).filter(function (j) { return D.js.indexOf(j) < 0; }));
    var h = '<div class="dq-tw"><table class="ot dq-t"><thead><tr><th class="n">Row</th>' + cols.map(function (j) { return '<th' + (D.js.indexOf(j) >= 0 ? ' class="dq-tc"' : '') + '>' + esc(D.head[j]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      shown.map(function (i) {
        var dr = D.drop[i];
        return '<tr' + (dr ? ' class="dq-dr"' : '') + '><td class="n">' + (i + 1) + (dr ? ' <em>removed</em>' : '') + '</td>' + cols.map(function (j) {
          return D.ch[i] && D.ch[i][j] ? '<td class="dq-ch">' + cell(D.old[i][j]) + ' → <b>' + cell(D.neu[i][j]) + '</b></td>' : '<td>' + cell(D.old[i][j]) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
    var nch = Object.keys(D.ch).length, nd = Object.keys(D.drop).length;
    h += '<p class="dqfoot">' + nch.toLocaleString('en-US') + ' rows changed' + (nd ? ', ' + nd.toLocaleString('en-US') + ' removed' : '') + (idx.length > LIM ? ' · first ' + LIM + ' of ' + idx.length.toLocaleString('en-US') + ' shown; Save data has every row' : '') + '.</p>';
    box.innerHTML = h;
    document.querySelectorAll('.dq-dvt button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === D.view); });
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


  function build() { CS = cols(); report(CS); $('dqds').textContent = site().dsName(); work(); }
  function setMode(m) { mode = m; openF = null; ['miss', 'out'].forEach(function (k) { var b = $('qm-' + k); b.classList.toggle('on', k === m); b.setAttribute('aria-selected', k === m); }); build(); }
  function open(name) { var c = colOf(name); if (!c) return; openF = name; var p = plans[mode][name];
    draft = p ? JSON.parse(JSON.stringify(p)) : mode === 'miss' ? { m: c.type === 'cat' ? 'mode' : 'median', cv: '' } : { rule: 'iqr', m: 'cap', pl: 1, ph: 99, cl: '', ch: '' }; work(); }
  function applyDraft() {
    var c = colOf(openF), msg = $('dqedmsg');
    if (mode === 'miss' && draft.m === 'constant' && !String(draft.cv || '').trim()) { msg.textContent = 'Type the constant value.'; return; }
    if (mode === 'out' && draft.rule === 'custom' && draft.cl === '' && draft.ch === '') { msg.textContent = 'Type a min, a max or both.'; return; }
    draft.label = label(c, draft); plans[mode][openF] = draft; openF = null; work();
  }
  function mount() {
    if (!$('dq2btn')) return;
    $('dq2btn').addEventListener('click', function () {
      var p = $('dq2panel'), o = p.hidden; p.hidden = !o; this.setAttribute('aria-expanded', o ? 'true' : 'false');
      if (o) { build(); setTimeout(function () { p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 30); }
    });
    $('qm-miss').addEventListener('click', function () { setMode('miss'); });
    $('qm-out').addEventListener('click', function () { setMode('out'); });
    var W = $('dqwork'), tmr;
    W.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]'); if (!b || b.disabled) return; var a = b.getAttribute('data-act'), f = b.getAttribute('data-f');
      if (a === 'open') open(f); else if (a === 'unplan') { delete plans[mode][f]; if (openF === f) openF = null; work(); }
      else if (a === 'cancel') { openF = null; work(); } else if (a === 'apply') applyDraft();
      else if (a === 'complete') { if (window.HRSteps) HRSteps.check(mode === 'miss' ? 'impute' : 'outliers', Object.keys(plans[mode]), plans[mode], complete); else complete(); }
      else if (a === 'm') { draft.m = b.getAttribute('data-v'); work(); } else if (a === 'r') { draft.rule = b.getAttribute('data-v'); work(); }
    });
    W.addEventListener('input', function (e) { var k = e.target.getAttribute('data-in'); if (!k) return;
      if (e.target.hasAttribute('data-bd') && draft.rule !== 'custom') {
        draft.rule = 'custom'; W.querySelectorAll('input[data-bd]').forEach(function (el) { draft[el.getAttribute('data-in')] = el.value; });
        W.querySelectorAll('.dq-seg button').forEach(function (x) { var on = x.getAttribute('data-v') === 'custom'; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
        var bx = W.querySelector('.dq-bx'); if (bx) bx.classList.add('cus'); var hn = W.querySelector('.dq-bxh'); if (hn) hn.textContent = bHint('custom');
        var pc = W.querySelector('input[data-in="pl"]'); if (pc) pc.closest('.dq-in').remove();
      }
      draft[k] = e.target.value; clearTimeout(tmr); tmr = setTimeout(pvUpdate, 250); });
    $('dqout2').addEventListener('click', function (e) { var v = e.target.closest('[data-v]'); if (v && diff) { diff.view = v.getAttribute('data-v'); dataView(); return; }
      if (e.target.id === 'dqcsv') save('csv'); else if (e.target.id === 'dqxlsx') save('xlsx'); });
    var wait = setInterval(function () { if (site() && site().table) { clearInterval(wait); site().onData(function () { if (site().dsName() !== lastName) { $('dqout2').hidden = true; plans = { miss: {}, out: {} }; openF = null; } if (!$('dq2panel').hidden) build(); }); } }, 100);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
