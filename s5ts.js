/* Session 5 · Time series analysis in the Statistics Lab.
   Pick the date and value columns (and one group, e.g. a country, for panel data). Four views:
   Explore (line, moving average, summary), Decompose (classical: trend + seasonal + residual, additive or multiplicative,
   trend and seasonal strength), Autocorrelation (ACF with 95% bands, differencing, Augmented Dickey-Fuller test) and
   Forecast (naive, seasonal naive, moving average, simple exponential smoothing, Holt, Holt-Winters, linear trend +
   season, ARIMA(p,d,0)): every model learns on the Training periods and is checked on the last h periods it never saw
   (MAE, RMSE, MAPE); the chosen model is refitted on all data and forecasts h periods ahead with a 95% interval. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function site() { return window.HRSite; }
  function later(f) { setTimeout(f, 30); }
  function miss(v) { return v == null || String(v).trim() === '' || /^(nan|null|na|n\/a)$/i.test(String(v).trim()); }
  function num(v) { if (miss(v)) return NaN; var n = Number(String(v).trim().replace(/,/g, '')); return isFinite(n) ? n : NaN; }
  function f2(x, d) { if (x == null || isNaN(x)) return '–'; d = d == null ? 2 : d; return Math.abs(x) >= 10000 ? Math.round(x).toLocaleString('en-US') : (+x).toFixed(d); }
  if (!$('x5tsbtn')) return;
  var DG = '#86BC25', DGD = '#26890D', RED = '#C0283E', INK = '#1A1A24';

  // ---------- dates ----------
  var MON = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
  function pdate(v) {
    if (miss(v)) return NaN; var s = String(v).trim(), m;
    if (/^\d{4}$/.test(s)) return Date.UTC(+s, 0, 1);
    if ((m = /^(\d{4})[-/.](\d{1,2})$/.exec(s))) return Date.UTC(+m[1], +m[2] - 1, 1);
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s))) return Date.UTC(+m[1], +m[2] - 1, +m[3]);
    if ((m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s))) return Date.UTC(+m[3], +m[2] - 1, +m[1]);
    if ((m = /^(\d{4})\s*[-]?\s*Q([1-4])$/i.exec(s))) return Date.UTC(+m[1], (+m[2] - 1) * 3, 1);
    if ((m = /^([A-Za-z]{3})[a-z]*[-\s](\d{2,4})$/.exec(s)) && MON[m[1].toLowerCase()] != null) return Date.UTC(m[2].length === 2 ? 2000 + +m[2] : +m[2], MON[m[1].toLowerCase()], 1);
    var t = Date.parse(s); return isNaN(t) ? NaN : t;
  }
  var FREQ = { D: ['daily', 7, 'days'], W: ['weekly', 52, 'weeks'], M: ['monthly', 12, 'months'], Q: ['quarterly', 4, 'quarters'], Y: ['annual', 1, 'years'] };
  function freqOf(ts) {
    if (ts.length < 3) return 'Y';
    var g = []; for (var i = 1; i < ts.length; i++) g.push((ts[i] - ts[i - 1]) / 864e5); g.sort(function (a, b) { return a - b; });
    var d = g[Math.floor(g.length / 2)];
    return d < 2 ? 'D' : d < 10 ? 'W' : d < 45 ? 'M' : d < 120 ? 'Q' : 'Y';
  }
  function lab(t, fq) { var d = new Date(t), y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1; return fq === 'Y' ? String(y) : fq === 'Q' ? y + '-Q' + (Math.floor((mo - 1) / 3) + 1) : fq === 'M' ? y + '-' + (mo < 10 ? '0' : '') + mo : d.toISOString().slice(0, 10); }
  function step(t, fq, k) { var d = new Date(t); if (fq === 'Y') d.setUTCFullYear(d.getUTCFullYear() + k); else if (fq === 'Q') d.setUTCMonth(d.getUTCMonth() + 3 * k); else if (fq === 'M') d.setUTCMonth(d.getUTCMonth() + k); else d.setUTCDate(d.getUTCDate() + (fq === 'W' ? 7 : 1) * k); return d.getTime(); }
  function bucket(t, to) { var d = new Date(t); return to === 'Y' ? Date.UTC(d.getUTCFullYear(), 0, 1) : to === 'Q' ? Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1) : Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); }

  // ---------- state ----------
  var T = { view: 'explore', date: null, val: null, grp: '', gval: '', agg: 'mean', res: 'none', m: 0, h: 12, ma: 12, mode: 'add', p: 2, d: 1, dd: 0, metric: 'RMSE', show: null, opt: false, models: { naive: 1, snaive: 1, ma: 1, ses: 1, holt: 1, hw: 1, lin: 1, ar: 1, prophet: 1, nprophet: 1, orbit: 1 }, key: '', last: null };
  var MODELS = [
    ['naive', 'Naive', 'next = last value'], ['snaive', 'Seasonal naive', 'next = same month last year'], ['ma', 'Moving average', 'mean of the last k'],
    ['ses', 'Simple exponential smoothing', 'level · α'], ['holt', 'Holt', 'level + trend · α, β'], ['hw', 'Holt-Winters', 'level + trend + season · α, β, γ'],
    ['lin', 'Linear trend + season', 'regression on time and month'], ['ar', 'ARIMA(p,d,0)', 'autoregression on the differenced series'],
    ['prophet', 'Prophet-style', 'changepoint trend + Fourier season (Meta)'], ['nprophet', 'NeuralProphet-style', 'Prophet + AR-Net lags'], ['orbit', 'Orbit DLT-style', 'global + damped local trend + season (Uber)']
  ];
  function cols() { return site().allCols(); }
  function guess() {
    var cs = cols(), key = site().table().name + '|' + cs.map(function (c) { return c.name; }).join('|');
    if (key === T.key) return; T.key = key; T.last = null; T.grp = ''; T.gval = '';
    var dc = cs.filter(function (c) { return /^(date|month|year|time|period|day|week|quarter|dt)$/i.test(c.name) || /date|month|period/i.test(c.name); })[0];
    if (!dc) dc = cs.filter(function (c) { var raw = c.raw || [], ok = 0; for (var i = 0; i < Math.min(30, raw.length); i++) if (!isNaN(pdate(raw[i])) && isNaN(num(raw[i]))) ok++; return ok >= 20; })[0];
    T.date = dc ? dc.name : null;
    var nums = cs.filter(function (c) { return c.numeric && c.name !== T.date && !/^year$/i.test(c.name); });
    T.val = nums.length ? nums[0].name : null;
    var g = cs.filter(function (c) { return !c.numeric && c.name !== T.date; }), T2 = site().table();
    if (g.length && T.date) { var j = T2.head.indexOf(T.date), seen = {}, dup = false; for (var i = 0; i < T2.rows.length && !dup; i++) { var k = T2.rows[i][j]; if (seen[k]) dup = true; seen[k] = 1; } if (dup) { T.grp = g[0].name; var gv = levels(T.grp); T.gval = gv.indexOf('Azerbaijan') >= 0 ? 'Azerbaijan' : gv[0] || ''; } }
  }
  function levels(name) { var T2 = site().table(), j = T2.head.indexOf(name), o = {}; T2.rows.forEach(function (r) { if (!miss(r[j])) o[String(r[j]).trim()] = 1; }); return Object.keys(o).sort(); }
  // the series: sorted, one value per period (duplicates averaged or summed), optional resampling
  function series() {
    var T2 = site().table(), jd = T2.head.indexOf(T.date), jv = T2.head.indexOf(T.val), jg = T.grp ? T2.head.indexOf(T.grp) : -1;
    if (jd < 0 || jv < 0) throw new Error('Choose a date column and a numerical value column.');
    var M = {}, bad = 0;
    T2.rows.forEach(function (r) {
      if (jg >= 0 && String(r[jg]).trim() !== T.gval) return;
      var t = pdate(r[jd]), y = num(r[jv]); if (isNaN(t)) { bad++; return; } if (isNaN(y)) return;
      if (T.res !== 'none') t = bucket(t, T.res);
      (M[t] = M[t] || []).push(y);
    });
    var ts = Object.keys(M).map(Number).sort(function (a, b) { return a - b; });
    if (ts.length < 8) throw new Error('Only ' + ts.length + ' periods with a date and a value' + (T.grp ? ' for ' + T.gval : '') + '. A time series needs at least 8.');
    var ys = ts.map(function (t) { var a = M[t]; var s = a.reduce(function (p, q) { return p + q; }, 0); return T.agg === 'sum' ? s : s / a.length; });
    var fq = freqOf(ts), m = T.m || FREQ[fq][1];
    if (m >= ts.length / 2) m = 1;
    // gaps: missing periods are filled by linear interpolation (counted and shown)
    var full = [ts[0]]; while (full.length < 5000 && full[full.length - 1] < ts[ts.length - 1]) full.push(step(full[full.length - 1], fq, 1));
    var gaps = 0;
    if (fq !== 'D' && fq !== 'W' && full.length > ts.length && full.length < ts.length * 1.5) {
      var mp = {}; ts.forEach(function (t, i) { mp[lab(t, fq)] = ys[i]; });
      var ny = full.map(function (t) { var v = mp[lab(t, fq)]; return v == null ? NaN : v; });
      for (var i = 0; i < ny.length; i++) if (isNaN(ny[i])) { gaps++; var a = i - 1, b = i + 1; while (b < ny.length && isNaN(ny[b])) b++; ny[i] = a >= 0 && b < ny.length ? ny[a] + (ny[b] - ny[a]) / (b - a) : (a >= 0 ? ny[a] : ny[b]); }
      ts = full; ys = ny;
    }
    return { ts: ts, ys: ys, fq: fq, m: m, bad: bad, gaps: gaps, name: T.val + (T.grp ? ' · ' + T.gval : '') };
  }

  // ---------- statistics ----------
  function mean(a) { var s = 0, n = 0; a.forEach(function (v) { if (!isNaN(v)) { s += v; n++; } }); return n ? s / n : NaN; }
  function sd(a) { var m = mean(a), s = 0, n = 0; a.forEach(function (v) { if (!isNaN(v)) { s += (v - m) * (v - m); n++; } }); return n > 1 ? Math.sqrt(s / (n - 1)) : NaN; }
  function vr(a) { var x = sd(a); return x * x; }
  function movAvg(y, k, centered) { var o = y.map(function () { return NaN; }); for (var i = 0; i < y.length; i++) { var a = centered ? i - Math.floor(k / 2) : i - k + 1, b = a + k - 1; if (a < 0 || b >= y.length) continue; var s = 0; for (var q = a; q <= b; q++) s += y[q]; o[i] = s / k; } return o; }
  function decompose(y, m, mult) {
    var n = y.length, tr;
    if (m % 2 === 0) { var a = movAvg(y, m, false); tr = y.map(function (v, i) { var j1 = i + m / 2, j0 = j1 - 1; return j1 < n && j0 >= 0 && !isNaN(a[j1]) && !isNaN(a[j0]) ? (a[j0] + a[j1]) / 2 : NaN; }); }
    else tr = movAvg(y, m, true);
    var det = y.map(function (v, i) { return isNaN(tr[i]) ? NaN : mult ? v / tr[i] : v - tr[i]; });
    var idx = []; for (var k = 0; k < m; k++) { var s = []; for (var i = k; i < n; i += m) if (!isNaN(det[i])) s.push(det[i]); idx.push(mean(s)); }
    var c = mean(idx); idx = idx.map(function (v) { return mult ? v / c : v - c; });
    var se = y.map(function (v, i) { return idx[i % m]; }), re = y.map(function (v, i) { return isNaN(tr[i]) ? NaN : mult ? v / (tr[i] * se[i]) : v - tr[i] - se[i]; });
    var trR = tr.map(function (v, i) { return mult ? v * re[i] : v + re[i]; }), seR = se.map(function (v, i) { return mult ? v * re[i] : v + re[i]; });
    var Ft = Math.max(0, 1 - vr(re) / vr(trR)), Fs = Math.max(0, 1 - vr(re) / vr(seR));
    return { trend: tr, seas: se, resid: re, idx: idx, Ft: Ft, Fs: Fs };
  }
  function acf(y, K) { var m = mean(y), n = y.length, d = 0, o = []; y.forEach(function (v) { d += (v - m) * (v - m); }); for (var k = 1; k <= K; k++) { var s = 0; for (var t = k; t < n; t++) s += (y[t] - m) * (y[t - k] - m); o.push(s / d); } return o; }
  function diff(y, lag) { var o = []; for (var i = lag; i < y.length; i++) o.push(y[i] - y[i - lag]); return o; }
  // least squares: X rows, y → coefficients (normal equations, Gauss-Jordan)
  function ols(X, y) {
    var p = X[0].length, A = [], i, j, k;
    for (i = 0; i < p; i++) { A.push([]); for (j = 0; j <= p; j++) A[i].push(0); }
    X.forEach(function (r, t) { for (i = 0; i < p; i++) { for (j = 0; j < p; j++) A[i][j] += r[i] * r[j]; A[i][p] += r[i] * y[t]; } });
    for (i = 0; i < p; i++) A[i][i] += 1e-9;
    for (i = 0; i < p; i++) { var mx = i; for (k = i + 1; k < p; k++) if (Math.abs(A[k][i]) > Math.abs(A[mx][i])) mx = k; var tmp = A[i]; A[i] = A[mx]; A[mx] = tmp; var pv = A[i][i] || 1e-12; for (j = i; j <= p; j++) A[i][j] /= pv; for (k = 0; k < p; k++) if (k !== i) { var f = A[k][i]; for (j = i; j <= p; j++) A[k][j] -= f * A[i][j]; } }
    var b = A.map(function (r) { return r[p]; });
    var res = X.map(function (r, t) { var s = 0; for (var q = 0; q < p; q++) s += r[q] * b[q]; return y[t] - s; });
    return { b: b, res: res, A: A };
  }
  // Augmented Dickey-Fuller (constant): Δy_t = a + γ y_{t-1} + Σ c_i Δy_{t-i}; H0 unit root (not stationary)
  function adf(y) {
    var n = y.length, L = Math.max(0, Math.min(Math.floor(12 * Math.pow(n / 100, 0.25)), Math.floor(n / 4) - 2)), dy = diff(y, 1), X = [], Y = [];
    for (var t = L; t < dy.length; t++) { var r = [1, y[t]]; for (var i = 1; i <= L; i++) r.push(dy[t - i]); X.push(r); Y.push(dy[t]); }
    if (X.length < 10) return null;
    var o = ols(X, Y), p = X[0].length, s2 = o.res.reduce(function (a, e) { return a + e * e; }, 0) / (X.length - p);
    // var(γ): invert X'X column 1 by solving (X'X) v = e1
    var XtX = []; for (var i2 = 0; i2 < p; i2++) { XtX.push([]); for (var j2 = 0; j2 < p; j2++) XtX[i2].push(0); }
    X.forEach(function (r) { for (var a = 0; a < p; a++) for (var b = 0; b < p; b++) XtX[a][b] += r[a] * r[b]; });
    var e1 = XtX.map(function (r, i) { return i === 1 ? 1 : 0; }), v = ols(XtX.map(function (r) { return r; }), e1);
    var se = Math.sqrt(Math.max(1e-18, s2 * v.b[1]));
    var tstat = o.b[1] / se;
    return { t: tstat, lags: L, crit: { '1%': -3.43, '5%': -2.86, '10%': -2.57 }, stationary: tstat < -2.86 };
  }

  // ---------- forecasting models: fit(train) → { fitted (one step ahead), fc(h) } ----------
  function fNaive(y) { return { fitted: [NaN].concat(y.slice(0, -1)), fc: function (h) { var o = []; for (var i = 0; i < h; i++) o.push(y[y.length - 1]); return o; } }; }
  function fSnaive(y, m) { return { fitted: y.map(function (v, i) { return i >= m ? y[i - m] : NaN; }), fc: function (h) { var o = []; for (var i = 0; i < h; i++) o.push(y[y.length - m + (i % m)]); return o; } }; }
  function fMA(y, k) { var f = y.map(function (v, i) { if (i < k) return NaN; var s = 0; for (var q = i - k; q < i; q++) s += y[q]; return s / k; }), last = mean(y.slice(-k)); return { fitted: f, fc: function (h) { var o = []; for (var i = 0; i < h; i++) o.push(last); return o; } }; }
  function sse(y, f) { var s = 0; for (var i = 0; i < y.length; i++) if (!isNaN(f[i])) s += (y[i] - f[i]) * (y[i] - f[i]); return s; }
  function ses(y, a) { var l = y[0], f = [NaN]; for (var i = 1; i < y.length; i++) { f.push(l); l = a * y[i] + (1 - a) * l; } return { fitted: f, l: l }; }
  function fSES(y) { var best = null; for (var a = 0.05; a < 0.999; a += 0.05) { var r = ses(y, a), s = sse(y, r.fitted); if (!best || s < best.s) best = { s: s, a: a, r: r }; } return { fitted: best.r.fitted, prm: 'α = ' + best.a.toFixed(2), fc: function (h) { var o = []; for (var i = 0; i < h; i++) o.push(best.r.l); return o; } }; }
  function holt(y, a, b) { var l = y[0], t = y[1] - y[0], f = [NaN]; for (var i = 1; i < y.length; i++) { f.push(l + t); var l0 = l; l = a * y[i] + (1 - a) * (l + t); t = b * (l - l0) + (1 - b) * t; } return { fitted: f, l: l, t: t }; }
  function fHolt(y) { var best = null; for (var a = 0.1; a < 0.95; a += 0.1) for (var b = 0.05; b < 0.6; b += 0.05) { var r = holt(y, a, b), s = sse(y, r.fitted); if (!best || s < best.s) best = { s: s, a: a, b: b, r: r }; } return { fitted: best.r.fitted, prm: 'α = ' + best.a.toFixed(2) + ', β = ' + best.b.toFixed(2), fc: function (h) { var o = []; for (var i = 1; i <= h; i++) o.push(best.r.l + i * best.r.t); return o; } }; }
  function hw(y, m, a, b, g, mult) {
    var s1 = mean(y.slice(0, m)), s2 = mean(y.slice(m, 2 * m)), l = s1, t = (s2 - s1) / m, S = [];
    for (var k = 0; k < m; k++) S.push(mult ? y[k] / s1 : y[k] - s1);
    var f = []; for (var i = 0; i < y.length; i++) {
      var si = S[i % m];
      if (i < m) { f.push(NaN); continue; }
      f.push(mult ? (l + t) * si : l + t + si);
      var l0 = l; l = mult ? a * (y[i] / si) + (1 - a) * (l + t) : a * (y[i] - si) + (1 - a) * (l + t);
      t = b * (l - l0) + (1 - b) * t; S[i % m] = mult ? g * (y[i] / l) + (1 - g) * si : g * (y[i] - l) + (1 - g) * si;
    }
    return { fitted: f, l: l, t: t, S: S, n: y.length };
  }
  function fHW(y, m, mult) {
    if (m < 2 || y.length < 2 * m + 2) return null;
    if (mult && y.some(function (v) { return v <= 0; })) mult = false;
    var best = null, G = [0.1, 0.3, 0.5, 0.7, 0.9], Bs = [0.01, 0.05, 0.1, 0.2, 0.4];
    G.forEach(function (a) { Bs.forEach(function (b) { [0.05, 0.2, 0.4, 0.6].forEach(function (g) { var r = hw(y, m, a, b, g, mult), s = sse(y, r.fitted); if (isFinite(s) && (!best || s < best.s)) best = { s: s, a: a, b: b, g: g, r: r }; }); }); });
    var R = best.r;
    return { fitted: R.fitted, prm: (mult ? 'multiplicative' : 'additive') + ' · α = ' + best.a + ', β = ' + best.b + ', γ = ' + best.g, fc: function (h) { var o = []; for (var i = 1; i <= h; i++) { var si = R.S[(R.n + i - 1) % m]; o.push(mult ? (R.l + i * R.t) * si : R.l + i * R.t + si); } return o; } };
  }
  function fLin(y, m, t0) {
    var X = y.map(function (v, i) { var r = [1, i]; for (var k = 1; k < m; k++) r.push((t0 + i) % m === k ? 1 : 0); return r; }), o = ols(X, y);
    var fit = X.map(function (r) { return r.reduce(function (s, v, q) { return s + v * o.b[q]; }, 0); });
    return { fitted: fit, prm: 'trend ' + f2(o.b[1], 3) + ' per period' + (m > 1 ? ' + ' + (m - 1) + ' season dummies' : ''), fc: function (h) { var out = []; for (var i = 0; i < h; i++) { var j = y.length + i, r = [1, j]; for (var k = 1; k < m; k++) r.push((t0 + j) % m === k ? 1 : 0); out.push(r.reduce(function (s, v, q) { return s + v * o.b[q]; }, 0)); } return out; } };
  }
  function fAR(y, p, d) {
    var z = y.slice(); for (var q = 0; q < d; q++) z = diff(z, 1);
    if (z.length < p + 8) return null;
    var X = [], Y = []; for (var t = p; t < z.length; t++) { var r = [1]; for (var i = 1; i <= p; i++) r.push(z[t - i]); X.push(r); Y.push(z[t]); }
    var o = ols(X, Y), b = o.b;
    var zf = z.map(function (v, t) { if (t < p) return NaN; var s = b[0]; for (var i = 1; i <= p; i++) s += b[i] * z[t - i]; return s; });
    // fitted on the original scale (one step ahead)
    var fit = y.map(function () { return NaN; });
    if (d === 0) fit = zf; else if (d === 1) for (var t2 = 1; t2 < y.length; t2++) fit[t2] = isNaN(zf[t2 - 1]) ? NaN : y[t2 - 1] + zf[t2 - 1];
    else for (var t3 = 2; t3 < y.length; t3++) fit[t3] = isNaN(zf[t3 - 2]) ? NaN : 2 * y[t3 - 1] - y[t3 - 2] + zf[t3 - 2];
    return { fitted: fit, prm: 'p = ' + p + ', d = ' + d + ' · φ = ' + b.slice(1).map(function (v) { return v.toFixed(2); }).join(', '), fc: function (h) {
      var zz = z.slice(), out = [];
      for (var k = 0; k < h; k++) { var s = b[0]; for (var i = 1; i <= p; i++) s += b[i] * zz[zz.length - i]; zz.push(s); }
      var fz = zz.slice(z.length);
      if (d === 0) return fz;
      var lv = y.slice(); fz.forEach(function (v) { if (d === 1) lv.push(lv[lv.length - 1] + v); else lv.push(2 * lv[lv.length - 1] - lv[lv.length - 2] + v); });
      return lv.slice(y.length);
    } };
  }

  // ---------- Prophet, NeuralProphet and Orbit, rebuilt in JavaScript (the Python libraries cannot run in a browser) ----------
  // ridge least squares: pen[i] is added to the diagonal for coefficient i
  function ridge(X, y, pen) {
    var p = X[0].length, A = [], i, j, k;
    for (i = 0; i < p; i++) { A.push([]); for (j = 0; j <= p; j++) A[i].push(0); }
    X.forEach(function (r, t) { for (i = 0; i < p; i++) { if (!r[i]) continue; for (j = 0; j < p; j++) A[i][j] += r[i] * r[j]; A[i][p] += r[i] * y[t]; } });
    for (i = 0; i < p; i++) A[i][i] += (pen[i] || 0) + 1e-9;
    for (i = 0; i < p; i++) { var mx = i; for (k = i + 1; k < p; k++) if (Math.abs(A[k][i]) > Math.abs(A[mx][i])) mx = k; var tmp = A[i]; A[i] = A[mx]; A[mx] = tmp; var pv = A[i][i] || 1e-12; for (j = i; j <= p; j++) A[i][j] /= pv; for (k = 0; k < p; k++) if (k !== i) { var f = A[k][i]; for (j = i; j <= p; j++) A[k][j] -= f * A[i][j]; } }
    return A.map(function (r) { return r[p]; });
  }
  function dot(r, b) { var s = 0; for (var q = 0; q < r.length; q++) s += r[q] * b[q]; return s; }
  // Prophet: y(t) = k·t + Σ δ_j·(t − c_j)+ + Fourier season;  25 changepoints in the first 80% of the history, δ shrunk (changepoint prior)
  function prophetDesign(n, m, t0) {
    var nc = Math.min(25, Math.max(0, Math.floor(0.8 * n) - 2)), cps = [];
    for (var c = 1; c <= nc; c++) cps.push(Math.floor(c * 0.8 * n / (nc + 1)));
    var K = m > 1 ? Math.min(10, Math.floor((m - 1) / 2) + (m % 2 ? 0 : 0)) : 0, half = m > 1 && m % 2 === 0;
    function row(i) {
      var t = i / n, r = [1, t];
      cps.forEach(function (cp) { r.push(i > cp ? (i - cp) / n : 0); });
      for (var k = 1; k <= K; k++) { var w = 2 * Math.PI * k * (t0 + i) / m; r.push(Math.sin(w), Math.cos(w)); }
      if (half) r.push(Math.cos(Math.PI * (t0 + i)));
      return r;
    }
    return { row: row, nc: nc, K: K, p: 2 + nc + 2 * K + (half ? 1 : 0) };
  }
  function prophetFit(y, m, t0, lam) {
    var n = y.length, D = prophetDesign(n, m, t0), sc = Math.max.apply(null, y.map(Math.abs)) || 1, ys = y.map(function (v) { return v / sc; });
    var X = y.map(function (v, i) { return D.row(i); }), pen = []; for (var q = 0; q < D.p; q++) pen.push(q >= 2 && q < 2 + D.nc ? lam : q >= 2 + D.nc ? 0.01 : 0);
    var b = ridge(X, ys, pen);
    return { fitted: X.map(function (r) { return dot(r, b) * sc; }), b: b, D: D, sc: sc, n: n,
      at: function (i) { // past: the fitted curve; future: the last slope continues (Prophet's mean forecast), season repeats
        if (i < n) return dot(D.row(i), b) * sc;
        var r = D.row(n - 1), r2 = D.row(i), base = dot(r.slice(0, 2 + D.nc), b.slice(0, 2 + D.nc)), slope = b[1]; for (var c = 0; c < D.nc; c++) slope += b[2 + c];
        var sea = dot(r2.slice(2 + D.nc), b.slice(2 + D.nc));
        return (base + slope * (i - n + 1) / n + sea) * sc;
      } };
  }
  function fProphet(y, m, t0, mult) {
    if (y.length < 8) return null;
    var lg = mult && y.every(function (v) { return v > 0; }), z = lg ? y.map(Math.log) : y.slice(), v = Math.max(2, Math.min(m > 1 ? m : 4, Math.floor(z.length / 5)));
    var best = null; [0.1, 1, 10, 100].forEach(function (lam) { var P = prophetFit(z.slice(0, -v), m, t0, lam), e = 0; for (var i = 0; i < v; i++) { var d = z[z.length - v + i] - P.at(z.length - v + i); e += d * d; } if (!best || e < best.e) best = { e: e, lam: lam }; });
    var P = prophetFit(z, m, t0, best.lam), back = function (x) { return lg ? Math.exp(x) : x; };
    return { fitted: P.fitted.map(back), P: P, lg: lg, prm: (P.D.nc) + ' changepoints · ' + (P.D.K ? P.D.K + ' Fourier pairs · ' : '') + 'prior λ = ' + best.lam + (lg ? ' · multiplicative (log)' : ''),
      fc: function (h) { var o = []; for (var i = 0; i < h; i++) o.push(back(P.at(y.length + i))); return o; } };
  }
  // NeuralProphet: the Prophet part + AR-Net on the last p values (AR-Net without hidden layers = linear, sparsity by shrinkage)
  function fNProphet(y, m, t0, mult) {
    var B = fProphet(y, m, t0, mult); if (!B) return null;
    var lg = B.lg, z = lg ? y.map(Math.log) : y, base = B.P.fitted, r = z.map(function (v, i) { return v - base[i]; }), p = Math.max(1, Math.min(m > 1 ? m : 3, Math.floor(y.length / 6)));
    if (r.length < p + 8) return null;
    var X = [], Y = []; for (var t = p; t < r.length; t++) { var row = []; for (var i = 1; i <= p; i++) row.push(r[t - i]); X.push(row); Y.push(r[t]); }
    var sd0 = sd(r) || 1, pen = X[0].map(function () { return 0.5 * X.length * 0.01; }), b = ridge(X, Y, pen);
    var back = function (x) { return lg ? Math.exp(x) : x; };
    var fit = z.map(function (v, t) { if (t < p) return NaN; var s = 0; for (var i = 1; i <= p; i++) s += b[i - 1] * r[t - i]; return back(base[t] + s); });
    return { fitted: fit, prm: 'Prophet part + AR-Net ' + p + ' lags' + (lg ? ' · log' : ''), fc: function (h) {
      var rr = r.slice(), o = []; for (var k = 0; k < h; k++) { var s = 0; for (var i = 1; i <= p; i++) s += b[i - 1] * rr[rr.length - i]; rr.push(s); o.push(back(B.P.at(y.length + k) + s)); } return o; } };
  }
  // Orbit DLT: global linear trend + damped local level/slope + season (point estimate by grid search; Orbit itself samples the posterior)
  function dhw(z, m, a, b, g, ph) {
    var M = m > 1 && z.length >= 2 * m + 2 ? m : 1, l = mean(z.slice(0, M)), t = 0, S = [], f = [];
    for (var k = 0; k < M; k++) S.push(M > 1 ? z[k] - l : 0);
    for (var i = 0; i < z.length; i++) {
      var si = S[i % M]; if (i < M) { f.push(NaN); continue; }
      f.push(l + ph * t + si);
      var l0 = l; l = a * (z[i] - si) + (1 - a) * (l + ph * t); t = b * (l - l0) + (1 - b) * ph * t; if (M > 1) S[i % M] = g * (z[i] - l) + (1 - g) * si;
    }
    return { fitted: f, l: l, t: t, S: S, M: M, n: z.length };
  }
  function fOrbit(y, m, t0) {
    if (y.length < 10) return null;
    var n = y.length, X = y.map(function (v, i) { return [1, i]; }), o = ols(X, y), g0 = o.b[0], g1 = o.b[1], z = y.map(function (v, i) { return v - g0 - g1 * i; }), best = null;
    [0.1, 0.3, 0.5, 0.8].forEach(function (a) { [0.01, 0.05, 0.2].forEach(function (b) { [0.05, 0.2, 0.5].forEach(function (g) { [0.8, 0.9, 0.98].forEach(function (ph) { var R = dhw(z, m, a, b, g, ph), s = sse(z, R.fitted); if (isFinite(s) && (!best || s < best.s)) best = { s: s, a: a, b: b, g: g, ph: ph, R: R }; }); }); }); });
    var R = best.R;
    return { fitted: R.fitted.map(function (v, i) { return v + g0 + g1 * i; }), prm: 'global trend ' + f2(g1, 3) + ' · damping φ = ' + best.ph + ' · α = ' + best.a + ', β = ' + best.b + (R.M > 1 ? ', γ = ' + best.g : ''),
      fc: function (h) { var out = [], damp = 0; for (var i = 1; i <= h; i++) { damp += Math.pow(best.ph, i); out.push(g0 + g1 * (n - 1 + i) + R.l + damp * R.t + R.S[(n + i - 1) % R.M]); } return out; } };
  }
  function fit(id, y, S, t0) {
    var m = S.m;
    if (id === 'naive') return fNaive(y);
    if (id === 'snaive') return m > 1 && y.length > m ? fSnaive(y, m) : null;
    if (id === 'ma') return fMA(y, Math.min(T.ma, Math.floor(y.length / 2)));
    if (id === 'ses') return fSES(y);
    if (id === 'holt') return fHolt(y);
    if (id === 'hw') return fHW(y, m, T.mode === 'mult');
    if (id === 'lin') return fLin(y, m, t0);
    if (id === 'ar') return fAR(y, T.p, T.d);
    if (id === 'prophet') return fProphet(y, m, t0, T.mode === 'mult');
    if (id === 'nprophet') return fNProphet(y, m, t0, T.mode === 'mult');
    if (id === 'orbit') return fOrbit(y, m, t0);
  }
  function metrics(a, f) { var e = 0, s = 0, p = 0, n = 0, np = 0; for (var i = 0; i < a.length; i++) { if (isNaN(f[i])) continue; var d = a[i] - f[i]; e += Math.abs(d); s += d * d; n++; if (a[i] !== 0) { p += Math.abs(d / a[i]); np++; } } return { MAE: e / n, RMSE: Math.sqrt(s / n), MAPE: np ? 100 * p / np : NaN }; }

  // ---------- charts ----------
  function chart(S, lines, opt) { // lines: [{ys, from, color, dash, w, band:[lo,hi]}] · x = period index, from = first index of ys
    opt = opt || {}; var W = 1040, H = opt.h || 300, L = 70, Tp = 14, w = W - L - 44, h = H - Tp - 40;
    var n = opt.n || S.ts.length, all = [];
    lines.forEach(function (s) { s.ys.forEach(function (v) { if (!isNaN(v)) all.push(v); }); if (s.band) s.band.forEach(function (b) { b.forEach(function (v) { if (!isNaN(v)) all.push(v); }); }); });
    var y0 = Math.min.apply(null, all), y1 = Math.max.apply(null, all); if (opt.zero && y0 > 0) y0 = 0; var dy = y1 - y0 || 1; y0 -= dy * 0.04; y1 += dy * 0.04; dy = y1 - y0;
    function X(i) { return (L + i / Math.max(1, n - 1) * w).toFixed(1); } function Y(v) { return (Tp + h - (v - y0) / dy * h).toFixed(1); }
    var g = ''; for (var q = 0; q <= 4; q++) { var vy = y0 + dy * q / 4; g += '<line x1="' + L + '" x2="' + (L + w) + '" y1="' + Y(vy) + '" y2="' + Y(vy) + '" stroke="#EDEDED"/><text x="' + (L - 6) + '" y="' + (+Y(vy) + 4) + '" text-anchor="end">' + f2(vy, Math.abs(dy) < 5 ? 2 : Math.abs(dy) < 100 ? 1 : 0) + '</text>'; }
    var nt = 8; for (var k = 0; k <= nt; k++) { var i = Math.round(k * (n - 1) / nt); g += '<text x="' + X(i) + '" y="' + (Tp + h + 18) + '" text-anchor="middle">' + esc(opt.labs ? opt.labs[i] : lab(step(S.ts[0], S.fq, i), S.fq)) + '</text>'; }
    if (opt.split != null) g += '<line x1="' + X(opt.split) + '" x2="' + X(opt.split) + '" y1="' + Tp + '" y2="' + (Tp + h) + '" stroke="#9A9AA8" stroke-dasharray="3 4"/><text x="' + (+X(opt.split) + 6) + '" y="' + (Tp + 12) + '" class="ax">' + esc(opt.splitLab || 'Testing') + '</text>';
    if (opt.zeroLine) g += '<line x1="' + L + '" x2="' + (L + w) + '" y1="' + Y(0) + '" y2="' + Y(0) + '" stroke="#9A9AA8"/>';
    var ls = lines.map(function (s) {
      var fr = s.from || 0, band = '';
      if (s.band) { var up = s.band[1].map(function (v, i) { return X(fr + i) + ' ' + Y(v); }), lo = s.band[0].map(function (v, i) { return X(fr + i) + ' ' + Y(v); }).reverse(); band = '<path d="M' + up.join('L') + 'L' + lo.join('L') + 'Z" fill="' + s.color + '" fill-opacity=".14" stroke="none"/>'; }
      if (s.bars) return s.ys.map(function (v, i) { return isNaN(v) ? '' : '<line x1="' + X(fr + i) + '" x2="' + X(fr + i) + '" y1="' + Y(0) + '" y2="' + Y(v) + '" stroke="' + s.color + '" stroke-width="' + (s.w || 2) + '"/>'; }).join('');
      return band + '<path d="' + s.ys.map(function (v, i) { return isNaN(v) ? '' : (i && !isNaN(s.ys[i - 1]) ? 'L' : 'M') + X(fr + i) + ' ' + Y(v); }).join('') + '" fill="none" stroke="' + s.color + '" stroke-width="' + (s.w || 2) + '"' + (s.dash ? ' stroke-dasharray="6 4"' : '') + ' stroke-linejoin="round"/>';
    }).join('');
    var leg = opt.legend ? '<p class="dl-leg s5-leg">' + opt.legend.map(function (l) { return '<span><i style="background:' + l[1] + (l[2] ? ';height:0;border-top:2px dashed ' + l[1] + ';background:none' : '') + '"></i>' + esc(l[0]) + '</span>'; }).join('') + '</p>' : '';
    // hover: one invisible column per period with its values
    var hv = ''; if (!opt.nohover) { var cw = w / Math.max(1, n - 1); for (var j = 0; j < n; j += Math.max(1, Math.floor(n / 400))) { var tip = (opt.labs ? opt.labs[j] : lab(step(S.ts[0], S.fq, j), S.fq)) + lines.map(function (s) { var v = s.ys[j - (s.from || 0)]; return v == null || isNaN(v) ? '' : ' · ' + (s.name || '') + ' ' + f2(v); }).join(''); hv += '<rect x="' + (X(j) - cw / 2) + '" y="' + Tp + '" width="' + Math.max(cw, 2) + '" height="' + h + '" fill="transparent"><title>' + esc(tip) + '</title></rect>'; } }
    return leg + '<svg class="dl-roc s5-ch" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opt.aria || 'Time series chart') + '">' + g + ls + hv + (opt.yl ? '<text transform="translate(14 ' + (Tp + h / 2) + ') rotate(-90)" text-anchor="middle" class="ax">' + esc(opt.yl) + '</text>' : '') + '</svg>';
  }

  // ---------- panel ----------
  var VIEWS = [['explore', 'Explore'], ['decomp', 'Decompose'], ['acf', 'Autocorrelation'], ['fc', 'Forecast']];
  function render() {
    var box = $('x5tswork'); if (!box || !site() || !site().table) return; guess();
    var cs = cols(), nums = cs.filter(function (c) { return c.numeric; }), v = T.view;
    var h = '<p class="dpk">TIME SERIES ANALYSIS · VIEW</p><div class="c4-seg" role="tablist">' + VIEWS.map(function (x) { return '<button type="button" role="tab" data-tsv="' + x[0] + '" aria-selected="' + (v === x[0]) + '" class="' + (v === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>';
    h += '<div class="ml-two c4-set"><div><p class="dpk">SERIES</p><div class="ml-prm">' +
      '<label><span>Date column</span><select data-ts="date">' + cs.map(function (c) { return '<option' + (c.name === T.date ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>' +
      '<label><span>Value</span><select data-ts="val">' + nums.map(function (c) { return '<option' + (c.name === T.val ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>' +
      '<label><span>Group (panel data)</span><select data-ts="grp"><option value="">— none —</option>' + cs.filter(function (c) { return !c.numeric && c.name !== T.date; }).map(function (c) { return '<option' + (c.name === T.grp ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>' +
      (T.grp ? '<label><span>' + esc(T.grp) + '</span><select data-ts="gval">' + levels(T.grp).map(function (x) { return '<option' + (x === T.gval ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></label>' : '') +
      '</div>';
    if (v === 'fc') h += '<p class="dpk">MODELS</p><div class="chks s5-mods">' + MODELS.map(function (x) { return '<label><input type="checkbox" data-tsm="' + x[0] + '"' + (T.models[x[0]] ? ' checked' : '') + '><span><b>' + x[1] + '</b> <small>' + x[2] + '</small></span></label>'; }).join('') + '</div>';
    h += '</div><div class="ml-opt"><button type="button" class="btn ghostb c4-optb" data-tsopt aria-expanded="' + T.opt + '">Options ' + (T.opt ? '▴' : '▾') + '</button><div' + (T.opt ? '' : ' hidden') + '><p class="dpk">OPTIONS</p><div class="ml-prm">' +
      '<label><span>Resample to</span><select data-ts="res"><option value="none"' + (T.res === 'none' ? ' selected' : '') + '>as in the data</option><option value="M"' + (T.res === 'M' ? ' selected' : '') + '>monthly</option><option value="Q"' + (T.res === 'Q' ? ' selected' : '') + '>quarterly</option><option value="Y"' + (T.res === 'Y' ? ' selected' : '') + '>annual</option></select></label>' +
      '<label><span>Same period twice →</span><select data-ts="agg"><option value="mean"' + (T.agg === 'mean' ? ' selected' : '') + '>average</option><option value="sum"' + (T.agg === 'sum' ? ' selected' : '') + '>sum</option></select></label>' +
      '<label><span>Season length (0 = auto)</span><input type="number" data-ts="m" min="0" max="60" step="1" value="' + T.m + '"></label>' +
      (v === 'explore' || v === 'fc' ? '<label><span>Moving average window</span><input type="number" data-ts="ma" min="2" max="60" step="1" value="' + T.ma + '"></label>' : '') +
      (v === 'decomp' || v === 'fc' ? '<label><span>Season type</span><select data-ts="mode"><option value="add"' + (T.mode === 'add' ? ' selected' : '') + '>additive</option><option value="mult"' + (T.mode === 'mult' ? ' selected' : '') + '>multiplicative</option></select></label>' : '') +
      (v === 'acf' ? '<label><span>Differencing</span><select data-ts="dd"><option value="0"' + (T.dd == 0 ? ' selected' : '') + '>none (y)</option><option value="1"' + (T.dd == 1 ? ' selected' : '') + '>first difference (Δy)</option><option value="s"' + (T.dd === 's' ? ' selected' : '') + '>seasonal difference</option></select></label>' : '') +
      (v === 'fc' ? '<label><span>Test / forecast periods (h)</span><input type="number" data-ts="h" min="1" max="60" step="1" value="' + T.h + '"></label><label><span>ARIMA p (lags)</span><input type="number" data-ts="p" min="1" max="12" step="1" value="' + T.p + '"></label><label><span>ARIMA d (differences)</span><input type="number" data-ts="d" min="0" max="2" step="1" value="' + T.d + '"></label><label><span>Rank by</span><select data-ts="metric">' + ['RMSE', 'MAE', 'MAPE'].map(function (x) { return '<option' + (T.metric === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></label>' : '') +
      '</div></div></div></div><div class="dpfoot"><p id="x5tsmsg" class="err" role="alert"></p><button id="x5tsgo" type="button" class="btn" style="margin-left:auto">' + { explore: 'Plot →', decomp: 'Decompose →', acf: 'Autocorrelation →', fc: 'Forecast →' }[v] + '</button></div>';
    box.innerHTML = h;
  }
  function head(S) {
    var a = S.ys, first = a[0], last = a[a.length - 1], ch = 100 * (last - first) / Math.abs(first || 1);
    return '<div class="dl-hd s5-hd"><div class="dl-hk"><p>Series</p><b>' + esc(S.name) + '</b></div><div class="dl-hk"><p>Periods</p><b>' + S.ys.length + '</b><span>' + FREQ[S.fq][0] + ' · ' + lab(S.ts[0], S.fq) + ' → ' + lab(S.ts[S.ts.length - 1], S.fq) + '</span></div><div class="dl-hk"><p>Last value</p><b>' + f2(last) + '</b><span>' + (ch >= 0 ? '+' : '') + ch.toFixed(1) + '% since the start</span></div><div class="dl-hk"><p>Season length</p><b>' + (S.m > 1 ? S.m : '–') + '</b><span>' + (S.gaps ? S.gaps + ' missing periods filled' : 'no gaps') + '</span></div></div>';
  }
  function out(h) { var o = $('x5tsout'); o.innerHTML = '<div class="dl">' + h + '</div>'; o.hidden = false; later(function () { o.scrollIntoView({ behavior: 'smooth', block: 'start' }); }); }
  function run() {
    T.ran = true; var msg = $('x5tsmsg'); msg.textContent = '';
    var S; try { S = series(); } catch (e) { msg.textContent = e.message; return; }
    if (T.view === 'explore') return explore(S);
    if (T.view === 'decomp') return decomp(S, msg);
    if (T.view === 'acf') return acfView(S);
    forecast(S, msg);
  }
  function explore(S) {
    var k = Math.min(T.ma, Math.floor(S.ys.length / 2)), ma = movAvg(S.ys, k, false), y = S.ys;
    var yoy = S.m > 1 ? y.map(function (v, i) { return i >= S.m && y[i - S.m] ? 100 * (v - y[i - S.m]) / Math.abs(y[i - S.m]) : NaN; }) : y.map(function (v, i) { return i && y[i - 1] ? 100 * (v - y[i - 1]) / Math.abs(y[i - 1]) : NaN; });
    var mx = 0, mn = 0; y.forEach(function (v, i) { if (v > y[mx]) mx = i; if (v < y[mn]) mn = i; });
    var h = head(S) + '<section class="dl-p dl-pi"><p class="dl-pt">' + esc(S.name) + ' over time</p>' + chart(S, [{ ys: y, color: INK, name: S.name }, { ys: ma, color: DG, w: 3, name: 'MA(' + k + ')' }], { legend: [[S.name, INK], ['Moving average · ' + k + ' ' + FREQ[S.fq][2], DG]], yl: S.name }) + '</section>';
    h += '<section class="dl-p dl-pi"><p class="dl-pt">' + (S.m > 1 ? 'Change vs the same period a year before (%)' : 'Change vs the previous period (%)') + '</p>' + chart(S, [{ ys: yoy, color: DGD, bars: true, w: Math.max(1, Math.min(6, 600 / y.length)), name: '%' }], { zeroLine: true, h: 220, yl: '%' }) + '</section>';
    h += '<section class="dl-p dl-pi"><p class="dl-pt">Summary</p><div class="citw"><table class="citbl"><tbody><tr><td>Mean</td><td>' + f2(mean(y)) + '</td><td>Std. deviation</td><td>' + f2(sd(y)) + '</td></tr><tr><td>Minimum</td><td>' + f2(y[mn]) + ' · ' + lab(S.ts[mn], S.fq) + '</td><td>Maximum</td><td>' + f2(y[mx]) + ' · ' + lab(S.ts[mx], S.fq) + '</td></tr><tr><td>Average change per period</td><td>' + f2((y[y.length - 1] - y[0]) / (y.length - 1), 3) + '</td><td>Coefficient of variation</td><td>' + (100 * sd(y) / Math.abs(mean(y))).toFixed(1) + '%</td></tr></tbody></table></div></section>';
    out(h);
  }
  function decomp(S, msg) {
    if (S.m < 2) { msg.textContent = 'This series has no season (' + FREQ[S.fq][0] + '). Set a season length in Options, or resample.'; return; }
    if (S.ys.length < 2 * S.m + 1) { msg.textContent = 'Decomposition needs at least two full seasons (' + 2 * S.m + ' periods).'; return; }
    var mult = T.mode === 'mult' && S.ys.every(function (v) { return v > 0; }), D = decompose(S.ys, S.m, mult);
    var nm = S.m === 12 ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] : S.m === 4 ? ['Q1', 'Q2', 'Q3', 'Q4'] : null, off = new Date(S.ts[0]).getUTCMonth();
    var idx = D.idx.map(function (v, i) { return [nm ? nm[(S.m === 12 ? off + i : Math.floor(off / 3) + i) % S.m] : 'p' + (i + 1), v]; });
    var h = head(S) + '<div class="dl-g2"><section class="dl-p"><p class="dl-pt">Trend strength</p><p class="s5-big">' + (100 * D.Ft).toFixed(0) + '%</p><p class="muted">How much of the movement is a long-term direction (1 − Var(residual) / Var(trend + residual)).</p></section><section class="dl-p"><p class="dl-pt">Seasonal strength</p><p class="s5-big">' + (100 * D.Fs).toFixed(0) + '%</p><p class="muted">' + (D.Fs > 0.6 ? 'Strong repeating pattern every ' + S.m + ' ' + FREQ[S.fq][2] + '.' : D.Fs > 0.3 ? 'A moderate seasonal pattern.' : 'Little seasonality.') + '</p></section></div>';
    h += '<section class="dl-p dl-pi"><p class="dl-pt">Observed = trend ' + (mult ? '×' : '+') + ' seasonal ' + (mult ? '×' : '+') + ' residual · ' + (mult ? 'multiplicative' : 'additive') + '</p>' +
      chart(S, [{ ys: S.ys, color: INK, name: 'observed' }, { ys: D.trend, color: DG, w: 3, name: 'trend' }], { h: 230, legend: [['Observed', INK], ['Trend', DG]], aria: 'Observed and trend' }) +
      '<p class="s5-sub">Seasonal</p>' + chart(S, [{ ys: D.seas, color: DGD, name: 'seasonal' }], { h: 160, zeroLine: !mult, aria: 'Seasonal component' }) +
      '<p class="s5-sub">Residual</p>' + chart(S, [{ ys: D.resid, color: '#9A9AA8', bars: true, w: Math.max(1, Math.min(5, 600 / S.ys.length)), name: 'residual' }], { h: 160, zeroLine: true, aria: 'Residual component' }) + '</section>';
    h += '<section class="dl-p dl-pi"><p class="dl-pt">Seasonal index</p><div class="citw"><table class="citbl"><thead><tr>' + idx.map(function (x) { return '<th>' + x[0] + '</th>'; }).join('') + '</tr></thead><tbody><tr>' + idx.map(function (x) { return '<td' + (x[1] === Math.max.apply(null, D.idx) ? ' class="sel"' : '') + '>' + (mult ? (100 * x[1]).toFixed(1) + '%' : (x[1] >= 0 ? '+' : '') + f2(x[1])) + '</td>'; }).join('') + '</tr></tbody></table></div><p class="muted">' + (mult ? '100% = an average period; 112% = 12% above the trend.' : '+20 = 20 units above the trend in that period.') + '</p></section>';
    out(h);
  }
  function acfView(S) {
    var y = T.dd == 1 ? diff(S.ys, 1) : T.dd === 's' && S.m > 1 ? diff(S.ys, S.m) : S.ys.slice(), K = Math.min(S.m > 1 ? 3 * S.m : 24, Math.floor(y.length / 2)), r = acf(y, K), band = 1.96 / Math.sqrt(y.length);
    var A = adf(y), labs = []; for (var k = 0; k < K; k++) labs.push(String(k + 1));
    var S2 = { ts: S.ts, fq: S.fq };
    var bars = '<p class="dl-leg s5-leg"><span><i style="background:' + DGD + '"></i>ACF</span><span><i style="height:0;border-top:2px dashed ' + RED + ';background:none"></i>95% band ±' + band.toFixed(3) + '</span></p>' + chart(S2, [{ ys: r, color: DGD, bars: true, w: Math.max(3, Math.min(14, 500 / K)), name: 'ACF' }, { ys: r.map(function () { return band; }), color: RED, dash: true, w: 1.5 }, { ys: r.map(function () { return -band; }), color: RED, dash: true, w: 1.5 }], { n: K, labs: labs, zeroLine: true, h: 260, yl: 'Autocorrelation', nohover: false, aria: 'ACF' });
    var sig = r.map(function (v, i) { return [i + 1, v]; }).filter(function (x) { return Math.abs(x[1]) > band; });
    var h = head(S) + '<section class="dl-p dl-pi"><p class="dl-pt">' + (T.dd == 1 ? 'Δy = first difference' : T.dd === 's' ? 'Seasonal difference (y − y ' + S.m + ' back)' : 'The series y') + '</p>' + chart({ ts: S.ts.slice(S.ys.length - y.length), fq: S.fq }, [{ ys: y, color: INK, name: 'y' }], { h: 200, zeroLine: T.dd != 0, aria: 'Series' }) + '</section>';
    h += '<section class="dl-p dl-pi"><p class="dl-pt">Autocorrelation function (ACF) · lags 1–' + K + '</p>' + bars + '<p class="muted">' + (sig.length ? sig.length + ' lag' + (sig.length > 1 ? 's' : '') + ' outside the band: ' + sig.slice(0, 8).map(function (x) { return x[0]; }).join(', ') + (sig.length > 8 ? ' …' : '.') + ' ' : 'No lag outside the band: little memory left (close to white noise). ') + (S.m > 1 && Math.abs(r[S.m - 1] || 0) > band ? 'Lag ' + S.m + ' is high: a seasonal pattern.' : '') + '</p></section>';
    if (A) h += '<section class="dl-p dl-pi"><p class="dl-pt">Augmented Dickey-Fuller test · is it stationary?</p><div class="citw"><table class="citbl"><thead><tr><th>Test statistic</th><th>Lags</th><th>Critical 1%</th><th>Critical 5%</th><th>Critical 10%</th><th>Result (5%)</th></tr></thead><tbody><tr><td><b>' + A.t.toFixed(3) + '</b></td><td>' + A.lags + '</td><td>−3.43</td><td>−2.86</td><td>−2.57</td><td class="sel">' + (A.stationary ? 'Stationary: mean and variance stay stable' : 'Not stationary: try a difference') + '</td></tr></tbody></table></div><p class="muted">H0: the series has a unit root (it wanders, no fixed mean). Statistic below −2.86 → reject H0 at 5%. ARIMA needs a stationary series: d = the number of differences that make it stationary.</p></section>';
    out(h);
  }
  function forecast(S, msg) {
    var ids = MODELS.map(function (x) { return x[0]; }).filter(function (k) { return T.models[k]; });
    if (!ids.length) { msg.textContent = 'Tick at least one model.'; return; }
    var h0 = Math.max(1, Math.min(T.h, Math.floor(S.ys.length / 3))), n = S.ys.length, tr = S.ys.slice(0, n - h0), te = S.ys.slice(n - h0);
    var t0 = S.m > 1 ? (S.fq === 'M' ? new Date(S.ts[0]).getUTCMonth() : S.fq === 'Q' ? Math.floor(new Date(S.ts[0]).getUTCMonth() / 3) : 0) % S.m : 0;
    var R = [];
    ids.forEach(function (id) {
      var M; try { M = fit(id, tr, S, t0); } catch (e) { M = null; }
      if (!M) return;
      var p = M.fc(h0), mt = metrics(te, p), inS = metrics(tr, M.fitted);
      var nm = MODELS.filter(function (x) { return x[0] === id; })[0][1];
      if (id === 'ar') nm = 'ARIMA(' + T.p + ',' + T.d + ',0)';
      if (id === 'ma') nm = 'Moving average (' + Math.min(T.ma, Math.floor(tr.length / 2)) + ')';
      R.push({ id: id, name: nm, prm: M.prm || '', test: p, m: mt, inS: inS });
    });
    if (!R.length) { msg.textContent = 'No model could be fitted: the series is too short for the chosen models.'; return; }
    R.sort(function (a, b) { return (a.m[T.metric] || 1e300) - (b.m[T.metric] || 1e300); });
    var naive = R.filter(function (r) { return r.id === 'naive'; })[0];
    if (!T.show || !R.some(function (r) { return r.id === T.show; })) T.show = R[0].id;
    T.last = { S: S, R: R, h: h0, t0: t0 };
    HRS5set(S, R);
    fcOut();
  }
  function HRS5set(S, R) { if (window.HRS5) HRS5.tsBest = function () { return R.slice(0, 3).map(function (r) { return { name: r.name, series: S.name, rmse: f2(r.m.RMSE), mape: isNaN(r.m.MAPE) ? '–' : r.m.MAPE.toFixed(1) + '%' }; }); }; }
  function future(L, id) {
    var S = L.S, M = fit(id, S.ys, S, L.t0), hh = L.h, f = M.fc(hh), r = [];
    for (var i = 0; i < S.ys.length; i++) if (!isNaN(M.fitted[i])) r.push(S.ys[i] - M.fitted[i]);
    var s = sd(r), lo = f.map(function (v, i) { return v - 1.96 * s * Math.sqrt(i + 1); }), hi = f.map(function (v, i) { return v + 1.96 * s * Math.sqrt(i + 1); });
    return { f: f, lo: lo, hi: hi, sd: s, prm: M.prm || '' };
  }
  function fcOut() {
    var L = T.last; if (!L) return; var S = L.S, R = L.R, n = S.ys.length, h0 = L.h, sel = R.filter(function (r) { return r.id === T.show; })[0], F = future(L, sel.id);
    var naive = R.filter(function (r) { return r.id === 'naive'; })[0], best = R[0];
    var hh = '<div class="dl-hd s5-hd"><div class="dl-hk"><p>Best model · ' + T.metric + '</p><b>' + esc(best.name) + '</b><span>' + esc(best.prm) + '</span></div><div class="dl-hk"><p>Testing RMSE</p><b>' + f2(best.m.RMSE) + '</b><span>last ' + h0 + ' ' + FREQ[S.fq][2] + '</span></div><div class="dl-hk"><p>Testing MAPE</p><b>' + (isNaN(best.m.MAPE) ? '–' : best.m.MAPE.toFixed(1) + '%') + '</b><span>average % error</span></div><div class="dl-hk"><p>vs naive</p><b>' + (naive && naive !== best ? (100 * (1 - best.m.RMSE / naive.m.RMSE)).toFixed(0) + '% better' : naive === best ? 'naive wins' : '–') + '</b><span>RMSE</span></div></div>';
    var tl = '<section class="dl-p dl-pi"><p class="dl-pt">Models on the Testing periods · ranked by ' + T.metric + '</p><div class="citw"><table class="citbl s5-rank"><thead><tr><th>#</th><th>Model</th><th>Parameters</th><th>MAE</th><th>RMSE</th><th>MAPE</th><th>RMSE (Training)</th><th></th></tr></thead><tbody>' + R.map(function (r, i) {
      return '<tr class="' + (i === 0 ? 'best' : '') + (r.id === T.show ? ' sel' : '') + '"><td>' + (i + 1) + '</td><td><b>' + esc(r.name) + '</b>' + (i === 0 ? ' <span class="ml-badge">best</span>' : '') + '</td><td class="muted">' + esc(r.prm) + '</td><td>' + f2(r.m.MAE) + '</td><td>' + f2(r.m.RMSE) + '</td><td>' + (isNaN(r.m.MAPE) ? '–' : r.m.MAPE.toFixed(1) + '%') + '</td><td class="muted">' + f2(r.inS.RMSE) + '</td><td><button type="button" class="lnk" data-tsshow="' + r.id + '">' + (r.id === T.show ? '✓ shown' : 'Show') + '</button></td></tr>';
    }).join('') + '</tbody></table></div></section>';
    var tst = S.ys.slice(0, n - h0).map(function () { return NaN; }).concat(sel.test);
    var ch1 = chart(S, [{ ys: S.ys, color: INK, name: 'actual' }, { ys: tst, color: DG, w: 3, name: sel.name }], { split: n - h0, legend: [['Actual', INK], [sel.name + ' on Testing', DG]], yl: S.name, aria: 'Testing forecast' });
    var ext = { ts: S.ts, fq: S.fq }, N = n + h0, act = S.ys.concat(F.f.map(function () { return NaN; }));
    var ch2 = chart(ext, [{ ys: act, color: INK, name: 'actual' }, { ys: F.f, from: n, color: DGD, w: 3, name: 'forecast', band: [F.lo, F.hi] }], { n: N, split: n, splitLab: 'Forecast', legend: [['Actual', INK], ['Forecast · ' + sel.name, DGD], ['95% interval', 'rgba(38,137,13,.25)']], yl: S.name, aria: 'Future forecast' });
    var ft = '<div class="citw"><table class="citbl"><thead><tr><th>Period</th><th>Forecast</th><th>Lower 95%</th><th>Upper 95%</th></tr></thead><tbody>' + F.f.map(function (v, i) { return '<tr><td>' + lab(step(S.ts[n - 1], S.fq, i + 1), S.fq) + '</td><td><b>' + f2(v) + '</b></td><td>' + f2(F.lo[i]) + '</td><td>' + f2(F.hi[i]) + '</td></tr>'; }).join('') + '</tbody></table></div>';
    var h = hh + tl + '<section class="dl-p dl-pi"><p class="dl-pt">' + esc(sel.name) + ' · Training until ' + lab(S.ts[n - h0 - 1], S.fq) + ', checked on the last ' + h0 + ' ' + FREQ[S.fq][2] + '</p>' + ch1 + '</section>' +
      '<section class="dl-p dl-pi"><p class="dl-pt">Forecast · next ' + h0 + ' ' + FREQ[S.fq][2] + ' (refitted on all ' + n + ' periods)</p>' + ch2 + ft + '<div class="dup-act"><button type="button" class="btn" data-tsx="open">Open the forecast as data ↗</button><button type="button" class="btn ghostb" data-tsx="csv">⬇ Forecast CSV</button></div></section>';
    out(h);
  }
  function fcTable() {
    var L = T.last, S = L.S, sel = L.R.filter(function (r) { return r.id === T.show; })[0], F = future(L, sel.id), n = S.ys.length, rows = [];
    S.ys.forEach(function (v, i) { rows.push([lab(S.ts[i], S.fq), v, '', '', '', 'actual']); });
    F.f.forEach(function (v, i) { rows.push([lab(step(S.ts[n - 1], S.fq, i + 1), S.fq), '', Math.round(v * 1000) / 1000, Math.round(F.lo[i] * 1000) / 1000, Math.round(F.hi[i] * 1000) / 1000, 'forecast']); });
    return { head: ['Period', T.val, 'Forecast', 'Lower_95', 'Upper_95', 'Type'], rows: rows, name: (T.val + (T.grp ? '_' + T.gval : '') + '_forecast_' + sel.id).replace(/[^A-Za-z0-9_]+/g, '_') };
  }

  // ---------- events ----------
  function mount() {
    window.HRS5 && HRS5.register('tsbtn', render);
    var p = $('x5tspanel');
    p.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-tsv]'))) { var had = T.ran; T.view = b.getAttribute('data-tsv'); var o = $('x5tsout'); o.innerHTML = ''; o.hidden = true; render(); if (had && T.view !== 'fc') $('x5tsgo').click(); return; }
      if (e.target.closest('[data-tsopt]')) { T.opt = !T.opt; render(); return; }
      if (e.target.closest('#x5tsgo')) { var g = $('x5tsgo'); g.disabled = true; g.textContent = 'Running…'; later(function () { try { run(); } finally { var g2 = $('x5tsgo'); if (g2) { g2.disabled = false; render(); } } }); return; }
    });
    p.addEventListener('change', function (e) {
      var t = e.target, k;
      if ((k = t.getAttribute('data-ts'))) { T[k] = t.type === 'number' ? +t.value : t.value; if (k === 'grp') { T.gval = T.grp ? levels(T.grp)[0] || '' : ''; if (T.grp && levels(T.grp).indexOf('Azerbaijan') >= 0) T.gval = 'Azerbaijan'; } if (k === 'date' || k === 'grp' || k === 'view') render(); }
      if ((k = t.getAttribute('data-tsm'))) T.models[k] = t.checked;
    });
    var o = $('x5tsout');
    o.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-tsshow]'))) { T.show = b.getAttribute('data-tsshow'); fcOut(); return; }
      if ((b = e.target.closest('[data-tsx]'))) {
        var X = fcTable(), csv = HRS5.csvOf(X.head, X.rows);
        if (b.getAttribute('data-tsx') === 'csv') HRS5.download(X.name + '.csv', csv, 'text/csv'); else { HRS5.openTable(X.name + '.csv', csv); b.textContent = '✓ Opened as a new data tab (top of the page)'; setTimeout(function () { var f = $('b-full'); if (f) f.click(); }, 400); }
      }
    });
    if (site() && site().onData) site().onData(function () { if (!p.hidden) render(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  window.HRS5TS = { pdate: pdate, decompose: decompose, adf: adf, fit: function (id, y, m) { return fit(id, y, { m: m }, 0); } };
})();
