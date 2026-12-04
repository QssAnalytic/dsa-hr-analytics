/* Session 2 · Data quality: missing value imputation and outlier treatment on the data loaded in the site.
   Missing values — each method is active only when it is valid for every selected feature's type:
     numerical: all methods · date: Median, Mean, Mode, Constant, Forward / Backward fill, Interpolate, Drop rows ·
     categorical: Mode, Constant, Forward / Backward fill, Drop rows. Invalid methods are shown greyed out.
   Outliers — bounds: IQR rule (Q1 − 1.5·IQR … Q3 + 1.5·IQR), Z-score (mean ± 3·std), Percentile (e.g. 1st … 99th = winsorizing) or Custom min / max;
   treatment: Coerce (values beyond the bounds become the bound), Remove rows, Replace with median, Log transform;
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

  var diff = null, mode = 'miss', meth = { miss: 'median', out: 'cap' }, detect = 'iqr', lastName = '';
  var M = {
    miss: [['mean', 'Mean', 'average · numbers, dates'], ['median', 'Median', 'middle value · numbers, dates · robust to outliers'], ['mode', 'Mode (most frequent)', 'any type'],
      ['constant', 'Constant value', 'a value you type, e.g. 0, Unknown, 2025-01-01'], ['ffill', 'Forward fill', 'previous row’s value · time-ordered data'],
      ['bfill', 'Backward fill', 'next row’s value · time-ordered data'], ['interp', 'Interpolate', 'straight line between the rows before and after · numbers, dates'],
      ['drop', 'Drop rows', 'remove rows with a missing value']],
    out: [['cap', 'Coerce', 'values beyond the bounds become the bound · the row stays'], ['remove', 'Remove rows', 'drop the rows with an outlier'],
      ['median', 'Replace with median', 'outliers treated as errors → median · robust'], ['log', 'Log transform', 'log(1 + x) on the whole column · values ≥ 0, right-skewed']]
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
        c.lo = lo; c.hi = hi; c.nn = a.length; c.outliers = detect === 'iqr' ? c.iqr : detect === 'z' ? c.z : (function () { var b = bounds(a); return a.filter(function (v) { return v < b.lo || v > b.hi; }).length; })(); c.var = true;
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
  function pin(id, d) { var v = $(id) && $(id).value.trim(); return v === '' || v == null || isNaN(Number(v)) ? d : Number(v); }
  function ruleName() { return { iqr: '1.5 × IQR', z: '|z| > 3', pct: ord(pin('dqpl', 1)) + ' … ' + ord(pin('dqph', 99)) + ' percentile', custom: 'custom bounds' }[detect]; }
  function bounds(a) {
    var s = a.slice().sort(function (x, y) { return x - y; });
    if (detect === 'pct') { var pl = Math.min(Math.max(pin('dqpl', 1), 0), 50), ph = Math.max(Math.min(pin('dqph', 99), 100), 50), lo = quant(s, pl / 100), hi = quant(s, ph / 100);
      return { lo: lo, hi: hi, how: ord(pl) + ' percentile = ' + fmt(r4(lo)) + ', ' + ord(ph) + ' = ' + fmt(r4(hi)) }; }
    if (detect === 'custom') { var cl = pin('dqcl', -Infinity), ch = pin('dqch', Infinity); return { lo: cl, hi: ch, how: 'min = ' + (isFinite(cl) ? fmt(cl) : '—') + ', max = ' + (isFinite(ch) ? fmt(ch) : '—') }; }
    if (detect === 'iqr') { var q1 = quant(s, 0.25), q3 = quant(s, 0.75), iqr = q3 - q1; return { lo: q1 - 1.5 * iqr, hi: q3 + 1.5 * iqr, how: 'Q1 = ' + fmt(q1) + ', Q3 = ' + fmt(q3) + ', IQR = ' + fmt(iqr) }; }
    var m = 0; a.forEach(function (v) { m += v; }); m /= a.length; var sd = 0; a.forEach(function (v) { sd += (v - m) * (v - m); }); sd = Math.sqrt(sd / (a.length - 1));
    return { lo: m - 3 * sd, hi: m + 3 * sd, how: 'mean = ' + fmt(m) + ', std = ' + fmt(sd) };
  }

  function build() {
    var cs = cols(), box = $('dqlist2'), keep = {}, had = false;
    box.querySelectorAll('input').forEach(function (c) { had = true; if (c.checked) keep[c.value] = 1; });
    box.textContent = '';
    report(cs);
    var list = mode === 'miss' ? cs : cs.filter(function (c) { return c.var; });
    list.forEach(function (c) {
      var cnt = mode === 'miss' ? c.missing : c.outliers;
      var lab = document.createElement('label'); lab.className = 'chk' + (cnt ? '' : ' z');
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = c.name; cb.checked = had ? !!keep[c.name] : cnt > 0 && (mode === 'miss' || c.k > 10); // ordinal scores (≤ 10 levels) are listed but not pre-selected
      var sp = document.createElement('span'); sp.textContent = c.name;
      var em = document.createElement('em'); em.textContent = cnt + (mode === 'miss' && c.type !== 'num' ? ' · ' + (c.type === 'date' ? 'date' : 'cat') : '');
      lab.setAttribute('data-type', c.type);
      lab.appendChild(cb); lab.appendChild(sp); lab.appendChild(em); box.appendChild(lab);
    });
    var any = list.some(function (c) { return mode === 'miss' ? c.missing : c.outliers; });
    $('dqk2').textContent = (mode === 'miss' ? 'FEATURES · missing count' : 'NUMERICAL FEATURES · outlier count') + (any ? '' : ' · none found ✓');
    $('dqk1').textContent = mode === 'miss' ? 'MISSING VALUE IMPUTATION · METHOD' : 'OUTLIER TREATMENT';
    methods();
    $('dqdetect').hidden = mode !== 'out';
    ['iqr', 'z', 'pct', 'custom'].forEach(function (k) { var b = $('dd-' + k); b.classList.toggle('on', detect === k); b.setAttribute('aria-pressed', detect === k); });
    $('dqpct').hidden = detect !== 'pct'; $('dqcust').hidden = detect !== 'custom';
    $('dqgo').textContent = mode === 'miss' ? 'Impute missing values →' : 'Treat outliers →';
    $('dqds').textContent = site().dsName();
    count();
  }
  function setMode(m) { mode = m; ['miss', 'out'].forEach(function (k) { var b = $('qm-' + k); b.classList.toggle('on', k === m); b.setAttribute('aria-selected', k === m); }); $('dqlist2').textContent = ''; build(); }
  function chosen() { return [].map.call($('dqlist2').querySelectorAll('input:checked'), function (c) { return c.value; }); }
  // which types are selected → which methods are valid; invalid ones stay visible but disabled, with the reason
  function selTypes() { var ts = {}; $('dqlist2').querySelectorAll('input:checked').forEach(function (c) { ts[c.parentNode.getAttribute('data-type')] = 1; }); return Object.keys(ts); }
  function methods() {
    var ts = mode === 'miss' ? selTypes() : [], mb = $('dqmethods'); mb.textContent = '';
    var sel = {}; chosen().forEach(function (n) { sel[n] = 1; }); var sc = cols().filter(function (c) { return sel[c.name] && c.var; });
    // outliers: log(1 + x) needs values ≥ 0 and a right (positive) skew; the other treatments work on any numerical feature
    var outWhy = function (m) {
      if (m !== 'log') return '';
      var neg = sc.filter(function (c) { return c.min < 0; }).map(function (c) { return c.name; }), left = sc.filter(function (c) { return !(c.skew > 0); }).map(function (c) { return c.name; });
      return neg.length ? 'needs values ≥ 0: ' + neg.slice(0, 3).join(', ') : left.length ? 'only for right-skewed data: ' + left.slice(0, 3).join(', ') + ' is not' : '';
    };
    var valid = function (m) { return mode === 'miss' ? ts.every(function (ty) { return ok4(m, ty); }) : !outWhy(m); };
    if (mode === 'out' && !valid(meth.out)) meth.out = 'cap';
    if (mode === 'miss' && !valid(meth.miss)) meth.miss = ['median', 'mode'].filter(valid)[0] || 'mode';
    M[mode].forEach(function (m) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-m', m[0]);
      var on = valid(m[0]), why = on ? '' : mode === 'out' ? outWhy(m[0]) : 'not for ' + ts.filter(function (ty) { return !ok4(m[0], ty); }).map(function (ty) { return TYPE_NAME[ty]; }).join(', ') + ' data';
      b.className = (meth[mode] === m[0] ? 'on' : '') + (on ? '' : ' off'); b.disabled = !on; b.setAttribute('aria-pressed', meth[mode] === m[0]);
      b.innerHTML = '<b>' + m[1] + '</b><span>' + esc(why || m[2]) + '</span>'; if (why) b.title = m[1] + ': ' + why; mb.appendChild(b);
    });
    var tip = $('dqtip'); tip.hidden = !(mode === 'miss' && ts.indexOf('date') >= 0);
    $('dqconst').hidden = !(mode === 'miss' && meth.miss === 'constant');
    preview();
  }
  // ---------- outlier preview: where the bounds are and what happens on each side ----------
  var pvCol = null;
  function preview() {
    var box = $('dqprev'); if (!box) return;
    var names = mode === 'out' ? chosen() : [];
    if (!names.length) { box.hidden = true; return; }
    if (names.indexOf(pvCol) < 0) pvCol = names[0];
    var T = site().table(), j = T.head.indexOf(pvCol), a = T.rows.map(function (r) { return num(r[j]); }).filter(function (v) { return !isNaN(v); });
    if (a.length < 3) { box.hidden = true; return; }
    var s = a.slice().sort(function (x, y) { return x - y; }), b = bounds(a), mn = s[0], mx = s[s.length - 1], med = quant(s, 0.5);
    var mean = 0; a.forEach(function (v) { mean += v; }); mean /= a.length; var sd = 0; a.forEach(function (v) { sd += (v - mean) * (v - mean); }); sd = Math.sqrt(sd / (a.length - 1));
    var nLo = a.filter(function (v) { return v < b.lo; }).length, nHi = a.filter(function (v) { return v > b.hi; }).length, m = meth.out;
    // axis: the data range, widened a little so a bound just outside it is still visible
    var span = (mx - mn) || 1, x0 = mn - span * 0.04, x1 = mx + span * 0.04;
    var inLo = isFinite(b.lo) && b.lo > x0, inHi = isFinite(b.hi) && b.hi < x1;
    var W = 1000, H = 250, L = 20, Rr = 20, top = 56, base = 186, X = function (v) { return L + (Math.min(Math.max(v, x0), x1) - x0) / (x1 - x0) * (W - L - Rr); };
    var nb = 40, bw = (mx - mn) / nb || 1, cnt = [], i; for (i = 0; i < nb; i++) cnt.push({ lo: 0, mid: 0, hi: 0 });
    a.forEach(function (v) { var k = Math.min(nb - 1, Math.floor((v - mn) / bw)); cnt[k][v < b.lo ? 'lo' : v > b.hi ? 'hi' : 'mid']++; });
    var cmax = 1; cnt.forEach(function (c) { cmax = Math.max(cmax, c.lo + c.mid + c.hi); });
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="' + esc(pvCol) + ': ' + nLo + ' values below ' + fmt(r4(b.lo)) + ', ' + nHi + ' above ' + fmt(r4(b.hi)) + '">';
    if (inLo) svg += '<rect x="' + L + '" y="' + (top - 8) + '" width="' + (X(b.lo) - L) + '" height="' + (base - top + 8) + '" fill="#FDECEC"/>';
    if (inHi) svg += '<rect x="' + X(b.hi) + '" y="' + (top - 8) + '" width="' + (W - Rr - X(b.hi)) + '" height="' + (base - top + 8) + '" fill="#FDECEC"/>';
    cnt.forEach(function (c, k) { var xa = X(mn + k * bw) + 1, w = Math.max(1, X(mn + (k + 1) * bw) - X(mn + k * bw) - 2), y = base;
      [['mid', '#2E2E38', 0.75], ['lo', '#E0362C', 1], ['hi', '#E0362C', 1]].forEach(function (p) { var hgt = c[p[0]] / cmax * (base - top); if (!hgt) return; y -= hgt; svg += '<rect x="' + xa.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w.toFixed(1) + '" height="' + hgt.toFixed(1) + '" fill="' + p[1] + '" fill-opacity="' + p[2] + '"/>'; }); });
    svg += '<line x1="' + L + '" y1="' + base + '" x2="' + (W - Rr) + '" y2="' + base + '" stroke="#2E2E38" stroke-width="1.5"/>';
    svg += '<text x="' + L + '" y="' + (base + 20) + '" font-size="13" fill="#747480">min ' + fmt(r4(mn)) + '</text><text x="' + (W - Rr) + '" y="' + (base + 20) + '" font-size="13" fill="#747480" text-anchor="end">max ' + fmt(r4(mx)) + '</text>';
    // reference marks of the rule: mean ± 3·std for z-score, Q1 / Q3 for IQR, median otherwise
    var refs = detect === 'z' ? [[mean, 'mean']] : detect === 'iqr' ? [[quant(s, 0.25), 'Q1'], [quant(s, 0.75), 'Q3']] : [[med, 'median']];
    refs.forEach(function (rf) { svg += '<line x1="' + X(rf[0]) + '" y1="' + (base - 4) + '" x2="' + X(rf[0]) + '" y2="' + (base + 6) + '" stroke="#188CE5" stroke-width="2"/><text x="' + X(rf[0]) + '" y="' + (base + 38) + '" font-size="12.5" fill="#188CE5" text-anchor="middle">' + rf[1] + ' ' + fmt(r4(rf[0])) + '</text>'; });
    var tag = { iqr: ['Q1 − 1.5·IQR', 'Q3 + 1.5·IQR'], z: ['−3σ', '+3σ'], pct: [ord(pin('dqpl', 1)) + ' pct', ord(pin('dqph', 99)) + ' pct'], custom: ['min', 'max'] }[detect];
    [[b.lo, inLo, tag[0], 'start'], [b.hi, inHi, tag[1], 'end']].forEach(function (q, k) {
      if (!isFinite(q[0])) return; var xx = X(q[0]), anc = xx < 180 ? 'start' : xx > W - 180 ? 'end' : 'middle';
      svg += '<line x1="' + xx + '" y1="' + (top - 14) + '" x2="' + xx + '" y2="' + base + '" stroke="#B0241B" stroke-width="2.5" stroke-dasharray="6 4"' + (q[1] ? '' : ' opacity=".35"') + '/>';
      svg += '<text x="' + xx + '" y="' + (top - 40) + '" font-size="13" fill="#B0241B" text-anchor="' + anc + '">' + q[2] + (q[1] ? '' : ' · outside the data') + '</text><text x="' + xx + '" y="' + (top - 21) + '" font-size="17" font-weight="700" fill="#B0241B" text-anchor="' + anc + '">' + fmt(r4(q[0])) + '</text>';
    });
    svg += '</svg>';
    var act = function (n, side) {
      if (!n) return bi('no values ' + side, 'heç bir dəyər yoxdur');
      var bnd = side === 'below' ? b.lo : b.hi;
      return '<b>' + n + '</b> ' + (m === 'cap' ? bi('values → set to ', 'dəyər → ') + '<b>' + fmt(r4(bnd)) + '</b>' : m === 'remove' ? bi('rows removed', 'sətir silinir') : m === 'median' ? bi('values → median ', 'dəyər → median ') + '<b>' + fmt(r4(med)) + '</b>' : bi('values; log changes the whole column', 'dəyər; log bütün sütunu dəyişir'));
    };
    var h = '<div class="dq-pvh"><p class="dpk">' + bi('PREVIEW', 'ÖNİZLƏMƏ') + ' · ' + esc(pvCol) + '</p>' + (names.length > 1 ? '<div class="dq-pvt">' + names.map(function (n) { return '<button type="button" data-pv="' + esc(n) + '"' + (n === pvCol ? ' class="on"' : '') + '>' + esc(n) + '</button>'; }).join('') + '</div>' : '') + '</div>';
    h += svg + '<div class="dq-pvk" data-noi18n><div><span>' + bi('Below', 'Aşağı') + ' ' + (isFinite(b.lo) ? fmt(r4(b.lo)) : '—') + '</span><p>' + act(nLo, 'below') + '</p></div><div><span>' + bi('Kept', 'Qalır') + ' ' + (isFinite(b.lo) ? fmt(r4(b.lo)) : '−∞') + ' … ' + (isFinite(b.hi) ? fmt(r4(b.hi)) : '∞') + '</span><p><b>' + (a.length - nLo - nHi) + '</b> ' + bi('values unchanged', 'dəyər dəyişmir') + '</p></div><div><span>' + bi('Above', 'Yuxarı') + ' ' + (isFinite(b.hi) ? fmt(r4(b.hi)) : '—') + '</span><p>' + act(nHi, 'above') + '</p></div></div>';
    if (detect === 'z') h += '<p class="dqfoot">z = (x − mean) / std · mean = ' + fmt(r4(mean)) + ', std = ' + fmt(r4(sd)) + ' → −3σ = ' + fmt(r4(b.lo)) + ', +3σ = ' + fmt(r4(b.hi)) + '</p>';
    box.innerHTML = h; box.hidden = false;
  }
  function count() { var n = chosen().length; $('dqcount2').textContent = n + (n === 1 ? ' feature selected' : ' features selected'); }

  function apply() {
    var msg = $('dqmsg2'); msg.textContent = '';
    var names = chosen(); if (!names.length) { msg.textContent = 'Select at least one feature.'; return; }
    var T = site().table(), head = T.head, rows = T.rows.map(function (r) { return r.slice(); }), info = [], drop = {}, m = meth[mode];
    var byName = {}; cols().forEach(function (c) { byName[c.name] = c; });
    if (mode === 'out' && detect === 'custom' && $('dqcl').value.trim() === '' && $('dqch').value.trim() === '') { msg.textContent = 'Type a min, a max or both.'; $('dqcl').focus(); return; }
    if (mode === 'miss' && m === 'constant' && $('dqconstv').value.trim() === '') { msg.textContent = 'Type the constant value.'; $('dqconstv').focus(); return; }
    names.forEach(function (nm) {
      var c = byName[nm]; if (!c) return; var j = c.j, raw = rows.map(function (r) { return r[j]; });
      if (mode === 'miss') {
        var idx = []; raw.forEach(function (v, i) { if (miss(v)) idx.push(i); });
        if (m === 'drop') { idx.forEach(function (i) { drop[i] = 1; }); info.push({ name: nm, n: idx.length, what: bi('rows dropped', 'sətir silindi') }); return; }
        var fill, xs = raw.filter(function (v) { return !miss(v); }), ty = c.type;
        if (!ok4(m, ty)) { info.push({ name: nm, n: 0, what: bi('skipped: ' + m + ' is not valid for ' + TYPE_NAME[ty] + ' data', 'ötürüldü: ' + m + ' ' + TYPE_NAME[ty] + ' data üçün keçərli deyil'), skip: true }); return; }
        withTime = ty === 'date' && xs.some(function (v) { return /\d:\d/.test(String(v)); });
        var val = ty === 'date' ? dt : num, out = ty === 'date' ? iso : function (x) { return x; };
        if (m === 'ffill' || m === 'bfill' || m === 'interp') {
          var prev = [], next = [], last = -1; raw.forEach(function (v, i) { if (!miss(v)) last = i; prev[i] = last; });
          last = -1; for (var i2 = raw.length - 1; i2 >= 0; i2--) { if (!miss(raw[i2])) last = i2; next[i2] = last; }
          var done = 0;
          idx.forEach(function (i) {
            var p = prev[i], q = next[i], v = null;
            if (m === 'ffill') v = p >= 0 ? raw[p] : null;
            else if (m === 'bfill') v = q >= 0 ? raw[q] : null;
            else if (p >= 0 && q >= 0) { var a0 = val(raw[p]), a1 = val(raw[q]), x = a0 + (a1 - a0) * (i - p) / (q - p); v = ty === 'date' ? iso(x) : r4(x); }
            else if (p >= 0 || q >= 0) v = raw[p >= 0 ? p : q];
            if (v != null) { rows[i][j] = v; done++; }
          });
          var nm2 = { ffill: bi('filled with the previous row’s value', 'əvvəlki sətrin dəyəri ilə dolduruldu'), bfill: bi('filled with the next row’s value', 'növbəti sətrin dəyəri ilə dolduruldu'), interp: bi('interpolated between neighbouring rows', 'qonşu sətirlər arasında interpolyasiya olundu') }[m];
          info.push({ name: nm, n: done, what: nm2 + (done < idx.length ? ' · ' + (idx.length - done) + bi(' left empty (no neighbour)', ' boş qaldı (qonşu yoxdur)') : '') }); return;
        }
        if (m === 'constant') { var cv = $('dqconstv').value.trim(); fill = ty === 'num' && !isNaN(num(cv)) ? num(cv) : ty === 'date' && !isNaN(dt(cv)) ? iso(dt(cv)) : cv; }
        else if (m === 'mode') { var cnt = {}, best = null; xs.forEach(function (v) { var k = String(v).trim(); cnt[k] = (cnt[k] || 0) + 1; if (best == null || cnt[k] > cnt[best]) best = k; }); fill = ty === 'num' ? num(best) : best; }
        else { var a = xs.map(val).filter(function (v) { return !isNaN(v); }).sort(function (x, y) { return x - y; }); var st = m === 'mean' ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : quant(a, 0.5); fill = ty === 'date' ? out(st) : m === 'mean' ? r4(st) : st; }
        idx.forEach(function (i) { rows[i][j] = fill; });
        info.push({ name: nm, n: idx.length, what: bi('values filled with ', 'dəyər dolduruldu: ') + '<b>' + fmt(fill) + '</b>' + ' (' + (m === 'constant' ? 'constant' : m) + (ty === 'date' ? ' date' : '') + ')' });
      } else {
        var x = raw.map(num), ok = x.filter(function (v) { return !isNaN(v); }), b = bounds(ok), oi = [];
        x.forEach(function (v, i) { if (!isNaN(v) && (v < b.lo || v > b.hi)) oi.push(i); });
        var rng = bi('bounds ', 'sərhədlər ') + fmt(r4(b.lo)) + ' … ' + fmt(r4(b.hi)) + ' (' + ruleName() + '; ' + b.how + ')';
        if (m === 'remove') { oi.forEach(function (i) { drop[i] = 1; }); info.push({ name: nm, n: oi.length, what: bi('rows with an outlier removed', 'outlier olan sətir silindi'), rng: rng }); return; }
        if (m === 'log') {
          if (Math.min.apply(null, ok) <= -1) { info.push({ name: nm, n: 0, what: bi('skipped: log needs values above −1', 'ötürüldü: log üçün dəyərlər −1-dən böyük olmalıdır'), skip: true }); return; }
          x.forEach(function (v, i) { if (!isNaN(v)) rows[i][j] = r4(Math.log1p(v)); });
          var after = x.filter(function (v) { return !isNaN(v); }).map(Math.log1p), b2 = bounds(after), left = after.filter(function (v) { return v < b2.lo || v > b2.hi; }).length;
          info.push({ name: nm, n: oi.length, what: bi('column log-transformed; outliers left: ', 'sütuna log tətbiq olundu; qalan outlier: ') + '<b>' + left + '</b>', rng: rng }); return;
        }
        var s = ok.slice().sort(function (p, q) { return p - q; }), med = quant(s, 0.5);
        oi.forEach(function (i) { rows[i][j] = m === 'cap' ? r4(x[i] < b.lo ? b.lo : b.hi) : med; });
        info.push({ name: nm, n: oi.length, what: m === 'cap' ? bi('values coerced to the bounds', 'dəyər sərhədə çəkildi (coerce)') : bi('values replaced with the median ', 'dəyər median ilə əvəzləndi: ') + '<b>' + fmt(med) + '</b>', rng: rng });
      }
    });
    var keepRows = rows.filter(function (r, i) { return !drop[i]; });
    var base = T.name.replace(/\.(csv|xlsx|tsv|txt)$/i, '').replace(/_clean$/, '');
    lastName = base + '_clean.csv';
    site().replace([head].concat(keepRows), lastName);
    // what changed: every treated cell (old → new) and every removed row, kept for the data view
    var js = names.map(function (nm) { return byName[nm] && byName[nm].j; }).filter(function (j) { return j != null; }), ch = {};
    T.rows.forEach(function (r, i) { js.forEach(function (j) { if (!drop[i] && String(r[j] == null ? '' : r[j]) !== String(rows[i][j] == null ? '' : rows[i][j])) { (ch[i] = ch[i] || {})[j] = 1; } }); });
    diff = { head: head, js: js, old: T.rows, neu: rows, drop: drop, ch: ch, view: 'changed' };
    render(info, T.rows.length, keepRows.length);
  }

  function render(info, n0, n1) {
    var h = '<p class="cik">' + (mode === 'miss' ? 'MISSING VALUE IMPUTATION' : 'OUTLIER TREATMENT') + ' · ' + esc(lastName) + '</p>';
    h += '<div class="dup-kpi"><div><b>' + n0.toLocaleString('en-US') + '</b><span data-noi18n>' + bi('rows before', 'əvvəl sətir') + '</span></div><div><b>' + n1.toLocaleString('en-US') + '</b><span data-noi18n>' + bi('rows after', 'sonra sətir') + '</span></div>' +
      '<div><b>' + info.filter(function (x) { return !x.skip; }).length + '</b><span data-noi18n>' + bi('features treated', 'emal olunan sütun') + '</span></div><div><b>' + info.reduce(function (s, x) { return s + (x.skip ? 0 : x.n); }, 0).toLocaleString('en-US') + '</b><span data-noi18n>' + bi(mode === 'miss' ? 'missing values handled' : 'outliers handled', mode === 'miss' ? 'çatışmayan dəyər emal olundu' : 'outlier emal olundu') + '</span></div></div>';
    h += '<div class="citw"><table class="citbl dup-t"><thead><tr><th>Feature</th><th>' + (mode === 'miss' ? 'Missing' : 'Outliers') + '</th><th>Result</th>' + (mode === 'out' ? '<th>Detection</th>' : '') + '</tr></thead><tbody>' +
      info.map(function (x) { return '<tr' + (x.skip ? ' class="dup"' : '') + '><td><b>' + esc(x.name) + '</b></td><td>' + x.n.toLocaleString('en-US') + '</td><td data-noi18n>' + x.what + '</td>' + (mode === 'out' ? '<td data-noi18n class="dq-rng">' + (x.rng || '') + '</td>' : '') + '</tr>'; }).join('') + '</tbody></table></div>';
    h += '<div class="dq-dv"><div class="dq-dvh"><p class="cik">' + bi('DATA AFTER TREATMENT', 'EMALDAN SONRA DATA') + '</p><div class="dup-mode dq-dvt"><button type="button" data-v="changed" class="on">' + bi('Changed rows', 'Dəyişən sətirlər') + '</button><button type="button" data-v="all">' + bi('All rows', 'Bütün sətirlər') + '</button></div></div>' +
      '<p class="dq-lg" data-noi18n><span class="dq-c">' + bi('old', 'köhnə') + ' → <b>' + bi('new', 'yeni') + '</b></span> ' + bi('changed value', 'dəyişən dəyər') + ' &nbsp; <span class="dq-d">' + bi('removed row', 'silinən sətir') + '</span></p><div id="dqdv"></div></div>';
    h += '<p class="dup-done" data-noi18n>✓ ' + bi('All sessions now use the cleaned data.', 'Bütün sessiyalar indi təmizlənmiş datadan istifadə edir.') + '</p>';
    h += '<div class="dup-act"><button id="dqcsv" type="button" class="btn">Save data · CSV</button><button id="dqxlsx" type="button" class="btn ghostb">Save data · Excel</button></div>';
    var out = $('dqout2'); out.innerHTML = h; out.hidden = false; dataView(); out.scrollIntoView({ behavior: 'smooth', block: 'start' });
    build();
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

  function mount() {
    if (!$('dq2btn')) return;
    $('dq2btn').addEventListener('click', function () {
      var p = $('dq2panel'), open = p.hidden; p.hidden = !open; this.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { build(); setTimeout(function () { p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 30); }
    });
    $('qm-miss').addEventListener('click', function () { setMode('miss'); });
    $('qm-out').addEventListener('click', function () { setMode('out'); });
    $('dd-iqr').addEventListener('click', function () { detect = 'iqr'; build(); });
    $('dd-z').addEventListener('click', function () { detect = 'z'; build(); });
    $('dd-pct').addEventListener('click', function () { detect = 'pct'; build(); });
    $('dd-custom').addEventListener('click', function () { detect = 'custom'; build(); });
    var tmr; ['dqpl', 'dqph', 'dqcl', 'dqch'].forEach(function (id) { $(id).addEventListener('input', function () { clearTimeout(tmr); tmr = setTimeout(build, 350); }); });
    $('dqmethods').addEventListener('click', function (e) { var b = e.target.closest('[data-m]'); if (!b) return; meth[mode] = b.getAttribute('data-m'); build(); });
    $('dqlist2').addEventListener('change', function () { count(); methods(); });
    $('dqprev').addEventListener('click', function (e) { var b = e.target.closest('[data-pv]'); if (b) { pvCol = b.getAttribute('data-pv'); preview(); } });
    $('dqall2').addEventListener('click', function () { $('dqlist2').querySelectorAll('input').forEach(function (c) { c.checked = true; }); count(); methods(); });
    $('dqnone2').addEventListener('click', function () { $('dqlist2').querySelectorAll('input').forEach(function (c) { c.checked = false; }); count(); methods(); });
    $('dqgo').addEventListener('click', apply);
    $('dqout2').addEventListener('click', function (e) { var v = e.target.closest('[data-v]'); if (v && diff) { diff.view = v.getAttribute('data-v'); dataView(); return; } if (e.target.id === 'dqcsv') save('csv'); else if (e.target.id === 'dqxlsx') save('xlsx'); });
    var wait = setInterval(function () { if (site() && site().table) { clearInterval(wait); site().onData(function () { if (site().dsName() !== lastName) $('dqout2').hidden = true; if (!$('dq2panel').hidden) { $('dqlist2').textContent = ''; build(); } }); } }, 100);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
