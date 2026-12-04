/* Session 2 · Diagnostic analytics on the data loaded in the site (same data as Session 1).
   The student picks a target variable and features. Three views:
     • Feature report — every feature tested against the target, ranked by effect size (which features matter most);
     • Statistical tests — Chi-square (categorical × categorical), ANOVA (numerical × categorical) and Pearson /
       Spearman (numerical × numerical). The assumptions of Pearson (both variables roughly normal, no strong outliers)
       are checked automatically: when they hold Pearson is used and Spearman is grey, otherwise the other way round;
     • Correlation matrix — all numerical features with heatmap colours (Pearson or Spearman).
   Types: a numerical column with more than 10 distinct values is numerical; text columns and numbers with 2–10
   distinct values (codes) are categorical (up to 30 levels). Identifier and constant columns are left out. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function site() { return window.HRSite; }
  function bi(en, az) { return '<span class="ci-en">' + en + '</span><span class="ci-az">' + az + '</span>'; }

  // ---------- distributions ----------
  function lgamma(x) {
    var c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    var y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); var s = 1.000000000190015;
    for (var j = 0; j < 6; j++) s += c[j] / ++y;
    return -t + Math.log(2.5066282746310005 * s / x);
  }
  function betacf(a, b, x) {
    var qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; var h = d;
    for (var m = 1; m <= 300; m++) {
      var m2 = 2 * m, aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d;
      var del = d * c; h *= del; if (Math.abs(del - 1) < 3e-14) break;
    }
    return h;
  }
  function ibeta(x, a, b) {
    if (x <= 0) return 0; if (x >= 1) return 1;
    var bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  function gammaQ(a, x) { // upper regularized incomplete gamma
    if (x <= 0) return 1;
    if (x < a + 1) { var ap = a, sum = 1 / a, del = sum; for (var n = 0; n < 1000; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-15) break; }
      return 1 - sum * Math.exp(-x + a * Math.log(x) - lgamma(a)); }
    var b = x + 1 - a, c = 1e300, d = 1 / b, h = d;
    for (var i = 1; i < 1000; i++) { var an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; var dl = d * c; h *= dl; if (Math.abs(dl - 1) < 1e-15) break; }
    return Math.exp(-x + a * Math.log(x) - lgamma(a)) * h;
  }
  function pT(t, df) { return ibeta(df / (df + t * t), df / 2, 0.5); }              // two-sided
  function pF(F, d1, d2) { return F <= 0 ? 1 : ibeta(d2 / (d2 + d1 * F), d2 / 2, d1 / 2); }
  function pChi(x, df) { return gammaQ(df / 2, x / 2); }

  // ---------- columns ----------
  function num(v) { if (v == null) return NaN; var s = String(v).trim(); if (!s) return NaN; var n = Number(s.replace(/\s/g, '').replace(/^(-?\d+),(\d+)$/, '$1.$2')); return isFinite(n) ? n : NaN; }
  function miss(v) { return v == null || String(v).trim() === '' || /^(na|nan|null|none|n\/a|-)$/i.test(String(v).trim()); }
  var COLS = [];
  function readCols() {
    COLS = [];
    var all = site().allCols(), names = {}; all.forEach(function (c) { names[c.name] = 1; });
    all.forEach(function (c) {
      if (/^Z./.test(c.name) && names[c.name.slice(1)]) return; // derived z-score of another column
      var lv = {}, k = 0, nonMiss = 0;
      c.raw.forEach(function (v) { if (miss(v)) return; nonMiss++; var key = String(v).trim(); if (!(key in lv)) { lv[key] = 1; k++; } });
      if (k < 2) return; // constant
      if (c.numeric) {
        var x = c.raw.map(num);
        if (k > 10) {
          var ints = x.every(function (v) { return isNaN(v) || v === Math.round(v); });
          if (k === nonMiss && ints && /id$|number$|^id|code$/i.test(c.name)) return; // identifier
          if (k === nonMiss && ints && nonMiss > 50) return;
          COLS.push({ name: c.name, type: 'num', x: x });
          return;
        }
      }
      if (k > 30) return;
      COLS.push({ name: c.name, type: 'cat', x: c.raw.map(function (v) { return miss(v) ? null : String(v).trim(); }), k: k });
    });
  }
  function col(name) { for (var i = 0; i < COLS.length; i++) if (COLS[i].name === name) return COLS[i]; return null; }

  // ---------- statistics ----------
  function moments(a) {
    var n = a.length, m = 0; a.forEach(function (v) { m += v; }); m /= n;
    var s2 = 0, s3 = 0, s4 = 0; a.forEach(function (v) { var d = v - m; s2 += d * d; s3 += d * d * d; s4 += d * d * d * d; });
    s2 /= n; s3 /= n; s4 /= n;
    return { n: n, mean: m, sd: Math.sqrt(s2), skew: s2 ? s3 / Math.pow(s2, 1.5) : 0, kurt: s2 ? s4 / (s2 * s2) - 3 : 0 };
  }
  function outliers(a) { // share beyond 3 standard deviations
    var mo = moments(a), k = 0; a.forEach(function (v) { if (Math.abs(v - mo.mean) > 3 * mo.sd) k++; }); return k / a.length;
  }
  function normalCheck(a) {
    var mo = moments(a), out = outliers(a);
    return { skew: mo.skew, kurt: mo.kurt, out: out, ok: Math.abs(mo.skew) < 1 && Math.abs(mo.kurt) < 3 && out <= 0.01 };
  }
  function pearsonR(x, y) {
    var n = x.length, mx = 0, my = 0; for (var i = 0; i < n; i++) { mx += x[i]; my += y[i]; } mx /= n; my /= n;
    var sxy = 0, sxx = 0, syy = 0; for (i = 0; i < n; i++) { var a = x[i] - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0;
  }
  function ranks(a) {
    var idx = a.map(function (v, i) { return i; }).sort(function (i, j) { return a[i] - a[j]; }), r = new Array(a.length);
    for (var i = 0; i < idx.length;) { var j = i; while (j + 1 < idx.length && a[idx[j + 1]] === a[idx[i]]) j++; var av = (i + j) / 2 + 1; for (var k = i; k <= j; k++) r[idx[k]] = av; i = j + 1; }
    return r;
  }
  function corrTest(r, n) { var t = r * Math.sqrt((n - 2) / Math.max(1e-12, 1 - r * r)); return Math.abs(r) >= 1 ? 0 : pT(t, n - 2); }
  function pairs(a, b) { var x = [], y = []; for (var i = 0; i < a.x.length; i++) { var u = a.x[i], v = b.x[i]; if (u == null || v == null || (typeof u === 'number' && isNaN(u)) || (typeof v === 'number' && isNaN(v))) continue; x.push(u); y.push(v); } return { x: x, y: y }; }

  function testNumNum(a, b) {
    var p = pairs(a, b), n = p.x.length; if (n < 4) return null;
    var na = normalCheck(p.x), nb = normalCheck(p.y), ok = na.ok && nb.ok;
    var r = pearsonR(p.x, p.y), rs = pearsonR(ranks(p.x), ranks(p.y));
    return { kind: 'corr', n: n, pearson: { r: r, p: corrTest(r, n) }, spearman: { r: rs, p: corrTest(rs, n) }, normA: na, normB: nb, usePearson: ok,
      effect: Math.abs(ok ? r : rs), p: ok ? corrTest(r, n) : corrTest(rs, n), test: ok ? 'Pearson' : 'Spearman', stat: ok ? r : rs };
  }
  function testNumCat(numC, catC) {
    var g = {}, all = [];
    for (var i = 0; i < numC.x.length; i++) { var v = numC.x[i], c = catC.x[i]; if (c == null || isNaN(v)) continue; (g[c] = g[c] || []).push(v); all.push(v); }
    var keys = Object.keys(g).filter(function (k) { return g[k].length > 1; }); if (keys.length < 2) return null;
    var N = 0, gm = 0; keys.forEach(function (k) { g[k].forEach(function (v) { gm += v; N++; }); }); gm /= N;
    var ssb = 0, ssw = 0; keys.forEach(function (k) { var a = g[k], m = 0; a.forEach(function (v) { m += v; }); m /= a.length; ssb += a.length * (m - gm) * (m - gm); a.forEach(function (v) { ssw += (v - m) * (v - m); }); });
    var d1 = keys.length - 1, d2 = N - keys.length, F = (ssb / d1) / (ssw / d2 || 1e-12), eta2 = ssb / (ssb + ssw || 1);
    var means = keys.map(function (k) { var m = 0; g[k].forEach(function (v) { m += v; }); return { level: k, n: g[k].length, mean: m / g[k].length }; }).sort(function (a, b) { return b.mean - a.mean; });
    return { kind: 'anova', n: N, F: F, d1: d1, d2: d2, p: pF(F, d1, d2), eta2: eta2, effect: Math.sqrt(eta2), test: 'ANOVA', means: means, num: numC.name, cat: catC.name };
  }
  function testCatCat(a, b) {
    var t = {}, ra = {}, rb = {}, n = 0;
    for (var i = 0; i < a.x.length; i++) { var u = a.x[i], v = b.x[i]; if (u == null || v == null) continue; var k = u + '\u0001' + v; t[k] = (t[k] || 0) + 1; ra[u] = (ra[u] || 0) + 1; rb[v] = (rb[v] || 0) + 1; n++; }
    var A = Object.keys(ra), B = Object.keys(rb); if (A.length < 2 || B.length < 2) return null;
    var chi = 0, low = 0;
    A.forEach(function (u) { B.forEach(function (v) { var e = ra[u] * rb[v] / n, o = t[u + '\u0001' + v] || 0; chi += (o - e) * (o - e) / e; if (e < 5) low++; }); });
    var df = (A.length - 1) * (B.length - 1), V = Math.sqrt(chi / (n * (Math.min(A.length, B.length) - 1)));
    return { kind: 'chi', n: n, chi: chi, df: df, p: pChi(chi, df), V: V, effect: V, test: 'Chi-square', lowExp: low / (A.length * B.length) };
  }
  function test(target, feat) {
    if (target.type === 'num' && feat.type === 'num') return testNumNum(feat, target);
    if (target.type === 'num') return testNumCat(target, feat);
    if (feat.type === 'num') return testNumCat(feat, target);
    return testCatCat(feat, target);
  }

  // ---------- formatting ----------
  function f(x, d) { return Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
  function fp(p) { return p < 0.001 ? '&lt; 0.001' : f(p, 3); }
  function strength(r) { // effect: |r|, η or Cramér's V
    if (r.kind === 'chi') { var V = r.V; return V > 0.25 ? ['very strong', 'çox güclü'] : V > 0.15 ? ['strong', 'güclü'] : V > 0.10 ? ['moderate', 'orta'] : V > 0.05 ? ['weak', 'zəif'] : ['very weak', 'çox zəif']; }
    var e = r.effect; return e > 0.7 ? ['strong', 'güclü'] : e > 0.3 ? ['moderate', 'orta'] : e > 0.1 ? ['weak', 'zəif'] : ['very weak', 'çox zəif'];
  }
  function level(r) { // position on a low | medium | high track (each a third) and its colour
    var t1 = r.kind === 'chi' ? 0.10 : 0.30, t2 = r.kind === 'chi' ? 0.15 : 0.70, mx = r.kind === 'chi' ? 0.40 : 1, e = Math.min(r.effect, mx), pos;
    if (e <= t1) pos = e / t1 / 3; else if (e <= t2) pos = 1 / 3 + (e - t1) / (t2 - t1) / 3; else pos = 2 / 3 + (e - t2) / (mx - t2) / 3;
    return { pos: pos, col: e > t2 ? '#149174' : e > t1 ? '#E8A317' : '#D6334A' };
  }
  function effName(r) { return r.kind === 'chi' ? "Cramér's V" : r.kind === 'anova' ? 'η' : r.test === 'Pearson' ? '|r|' : '|ρ|'; }
  function sig(p) { return p < 0.05 ? '<span class="dg-yes">' + bi('significant', 'əhəmiyyətli') + '</span>' : '<span class="dg-no">' + bi('not significant', 'əhəmiyyətli deyil') + '</span>'; }

  // ---------- UI ----------
  var view = 'report', cmMethod = 'pearson', showP = false;
  function setName() {
    if (!$('dgpanel')) return;
    readCols();
    if (!$('dgpanel').hidden) build();
    $('dgout').hidden = true; $('dgout').textContent = '';
  }
  function build() {
    var sel = $('dgtarget'), keep = sel.value; sel.textContent = '';
    COLS.forEach(function (c) { var o = document.createElement('option'); o.value = c.name; o.textContent = c.name + (c.type === 'num' ? ' · numerical' : ' · categorical'); sel.appendChild(o); });
    var pref = ['Attrition', 'MonthlyIncome'];
    sel.value = col(keep) ? keep : (pref.filter(function (p) { return col(p); })[0] || (COLS[0] && COLS[0].name) || '');
    feats();
  }
  function feats() {
    var box = $('dglist'), t = $('dgtarget').value, keep = {}, had = false;
    box.querySelectorAll('input').forEach(function (c) { had = true; keep[c.value] = c.checked; });
    box.textContent = '';
    COLS.forEach(function (c) {
      if (c.name === t) return;
      var lab = document.createElement('label'); lab.className = 'chk';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = c.name; cb.checked = had && c.name in keep ? keep[c.name] : true;
      var sp = document.createElement('span'); sp.textContent = c.name;
      var em = document.createElement('em'); em.textContent = c.type === 'num' ? 'num' : 'cat';
      lab.appendChild(cb); lab.appendChild(sp); lab.appendChild(em); box.appendChild(lab);
    });
    $('dgsearch').value = ''; count();
  }
  function chosen() { return [].map.call($('dglist').querySelectorAll('input:checked'), function (c) { return c.value; }); }
  function count() { var n = chosen().length; $('dgcount').textContent = n + (n === 1 ? ' feature selected' : ' features selected'); }

  function run(v) {
    view = v || view;
    ['report', 'matrix'].forEach(function (k) { var b = $('dg-' + k); b.classList.toggle('on', k === view); b.setAttribute('aria-pressed', k === view ? 'true' : 'false'); });
    var msg = $('dgmsg'); msg.textContent = '';
    var T = col($('dgtarget').value), names = chosen();
    if (view !== 'matrix' && !T) { msg.textContent = 'Choose a target variable.'; return; }
    if (!names.length) { msg.textContent = 'Select at least one feature.'; return; }
    var out = $('dgout');
    out.innerHTML = view === 'report' ? report(T, names) : view === 'tests' ? tests(T, names) : matrix(T, names);
    out.hidden = false; out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function results(T, names) {
    return names.map(function (nm) { var c = col(nm); var r = c && test(T, c); if (r) { r.name = nm; r.ftype = c.type; } return r; }).filter(Boolean);
  }

  function report(T, names) {
    var rs = results(T, names).sort(function (a, b) { var A = a.kind === 'anova', B = b.kind === 'anova'; if (A !== B) return A ? 1 : -1; return A ? b.F - a.F : (level(b).pos - level(a).pos || a.p - b.p); });
    var sigs = rs.filter(function (r) { return r.p < 0.05; });
    var h = '<p class="cik">FEATURE REPORT · TARGET: ' + esc(T.name) + ' · ' + esc(site().dsName()) + '</p>';
    h += '<div class="citw"><table class="dg-rt"><thead><tr><th>Feature</th><th>Test</th><th class="dg-sc"><span class="dg-lv" data-noi18n><i>' + bi('low', 'zəif') + '</i><i>' + bi('medium', 'orta') + '</i><i>' + bi('high', 'güclü') + '</i></span></th><th>Significance</th></tr></thead><tbody>';
    rs.forEach(function (r) {
      var L = level(r), pos = Math.max(0.02, L.pos) * 100, inside = pos > 24, th = r.kind === 'chi' ? ['0.10', '0.15'] : ['0.30', '0.70'];
      var lab = effName(r) + ' = ' + f(r.effect, 2);
      h += '<tr' + (r.p < 0.05 ? '' : ' class="off"') + ' title="p ' + (r.p < 0.001 ? '< 0.001' : '= ' + f(r.p, 3)) + '"><td class="dg-f">' + esc(r.name) + '</td><td class="dg-tn">' + r.test + '</td>' +
        (r.kind === 'anova' ? '<td class="dg-sc dg-an"></td>' :
        '<td class="dg-sc"><div class="dg-trk"><i style="width:' + pos.toFixed(1) + '%;background:' + L.col + '">' + (inside ? '<b>' + lab + '</b>' : '') + '</i>' +
        (inside ? '' : '<b class="out" style="left:calc(' + pos.toFixed(1) + '% + 8px)">' + lab + '</b>') +
        '<em class="tk' + (pos > 33.4 ? ' in' : '') + '" style="left:33.33%">' + th[0] + '</em><em class="tk' + (pos > 66.7 ? ' in' : '') + '" style="left:66.67%">' + th[1] + '</em></div></td>') +
        '<td data-noi18n>' + (r.p < 0.05 ? '<span class="dg-badge ok"><i></i>' + bi('Important', 'Vacib') + '</span>' : '<span class="dg-badge no"><i></i>' + bi('Not important', 'Vacib deyil') + '</span>') + '<span class="dg-pv">p ' + (r.p < 0.001 ? '&lt; 0.001' : '= ' + f(r.p, 3)) + '</span></td></tr>';
    });
    h += '</tbody></table>';
    h += '</div>';
    return h;
  }

  function tests(T, names) {
    var rs = results(T, names), chi = rs.filter(function (r) { return r.kind === 'chi'; }), an = rs.filter(function (r) { return r.kind === 'anova'; }), co = rs.filter(function (r) { return r.kind === 'corr'; });
    var h = '<p class="cik">STATISTICAL TESTS · TARGET: ' + esc(T.name) + ' (' + (T.type === 'num' ? 'numerical' : 'categorical') + ')</p>';
    function sort(a) { return a.sort(function (x, y) { return x.p - y.p || y.effect - x.effect; }); }
    if (co.length) {
      h += '<h4 class="dg-h">Pearson / Spearman correlation <small>' + bi('numerical features × ' + esc(T.name), 'rəqəmsal dəyişənlər × ' + esc(T.name)) + '</small></h4>';
      h += '<p class="dg-note" data-noi18n>' + bi('Pearson needs both variables roughly normal (|skewness| &lt; 1, |excess kurtosis| &lt; 3) and no strong outliers (≤ 1% beyond 3 SD). When this holds Pearson is used; otherwise Spearman (rank-based). The test not used is grey.',
        'Pearson üçün hər iki dəyişən təxminən normal olmalıdır (|skewness| &lt; 1, |excess kurtosis| &lt; 3) və güclü outlier olmamalıdır (3 SD-dən kənarda ≤ 1%). Bu ödənirsə Pearson, əks halda Spearman (rank əsaslı) istifadə olunur. İstifadə olunmayan test bozdur.') + '</p>';
      var tn = normalCheck(T.x.filter(function (v) { return !isNaN(v); }));
      h += '<div class="citw"><table class="citbl dg-t"><thead><tr><th>Feature</th><th>n</th><th>Assumptions</th><th>Pearson r</th><th>p</th><th>Spearman ρ</th><th>p</th><th>Result</th></tr></thead><tbody>';
      sort(co).forEach(function (r) {
        var why = [];
        if (!r.normA.ok) why.push(esc(r.name) + ': skew ' + f(r.normA.skew, 2) + (r.normA.out > 0.01 ? ', outliers ' + f(r.normA.out * 100, 1) + '%' : ''));
        if (!r.normB.ok) why.push(esc(T.name) + ': skew ' + f(r.normB.skew, 2) + (r.normB.out > 0.01 ? ', outliers ' + f(r.normB.out * 100, 1) + '%' : ''));
        var P = r.usePearson ? '' : ' class="dg-grey"', S = r.usePearson ? ' class="dg-grey"' : '';
        h += '<tr><td>' + esc(r.name) + '</td><td>' + r.n.toLocaleString('en-US') + '</td><td class="dg-as" data-noi18n>' + (r.usePearson ? '<span class="dg-yes">✓ ' + bi('met → Pearson', 'ödənir → Pearson') + '</span>' : '<span class="dg-warn">✗ ' + bi('not met → Spearman', 'ödənmir → Spearman') + '</span><small>' + why.join('; ') + '</small>') + '</td>' +
          '<td' + P + '><b>' + f(r.pearson.r, 3) + '</b></td><td' + P + '>' + fp(r.pearson.p) + '</td><td' + S + '><b>' + f(r.spearman.r, 3) + '</b></td><td' + S + '>' + fp(r.spearman.p) + '</td><td data-noi18n>' + sig(r.p) + ' · ' + bi(strength(r)[0], strength(r)[1]) + '</td></tr>';
      });
      h += '</tbody></table></div>';
      void tn;
    } else if (T.type === 'cat') {
      h += '<p class="dg-note" data-noi18n>' + bi('Pearson / Spearman need a numerical target: choose one (e.g. MonthlyIncome) to see them. The correlation matrix shows them for all numerical features.', 'Pearson / Spearman üçün target rəqəmsal olmalıdır: görmək üçün rəqəmsal target seçin (məs. MonthlyIncome). Correlation matrix bütün rəqəmsal dəyişənlər üçün göstərir.') + '</p>';
    }
    if (an.length) {
      h += '<h4 class="dg-h">ANOVA <small>' + bi(T.type === 'num' ? 'categorical features × ' + esc(T.name) : 'numerical features × ' + esc(T.name), T.type === 'num' ? 'kateqorik dəyişənlər × ' + esc(T.name) : 'rəqəmsal dəyişənlər × ' + esc(T.name)) + '</small></h4>';
      h += '<div class="citw"><table class="citbl dg-t"><thead><tr><th>Feature</th><th>n</th><th>Groups</th><th>F</th><th>df</th><th>p</th><th>η²</th><th>Highest mean</th><th>Result</th></tr></thead><tbody>';
      sort(an).forEach(function (r) {
        var m = r.means[0], lo = r.means[r.means.length - 1];
        h += '<tr><td>' + esc(r.name) + '</td><td>' + r.n.toLocaleString('en-US') + '</td><td>' + (r.d1 + 1) + '</td><td><b>' + f(r.F, 2) + '</b></td><td>' + r.d1 + ', ' + r.d2 + '</td><td>' + fp(r.p) + '</td><td>' + f(r.eta2, 3) + '</td>' +
          '<td class="dg-as">' + esc(r.num) + ': ' + esc(m.level) + ' ' + f(m.mean, 1) + '<small>lowest ' + esc(lo.level) + ' ' + f(lo.mean, 1) + '</small></td><td data-noi18n>' + sig(r.p) + ' · ' + bi(strength(r)[0], strength(r)[1]) + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    if (chi.length) {
      h += '<h4 class="dg-h">Chi-square <small>' + bi('categorical features × ' + esc(T.name), 'kateqorik dəyişənlər × ' + esc(T.name)) + '</small></h4>';
      h += '<div class="citw"><table class="citbl dg-t"><thead><tr><th>Feature</th><th>n</th><th>Cramér\'s V</th><th>p</th><th>Result</th></tr></thead><tbody>';
      sort(chi).forEach(function (r) {
        h += '<tr><td>' + esc(r.name) + (r.lowExp > 0.2 ? ' <small class="dg-warn" title="More than 20% of cells expect fewer than 5 cases">⚠ small cells</small>' : '') + '</td><td>' + r.n.toLocaleString('en-US') + '</td><td><b>' + f(r.V, 3) + '</b></td><td>' + fp(r.p) + '</td><td data-noi18n>' + sig(r.p) + ' · ' + bi(strength(r)[0], strength(r)[1]) + '</td></tr>';
      });
      h += '</tbody></table></div>';
    }
    h += '<p class="cifm" data-noi18n>' + bi('Decision: p &lt; 0.05 → the relationship / difference is statistically significant. Strength: |r| and η — up to 0.30 weak, 0.30–0.70 moderate, over 0.70 strong; Cramér\'s V — &gt; 0.05 weak, &gt; 0.10 moderate, &gt; 0.15 strong, &gt; 0.25 very strong.',
      'Qərar: p &lt; 0.05 → əlaqə / fərq statistik əhəmiyyətlidir. Güc: |r| və η — 0.30-a qədər zəif, 0.30–0.70 orta, 0.70-dən yuxarı güclü; Cramér\'s V — &gt; 0.05 zəif, &gt; 0.10 orta, &gt; 0.15 güclü, &gt; 0.25 çox güclü.') + '</p>';
    return h;
  }

  function heat(r) { // blue (−1) · white (0) · red (+1)
    var a = Math.min(1, Math.abs(r)), c = r < 0 ? [42, 120, 214] : [227, 73, 72], b = [242, 242, 247];
    var mix = function (i) { return Math.round(b[i] + (c[i] - b[i]) * a); };
    return 'rgb(' + mix(0) + ',' + mix(1) + ',' + mix(2) + ')';
  }
  // all features: the right measure for each pair type — r (num × num), η (num × cat), Cramér's V (cat × cat)
  function assoc(a, b) {
    if (a.type === 'num' && b.type === 'num') { var p = pairs(a, b); if (p.x.length < 4) return null; var rr = pearsonR(p.x, p.y); return { v: rr, p: corrTest(rr, p.x.length), m: 'r', name: 'Pearson r' }; }
    if (a.type === 'num' || b.type === 'num') { var t = a.type === 'num' ? testNumCat(a, b) : testNumCat(b, a); return t ? { v: t.effect, p: t.p, m: 'η', name: 'η (correlation ratio)' } : null; }
    var c = testCatCat(a, b); return c ? { v: c.V, p: c.p, m: 'V', name: "Cramér's V" } : null;
  }
  function mixed(T, names) {
    var cs = names.map(col).filter(Boolean);
    if (T && cs.indexOf(T) < 0) cs.unshift(T);
    if (cs.length < 2) return '<p class="muted">Select at least two features.</p>';
    var M = cs.map(function () { return []; });
    for (var i = 0; i < cs.length; i++) for (var j = i; j < cs.length; j++) M[i][j] = M[j][i] = i === j ? { v: 1, m: '', name: '' } : assoc(cs[i], cs[j]);
    var nn = cs.filter(function (c) { return c.type === 'num'; }).length;
    var h = '<p class="cik">ASSOCIATION MATRIX · ALL FEATURES · ' + nn + ' NUMERICAL + ' + (cs.length - nn) + ' CATEGORICAL</p>' + segs();
    h += '<p class="dg-mxk" data-noi18n><span><b>r</b> Pearson r · num × num · −1 … +1</span><span><b>η</b> correlation ratio · num × cat · 0 … 1</span><span><b>V</b> Cramér\'s V · cat × cat · 0 … 1</span></p>';
    var big = cs.length > 14;
    h += '<div class="dg-cmw"><table class="dg-cm dg-mx' + (big ? ' sm' : '') + '"><colgroup><col class="rh">' + cs.map(function () { return '<col>'; }).join('') + '</colgroup><thead><tr><th></th>' + cs.map(function (c) { return '<th title="' + esc(c.name) + ' (' + (c.type === 'num' ? 'numerical' : 'categorical') + ')">' + esc(c.name).replace(/([a-z])([A-Z])/g, '$1<wbr>$2') + '<em>' + (c.type === 'num' ? 'num' : 'cat') + '</em></th>'; }).join('') + '</tr></thead><tbody>';
    cs.forEach(function (c, i) {
      h += '<tr><th title="' + esc(c.name) + '">' + esc(c.name) + ' <em>' + (c.type === 'num' ? 'num' : 'cat') + '</em></th>' + M[i].map(function (x, j) {
        if (!x) return '<td title="not enough data">–</td>';
        var dark = Math.abs(x.v) > 0.55;
        return '<td' + (i === j ? '' : sigCls(x.p)) + ' style="background:' + heat(x.v) + ';color:' + (dark ? '#fff' : '#2E2E38') + '" title="' + esc(c.name) + ' × ' + esc(cs[j].name) + (x.name ? ' · ' + x.name : '') + ': ' + f(x.v, 3) + (i !== j && x.p != null ? ' · ' + pTxt(x.p) : '') + '">' + (i === j ? '1' : f(x.v, 2) + '<sup>' + x.m + '</sup>' + pCell(x.p)) + '</td>';
      }).join('') + '</tr>';
    });
    h += '</tbody></table></div>';
    h += '<div class="dg-leg" aria-hidden="true"><span>−1</span><i></i><span>0</span><i class="p"></i><span>+1</span></div>';
    h += '<p class="dg-note" data-noi18n>' + bi('Only r has a sign (direction). η and V go from 0 (no association) to 1 (perfect); they show strength, not direction. Use them to spot features that carry the same information.',
      'Yalnız r-in işarəsi (istiqaməti) var. η və V 0-dan (əlaqə yoxdur) 1-ə (tam əlaqə) qədərdir: istiqaməti yox, gücü göstərir. Eyni məlumatı daşıyan feature-ləri tapmaq üçün istifadə edin.') + '</p>';
    return h;
  }
  function pTxt(p) { return p < 0.001 ? 'p < 0.001' : 'p = ' + f(p, 3); }
  function pCell(p) { return showP && p != null && !isNaN(p) ? '<small class="dg-cp">' + pTxt(p).replace('<', '&lt;') + '</small>' : ''; }
  function sigCls(p) { return showP && p < 0.05 ? ' class="dg-sig"' : ''; }
  function segs() {
    return '<div class="dg-seg" role="group" aria-label="Method">' + [['pearson', 'Pearson'], ['spearman', 'Spearman'], ['mixed', "All features · r / η / Cramér's V"]].map(function (m) {
      return '<button type="button" data-cm="' + m[0] + '" aria-pressed="' + (cmMethod === m[0]) + '" class="' + (cmMethod === m[0] ? 'on' : '') + '">' + m[1] + '</button>'; }).join('') + '</div>' +
      '<button type="button" class="dg-ptg' + (showP ? ' on' : '') + '" data-cmp="1" aria-pressed="' + showP + '">' + (showP ? '✓ ' : '') + 'Show p-values</button>' +
      (showP ? '<span class="dg-pk" data-noi18n><i></i>' + bi('gold frame = p &lt; 0.05 (significant)', 'qızılı çərçivə = p &lt; 0.05 (əhəmiyyətli)') + '</span>' : '');
  }
  function matrix(T, names) {
    if (cmMethod === 'mixed') return mixed(T, names);
    var cs = names.map(col).filter(function (c) { return c && c.type === 'num'; });
    if (T && T.type === 'num' && cs.indexOf(T) < 0) cs.unshift(T);
    if (cs.length < 2) return segs() + '<p class="muted">' + 'The correlation matrix needs at least two numerical features.' + '</p>';
    var M = cs.map(function () { return []; });
    for (var i = 0; i < cs.length; i++) for (var j = i; j < cs.length; j++) {
      var r = 1, pv = null; if (i !== j) { var p = pairs(cs[i], cs[j]); r = cmMethod === 'pearson' ? pearsonR(p.x, p.y) : pearsonR(ranks(p.x), ranks(p.y)); pv = corrTest(r, p.x.length); }
      M[i][j] = M[j][i] = { r: r, p: pv };
    }
    var h = '<p class="cik">CORRELATION MATRIX · ' + (cmMethod === 'pearson' ? 'PEARSON' : 'SPEARMAN') + ' · ' + cs.length + ' NUMERICAL FEATURES</p>';
    h += segs();
    var big = cs.length > 14;
    h += '<div class="dg-cmw"><table class="dg-cm' + (big ? ' sm' : '') + '"><colgroup><col class="rh">' + cs.map(function () { return '<col>'; }).join('') + '</colgroup><thead><tr><th></th>' + cs.map(function (c) { return '<th title="' + esc(c.name) + '">' + esc(c.name).replace(/([a-z])([A-Z])/g, '$1<wbr>$2') + '</th>'; }).join('') + '</tr></thead><tbody>';
    cs.forEach(function (c, i) {
      h += '<tr><th title="' + esc(c.name) + '">' + esc(c.name) + '</th>' + M[i].map(function (x, j) {
        var r = x.r, dark = Math.abs(r) > 0.55;
        return '<td' + (i === j ? '' : sigCls(x.p)) + ' style="background:' + heat(r) + ';color:' + (dark ? '#fff' : '#2E2E38') + '" title="' + esc(c.name) + ' × ' + esc(cs[j].name) + ': ' + f(r, 3) + (x.p != null ? ' · ' + pTxt(x.p) : '') + '">' + (i === j ? '1' : f(r, 2) + pCell(x.p)) + '</td>';
      }).join('') + '</tr>';
    });
    h += '</tbody></table></div>';
    h += '<div class="dg-leg" aria-hidden="true"><span>−1</span><i></i><span>0</span><i class="p"></i><span>+1</span></div>';
    return h;
  }

  function mount() {
    if (!$('dgbtn')) return;
    var wait = setInterval(function () { if (site() && site().allCols) { clearInterval(wait); site().onData(setName); setName(); } }, 100);
    $('dgbtn').addEventListener('click', function () {
      var p = $('dgpanel'), open = p.hidden; p.hidden = !open; this.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { if (!COLS.length) readCols(); build(); setTimeout(function () { p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 30); }
    });
    $('dgtarget').addEventListener('change', function () { feats(); $('dgout').hidden = true; });
    $('dgall').addEventListener('click', function () { $('dglist').querySelectorAll('label:not([hidden]) input').forEach(function (c) { c.checked = true; }); count(); });
    $('dgnone').addEventListener('click', function () { $('dglist').querySelectorAll('input').forEach(function (c) { c.checked = false; }); count(); });
    $('dglist').addEventListener('change', count);
    $('dgsearch').addEventListener('input', function () { var q = this.value.toLowerCase(); $('dglist').querySelectorAll('label').forEach(function (l) { l.hidden = !!q && l.textContent.toLowerCase().indexOf(q) < 0; }); });
    ['report', 'matrix'].forEach(function (k) { $('dg-' + k).addEventListener('click', function () { run(k); }); });
    $('dgout').addEventListener('click', function (e) { var b = e.target.closest('[data-cm]'); if (b) { cmMethod = b.getAttribute('data-cm'); run('matrix'); return; } if (e.target.closest('[data-cmp]')) { showP = !showP; run('matrix'); } });
  }
  window.HRDiag = { test: function (a, b) { readCols(); return test(col(a), col(b)); }, pChi: pChi, pF: pF, pT: pT };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
