/* Session 2 · Confidence interval for the population mean, on the data loaded in the site (same data as Session 1).
   Student t: x̄ ± t(α/2, n−1) · s / √n. Data comes from HRSite (hero.js); the upload here hands the file to the
   Session 1 upload so both sessions always work on one dataset. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---------- Student t quantile (regularized incomplete beta + bisection) ----------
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
  function tcdf(t, df) { var p = 0.5 * ibeta(df / (df + t * t), df / 2, 0.5); return t > 0 ? 1 - p : p; }
  function tinv(p, df) { // p in (0.5, 1)
    var lo = 0, hi = 1; while (tcdf(hi, df) < p && hi < 1e6) hi *= 2;
    for (var i = 0; i < 200; i++) { var mid = (lo + hi) / 2; if (tcdf(mid, df) < p) lo = mid; else hi = mid; }
    return (lo + hi) / 2;
  }
  window.HRCI = { tinv: tinv, tcdf: tcdf };

  // ---------- formatting ----------
  function dec(x) { var a = Math.abs(x); return a >= 1000 ? 0 : a >= 100 ? 1 : a >= 1 ? 2 : 4; }
  function f(x, d) { return Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }

  function site() { return window.HRSite; }
  var level = 95;

  function setName() {
    var s = site(); if (!s) return;
    $('s2dsname').textContent = s.dsName() + (s.sample() ? ' (sample)' : '');
    if (!$('cipanel').hidden) buildList();
    $('ciout').hidden = true; $('ciout').textContent = '';
  }

  function buildList() {
    var s = site(), cols = s.numCols(), box = $('cilist'), keep = {};
    box.querySelectorAll('input:checked').forEach(function (c) { keep[c.value] = 1; });
    var had = Object.keys(keep).length; box.textContent = '';
    var pref = ['MonthlyIncome', 'Age', 'TotalWorkingYears'];
    var hasPref = cols.some(function (c) { return pref.indexOf(c.name) >= 0; });
    if (!cols.length) { box.innerHTML = '<p class="muted">No numerical columns were found in this data.</p>'; return; }
    cols.forEach(function (c, i) {
      var lab = document.createElement('label'); lab.className = 'chk';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = c.name;
      cb.checked = had ? !!keep[c.name] : (hasPref ? pref.indexOf(c.name) >= 0 : i < 3);
      var sp = document.createElement('span'); sp.textContent = c.name;
      lab.appendChild(cb); lab.appendChild(sp); box.appendChild(lab);
    });
    $('cisearch').value = ''; count();
  }
  function chosen() { return [].map.call($('cilist').querySelectorAll('input:checked'), function (c) { return c.value; }); }
  function count() { var n = chosen().length; $('cicount').textContent = n + (n === 1 ? ' feature selected' : ' features selected'); }

  function calc() {
    var msg = $('cimsg'); msg.textContent = '';
    var names = chosen();
    var lv = parseFloat(String($('cilevel').value).replace(',', '.'));
    if (!names.length) { msg.textContent = 'Select at least one feature.'; return; }
    if (!(lv > 0 && lv < 100)) { msg.textContent = 'Enter a confidence level between 1 and 99.9 (%).'; $('cilevel').focus(); return; }
    level = lv;
    var byName = {}; site().numCols().forEach(function (c) { byName[c.name] = c; });
    var alpha = 1 - lv / 100, rows = [];
    names.forEach(function (nm) {
      var c = byName[nm]; if (!c) return;
      var xs = c.nums.filter(function (v) { return typeof v === 'number' && isFinite(v); }), n = xs.length;
      if (n < 2) { rows.push({ name: nm, bad: true, n: n }); return; }
      var m = 0; xs.forEach(function (v) { m += v; }); m /= n;
      var ss = 0; xs.forEach(function (v) { ss += (v - m) * (v - m); }); var sd = Math.sqrt(ss / (n - 1));
      var se = sd / Math.sqrt(n), t = tinv(1 - alpha / 2, n - 1), me = t * se;
      rows.push({ name: nm, n: n, mean: m, sd: sd, se: se, t: t, me: me, lo: m - me, hi: m + me });
    });
    render(rows, lv);
  }

  function bar(r) {
    var pad = r.me * 0.6 || 1, a = r.lo - pad, b = r.hi + pad, w = 560, h = 64;
    var x = function (v) { return 20 + (v - a) / (b - a) * (w - 40); };
    return '<svg class="cibar" viewBox="0 0 ' + w + ' ' + h + '" role="img" aria-label="' + esc(r.name) + ': ' + f(r.lo, dec(r.mean)) + ' to ' + f(r.hi, dec(r.mean)) + '">' +
      '<line x1="20" y1="30" x2="' + (w - 20) + '" y2="30" stroke="#E0E0E8" stroke-width="2"/>' +
      '<line x1="' + x(r.lo) + '" y1="30" x2="' + x(r.hi) + '" y2="30" stroke="#2E2E38" stroke-width="8" stroke-linecap="round"/>' +
      '<line x1="' + x(r.lo) + '" y1="18" x2="' + x(r.lo) + '" y2="42" stroke="#2E2E38" stroke-width="3"/>' +
      '<line x1="' + x(r.hi) + '" y1="18" x2="' + x(r.hi) + '" y2="42" stroke="#2E2E38" stroke-width="3"/>' +
      '<circle cx="' + x(r.mean) + '" cy="30" r="10" fill="#FFE600" stroke="#2E2E38" stroke-width="3"/>' +
      '<text x="' + x(r.lo) + '" y="60" text-anchor="middle" font-size="13" fill="#747480">' + f(r.lo, dec(r.mean)) + '</text>' +
      '<text x="' + x(r.mean) + '" y="12" text-anchor="middle" font-size="13" font-weight="700" fill="#2E2E38">x̄ ' + f(r.mean, dec(r.mean)) + '</text>' +
      '<text x="' + x(r.hi) + '" y="60" text-anchor="middle" font-size="13" fill="#747480">' + f(r.hi, dec(r.mean)) + '</text></svg>';
  }

  function render(rows, lv) {
    var out = $('ciout'), L = f(lv, lv % 1 ? 1 : 0) + '%';
    var h = '<p class="cik">' + L + ' CONFIDENCE INTERVAL FOR THE POPULATION MEAN · ' + esc(site().dsName()) + '</p>';
    h += '<div class="cicards">';
    rows.forEach(function (r) {
      if (r.bad) { h += '<div class="cicard"><p class="cin">' + esc(r.name) + '</p><p class="muted">Not enough values (n = ' + r.n + ').</p></div>'; return; }
      var d = dec(r.mean);
      h += '<div class="cicard"><div class="cih"><p class="cin">' + esc(r.name) + '</p><p class="civ">' + f(r.lo, d) + ' – ' + f(r.hi, d) + '</p></div>' + bar(r) +
        '<p class="cis" data-noi18n><span class="ci-en">We are <b>' + L + '</b> confident that the population mean of <b>' + esc(r.name) + '</b> is between <b>' + f(r.lo, d) + '</b> and <b>' + f(r.hi, d) + '</b>.</span>' +
        '<span class="ci-az"><b>' + L + '</b> əminliklə deyə bilərik ki, populyasiyada <b>' + esc(r.name) + '</b> dəyişəninin ortası <b>' + f(r.lo, d) + '</b> ilə <b>' + f(r.hi, d) + '</b> arasındadır.</span></p></div>';
    });
    h += '</div><div class="citw"><table class="citbl"><thead><tr><th>Feature</th><th>n</th><th>Mean x̄</th><th>Std s</th><th>Std error s/√n</th><th>t (α/2, n−1)</th><th>Margin of error</th><th>Lower</th><th>Upper</th></tr></thead><tbody>';
    rows.forEach(function (r) {
      if (r.bad) return; var d = dec(r.mean);
      h += '<tr><td>' + esc(r.name) + '</td><td>' + r.n.toLocaleString('en-US') + '</td><td>' + f(r.mean, d) + '</td><td>' + f(r.sd, d) + '</td><td>' + f(r.se, Math.max(d, 2)) + '</td><td>' + f(r.t, 3) + '</td><td>' + f(r.me, Math.max(d, 2)) + '</td><td><b>' + f(r.lo, d) + '</b></td><td><b>' + f(r.hi, d) + '</b></td></tr>';
    });
    h += '</tbody></table></div><p class="cifm">Formula: x̄ ± t<sub>α/2, n−1</sub> · s / √n · α = ' + f(1 - lv / 100, 3).replace(/0+$/, '').replace(/\.$/, '') + '. With large n the t value is close to z (95% → 1.96).</p>';
    out.innerHTML = h; out.hidden = false;
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function handOver(file) {
    if (!file) return;
    var inp = $('upfile');
    try { var dt = new DataTransfer(); dt.items.add(file); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); }
    catch (e) { $('s2msg').textContent = 'Could not read this file here. Upload it in Session 1 › Data.'; }
  }

  function mount() {
    if (!$('sess2') || !$('cibtn')) return;
    var wait = setInterval(function () { if (site() && site().numCols) { clearInterval(wait); site().onData(setName); setName(); } }, 100);
    $('s2file').addEventListener('change', function () { handOver(this.files && this.files[0]); this.value = ''; });
    var drop = $('s2drop');
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('drag'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('drag'); }); });
    drop.addEventListener('drop', function (e) { handOver(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });
    $('s2sample').addEventListener('click', function () { $('b-sample').click(); $('s2msg').textContent = 'Using the HR sample data.'; });
    $('cibtn').addEventListener('click', function () {
      var p = $('cipanel'), open = p.hidden; p.hidden = !open; this.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { buildList(); setTimeout(function () { p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 30); }
    });
    $('ciall').addEventListener('click', function () { $('cilist').querySelectorAll('label:not([hidden]) input').forEach(function (c) { c.checked = true; }); count(); });
    $('cinone').addEventListener('click', function () { $('cilist').querySelectorAll('input').forEach(function (c) { c.checked = false; }); count(); });
    $('cilist').addEventListener('change', count);
    $('cisearch').addEventListener('input', function () { var q = this.value.toLowerCase(); $('cilist').querySelectorAll('label').forEach(function (l) { l.hidden = !!q && l.textContent.toLowerCase().indexOf(q) < 0; }); });
    $('cilevel').addEventListener('keydown', function (e) { if (e.key === 'Enter') calc(); });
    $('cigo').addEventListener('click', calc);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
