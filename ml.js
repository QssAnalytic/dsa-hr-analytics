/* Session 3 · Machine learning engine (runs in the browser, no libraries).
   Regression (numerical target) and classification (categorical target) models, ensembles and evaluation metrics.
   Data is split into a Training and a Testing partition (like SPSS Modeler's Partition node); every model is fit on the
   Training partition only and scored on both. Numerical features: missing → Training median, then standardized with the
   Training mean / std. Categorical features: one-hot with the Training categories (missing → its own category).
   window.ML = { prep, algos, fit, metrics, rank, ... } */
(function () {
  'use strict';

  // ---------- helpers ----------
  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function miss(v) { return v == null || String(v).trim() === '' || /^(nan|null|na|n\/a)$/i.test(String(v).trim()); }
  function num(v) { if (miss(v)) return NaN; var n = Number(String(v).trim()); return isFinite(n) ? n : NaN; }
  function quant(s, p) { if (!s.length) return NaN; var i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); }
  function sigmoid(z) { return z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)); }
  function shuffle(a, r) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // ---------- column types ----------
  // a column is numerical when ≥ 90% of its non-missing values are numbers; ID-like = numerical, all values different, integers
  function colInfo(head, rows) {
    return head.map(function (h, j) {
      var lv = {}, k = 0, nn = 0, ok = 0, ints = true;
      for (var i = 0; i < rows.length; i++) { var v = rows[i][j]; if (miss(v)) continue; nn++; var x = num(v); if (!isNaN(x)) { ok++; if (x !== Math.round(x)) ints = false; } var s = String(v).trim(); if (!(s in lv)) { lv[s] = 1; k++; } }
      var numeric = nn > 0 && ok / nn >= 0.9;
      return { name: h, j: j, k: k, nn: nn, numeric: numeric, id: numeric && ints && k === nn && k > 50, constant: k < 2 };
    });
  }
  // the target decides the task: numerical with more than 10 different values → regression, otherwise classification
  function targetTask(c) {
    if (!c) return null;
    if (c.numeric && c.k > 10) return 'reg';
    return c.k === 2 ? 'bin' : 'multi';
  }
  function guessPositive(levels) {
    var pref = ['yes', '1', 'true', 'y', 'positive', 'churn', 'survived'];
    for (var q = 0; q < pref.length; q++) for (var i = 0; i < levels.length; i++) if (String(levels[i]).toLowerCase() === pref[q]) return i;
    return levels.length - 1;
  }

  // ---------- data preparation ----------
  // opts: { train: 0.7, seed: 42, positive: 'Yes' }
  function prep(head, rows, target, feats, opts) {
    opts = opts || {};
    var info = colInfo(head, rows), tc = info.filter(function (c) { return c.name === target; })[0];
    if (!tc) throw new Error('Target not found');
    var task = targetTask(tc);
    // rows with a missing target are left out of training and scoring (they still get a prediction)
    var all = [], scored = [];
    for (var i = 0; i < rows.length; i++) { all.push(i); if (!miss(rows[i][tc.j])) scored.push(i); }
    var r = rng(opts.seed == null ? 42 : opts.seed), order = shuffle(scored.slice(), r), ntr = Math.max(2, Math.round(order.length * (opts.train == null ? 0.7 : opts.train)));
    var isTr = new Uint8Array(rows.length); for (i = 0; i < ntr; i++) isTr[order[i]] = 1;
    var tr = scored.filter(function (i) { return isTr[i]; }), te = scored.filter(function (i) { return !isTr[i]; });
    // target
    var y, classes = null, pos = null;
    if (task === 'reg') { y = new Float64Array(rows.length); for (i = 0; i < rows.length; i++) y[i] = num(rows[i][tc.j]); }
    else {
      var lv = {}; scored.forEach(function (i) { lv[String(rows[i][tc.j]).trim()] = 1; });
      classes = Object.keys(lv); var allNum = classes.every(function (v) { return !isNaN(num(v)); });
      classes.sort(function (a, b) { return allNum ? num(a) - num(b) : a.localeCompare(b); });
      var idx = {}; classes.forEach(function (c, q) { idx[c] = q; });
      y = new Int32Array(rows.length).fill(-1); scored.forEach(function (i) { y[i] = idx[String(rows[i][tc.j]).trim()]; });
      pos = task === 'bin' ? (opts.positive != null && idx[opts.positive] != null ? idx[opts.positive] : guessPositive(classes)) : null;
    }
    // features → design matrix (fit on Training only)
    var F = feats.map(function (n) { return info.filter(function (c) { return c.name === n; })[0]; }).filter(Boolean);
    var cols = [], raw = [];
    F.forEach(function (c) {
      if (c.numeric) {
        var vals = new Float64Array(rows.length); for (i = 0; i < rows.length; i++) vals[i] = num(rows[i][c.j]);
        var t = tr.map(function (i) { return vals[i]; }).filter(function (v) { return !isNaN(v); }).sort(function (a, b) { return a - b; });
        var med = quant(t, 0.5), m = 0; t.forEach(function (v) { m += v; }); m /= Math.max(1, t.length);
        var sd = 0; t.forEach(function (v) { sd += (v - m) * (v - m); }); sd = Math.sqrt(sd / Math.max(1, t.length - 1)) || 1;
        cols.push({ name: c.name, src: c.name, kind: 'num', mean: m, sd: sd, med: med, f: function (i) { var v = vals[i]; return ((isNaN(v) ? med : v) - m) / sd; } });
        raw.push({ name: c.name, type: 'num', vals: vals, med: med });
      } else {
        var sv = rows.map(function (r) { return miss(r[c.j]) ? '(missing)' : String(r[c.j]).trim(); });
        var lev = {}; tr.forEach(function (i) { lev[sv[i]] = (lev[sv[i]] || 0) + 1; });
        var L = Object.keys(lev).sort();
        if (L.length > 60) return; // too many categories (free text): left out
        L.forEach(function (l) { cols.push({ name: c.name + '=' + l, src: c.name, kind: 'cat', level: l, f: function (i) { return sv[i] === l ? 1 : 0; } }); });
        raw.push({ name: c.name, type: 'cat', vals: sv, levels: L });
      }
    });
    var p = cols.length, n = rows.length, X = new Float64Array(n * p);
    for (i = 0; i < n; i++) for (var q = 0; q < p; q++) X[i * p + q] = cols[q].f(i);
    return { task: task, target: target, classes: classes, pos: pos, n: n, p: p, X: X, y: y, cols: cols, raw: raw, tr: tr, te: te, all: all, isTr: isTr, feats: F.map(function (c) { return c.name; }), seed: opts.seed == null ? 42 : opts.seed };
  }
  function sub(P, idx) { // rows idx of X as a flat matrix
    var p = P.p, M = new Float64Array(idx.length * p);
    for (var a = 0; a < idx.length; a++) { var o = idx[a] * p; for (var q = 0; q < p; q++) M[a * p + q] = P.X[o + q]; }
    return M;
  }

  // ---------- linear algebra ----------
  function solve(A, b, m) { // Gaussian elimination with partial pivoting, A m×m (copied)
    A = Float64Array.from(A); b = Float64Array.from(b);
    for (var c = 0; c < m; c++) {
      var piv = c, mx = Math.abs(A[c * m + c]);
      for (var r = c + 1; r < m; r++) if (Math.abs(A[r * m + c]) > mx) { mx = Math.abs(A[r * m + c]); piv = r; }
      if (mx < 1e-12) continue;
      if (piv !== c) { for (var k = 0; k < m; k++) { var t = A[c * m + k]; A[c * m + k] = A[piv * m + k]; A[piv * m + k] = t; } var tb = b[c]; b[c] = b[piv]; b[piv] = tb; }
      for (r = c + 1; r < m; r++) { var f = A[r * m + c] / A[c * m + c]; if (!f) continue; for (k = c; k < m; k++) A[r * m + k] -= f * A[c * m + k]; b[r] -= f * b[c]; }
    }
    var x = new Float64Array(m);
    for (c = m - 1; c >= 0; c--) { if (Math.abs(A[c * m + c]) < 1e-12) { x[c] = 0; continue; } var s = b[c]; for (k = c + 1; k < m; k++) s -= A[c * m + k] * x[k]; x[c] = s / A[c * m + c]; }
    return x;
  }

  // ---------- linear models ----------
  // ridge / OLS with intercept (intercept not penalised); w: optional sample weights
  function ridgeFit(X, y, n, p, lam, w) {
    var m = p + 1, A = new Float64Array(m * m), b = new Float64Array(m);
    for (var i = 0; i < n; i++) {
      var wi = w ? w[i] : 1, o = i * p;
      for (var a = 0; a < m; a++) { var xa = a === 0 ? 1 : X[o + a - 1]; if (!xa) continue; b[a] += wi * xa * y[i]; for (var c = a; c < m; c++) { var xc = c === 0 ? 1 : X[o + c - 1]; if (xc) A[a * m + c] += wi * xa * xc; } }
    }
    for (a = 0; a < m; a++) for (c = 0; c < a; c++) A[a * m + c] = A[c * m + a];
    for (a = 1; a < m; a++) A[a * m + a] += lam + 1e-8;
    var beta = solve(A, b, m);
    return { b0: beta[0], w: beta.subarray(1) };
  }
  function linPred(M, X, n, p) { var out = new Float64Array(n); for (var i = 0; i < n; i++) { var s = M.b0, o = i * p; for (var q = 0; q < p; q++) s += M.w[q] * X[o + q]; out[i] = s; } return out; }
  function lassoFit(X, y, n, p, alpha, iters) { // coordinate descent, objective 1/(2n)||y-b0-Xw||² + alpha||w||1
    var w = new Float64Array(p), b0 = 0, r = new Float64Array(n), ym = 0, i, q;
    for (i = 0; i < n; i++) ym += y[i]; ym /= n; b0 = ym;
    for (i = 0; i < n; i++) r[i] = y[i] - b0;
    var z = new Float64Array(p); for (q = 0; q < p; q++) { var s = 0; for (i = 0; i < n; i++) s += X[i * p + q] * X[i * p + q]; z[q] = s / n; }
    for (var it = 0; it < (iters || 300); it++) {
      var mx = 0;
      for (q = 0; q < p; q++) {
        if (!z[q]) continue; var rho = 0, old = w[q];
        for (i = 0; i < n; i++) rho += X[i * p + q] * (r[i] + old * X[i * p + q]);
        rho /= n; var nw = (rho > alpha ? rho - alpha : rho < -alpha ? rho + alpha : 0) / z[q];
        if (nw !== old) { var d = nw - old; for (i = 0; i < n; i++) r[i] -= d * X[i * p + q]; w[q] = nw; mx = Math.max(mx, Math.abs(d)); }
      }
      var rm = 0; for (i = 0; i < n; i++) rm += r[i]; rm /= n; if (rm) { b0 += rm; for (i = 0; i < n; i++) r[i] -= rm; }
      if (mx < 1e-6) break;
    }
    return { b0: b0, w: w };
  }
  // binary logistic regression, L2 (C = 1/lambda), Newton / IRLS; t ∈ {0,1}; w: sample weights
  function logitFit(X, t, n, p, C, w) {
    var m = p + 1, beta = new Float64Array(m), lam = 1 / (C || 1);
    for (var it = 0; it < 30; it++) {
      var g = new Float64Array(m), H = new Float64Array(m * m);
      for (var i = 0; i < n; i++) {
        var o = i * p, z = beta[0]; for (var q = 0; q < p; q++) z += beta[q + 1] * X[o + q];
        var pr = sigmoid(z), wi = w ? w[i] : 1, d = wi * (pr - t[i]), h = wi * Math.max(pr * (1 - pr), 1e-6);
        for (var a = 0; a < m; a++) { var xa = a ? X[o + a - 1] : 1; if (!xa) continue; g[a] += d * xa; for (var c = a; c < m; c++) { var xc = c ? X[o + c - 1] : 1; if (xc) H[a * m + c] += h * xa * xc; } }
      }
      for (a = 0; a < m; a++) for (c = 0; c < a; c++) H[a * m + c] = H[c * m + a];
      for (a = 1; a < m; a++) { g[a] += lam * beta[a]; H[a * m + a] += lam; }
      H[0] += 1e-8;
      var step = solve(H, g, m), mx = 0;
      for (a = 0; a < m; a++) { beta[a] -= step[a]; mx = Math.max(mx, Math.abs(step[a])); }
      if (mx < 1e-7) break;
    }
    return { b0: beta[0], w: beta.subarray(1) };
  }
  // linear SVM (hinge loss, L2) by Pegasos-style SGD; t ∈ {-1,+1}
  function svmFit(X, t, n, p, C, epochs, seed) {
    var w = new Float64Array(p), b = 0, lam = 1 / (Math.max(C, 1e-6) * n), r = rng(seed || 1), idx = [], it = 1;
    for (var i = 0; i < n; i++) idx.push(i);
    for (var e = 0; e < (epochs || 30); e++) {
      shuffle(idx, r);
      for (var a = 0; a < n; a++, it++) {
        i = idx[a]; var o = i * p, eta = 1 / (lam * (it + 10)), z = b; for (var q = 0; q < p; q++) z += w[q] * X[o + q];
        for (q = 0; q < p; q++) w[q] *= (1 - eta * lam);
        if (t[i] * z < 1) { for (q = 0; q < p; q++) w[q] += eta * t[i] * X[o + q] / n * 1; b += eta * t[i] / n; }
      }
    }
    return { b0: b, w: w };
  }
  // the same with a smaller, stable learning rate (averaged SGD) — used by the classifier and the regressor
  function svmSGD(X, t, n, p, C, epochs, seed, eps) {
    var w = new Float64Array(p), b = 0, aw = new Float64Array(p), ab = 0, cnt = 0, r = rng(seed || 1), idx = [], lam = 1 / Math.max(C, 1e-6) / n;
    for (var i = 0; i < n; i++) idx.push(i);
    var T = 0;
    for (var e = 0; e < (epochs || 40); e++) {
      shuffle(idx, r);
      for (var a = 0; a < n; a++) {
        T++; i = idx[a]; var o = i * p, eta = 0.05 / (1 + 0.05 * lam * T * n), z = b;
        for (var q = 0; q < p; q++) z += w[q] * X[o + q];
        var g = 0;
        if (eps == null) { if (t[i] * z < 1) g = -t[i]; } else { var d = z - t[i]; if (d > eps) g = 1; else if (d < -eps) g = -1; }
        for (q = 0; q < p; q++) w[q] -= eta * (lam * n * w[q] / n + g * X[o + q]);
        b -= eta * g;
        if (e >= (epochs || 40) / 2) { for (q = 0; q < p; q++) aw[q] += w[q]; ab += b; cnt++; }
      }
    }
    if (cnt) { for (q = 0; q < p; q++) aw[q] /= cnt; ab /= cnt; return { b0: ab, w: aw }; }
    return { b0: b, w: w };
  }
  // Platt scaling: p = sigmoid(A f + B) fitted on the decision values f
  function platt(f, t) {
    var A = 1, B = 0, n = f.length;
    for (var it = 0; it < 50; it++) {
      var gA = 0, gB = 0, hAA = 1e-9, hAB = 0, hBB = 1e-9;
      for (var i = 0; i < n; i++) { var pr = sigmoid(A * f[i] + B), d = pr - t[i], h = pr * (1 - pr); gA += d * f[i]; gB += d; hAA += h * f[i] * f[i]; hAB += h * f[i]; hBB += h; }
      var det = hAA * hBB - hAB * hAB; if (Math.abs(det) < 1e-12) break;
      var dA = (hBB * gA - hAB * gB) / det, dB = (hAA * gB - hAB * gA) / det; A -= dA; B -= dB;
      if (Math.abs(dA) + Math.abs(dB) < 1e-8) break;
    }
    return function (z) { return sigmoid(A * z + B); };
  }

  // ---------- decision tree (CART) ----------
  // X flat n×p over the rows idx; task 'reg' (y numbers) or 'cls' (y class index, K classes); w optional weights
  // opts: maxDepth, minLeaf, minSplit, maxFeatures (number of features tried at each split), rand
  function treeFit(X, p, y, idx, task, K, opts, w) {
    opts = opts || {};
    var maxDepth = opts.maxDepth || 30, minLeaf = Math.max(1, opts.minLeaf || 1), minSplit = Math.max(2, opts.minSplit || 2), mf = opts.maxFeatures || p, r = opts.rand || Math.random;
    var nodes = [], imp = new Float64Array(p), feats = []; for (var q = 0; q < p; q++) feats.push(q);
    function W(i) { return w ? w[i] : 1; }
    function leafVal(ix) {
      if (task === 'reg') { var s = 0, sw = 0; ix.forEach(function (i) { s += W(i) * y[i]; sw += W(i); }); return [sw ? s / sw : 0]; }
      var c = new Float64Array(K), t = 0; ix.forEach(function (i) { c[y[i]] += W(i); t += W(i); }); for (var k = 0; k < K; k++) c[k] = t ? c[k] / t : 1 / K; return Array.from(c);
    }
    function impurity(ix) {
      if (task === 'reg') { var s = 0, s2 = 0, sw = 0; ix.forEach(function (i) { var a = W(i); s += a * y[i]; s2 += a * y[i] * y[i]; sw += a; }); return { v: sw ? s2 - s * s / sw : 0, sw: sw }; }
      var c = new Float64Array(K), t = 0; ix.forEach(function (i) { c[y[i]] += W(i); t += W(i); }); var g = 1; for (var k = 0; k < K; k++) g -= (c[k] / t) * (c[k] / t); return { v: g * t, sw: t };
    }
    function build(ix, depth) {
      var id = nodes.length; nodes.push(null);
      var base = impurity(ix);
      if (depth >= maxDepth || ix.length < minSplit || ix.length < 2 * minLeaf || base.v <= 1e-12) { nodes[id] = { leaf: true, v: leafVal(ix), n: ix.length, ix: ix }; return id; }
      var cand = mf >= p ? feats : shuffle(feats.slice(), r).slice(0, mf);
      var best = { gain: 1e-12, f: -1, thr: 0 };
      for (var a = 0; a < cand.length; a++) {
        var f = cand[a], s = ix.slice().sort(function (i1, i2) { return X[i1 * p + f] - X[i2 * p + f]; }), m = s.length;
        if (X[s[0] * p + f] === X[s[m - 1] * p + f]) continue;
        if (task === 'reg') {
          var tS = 0, tS2 = 0, tW = 0; s.forEach(function (i) { var ww = W(i); tS += ww * y[i]; tS2 += ww * y[i] * y[i]; tW += ww; });
          var lS = 0, lS2 = 0, lW = 0;
          for (var k = 0; k < m - 1; k++) {
            var i = s[k], ww = W(i); lS += ww * y[i]; lS2 += ww * y[i] * y[i]; lW += ww;
            var xv = X[i * p + f], xn = X[s[k + 1] * p + f]; if (xv === xn || k + 1 < minLeaf || m - k - 1 < minLeaf) continue;
            var rW = tW - lW, sse = (lS2 - lS * lS / lW) + ((tS2 - lS2) - (tS - lS) * (tS - lS) / rW), gain = base.v - sse;
            if (gain > best.gain) best = { gain: gain, f: f, thr: (xv + xn) / 2 };
          }
        } else {
          var tc = new Float64Array(K), lc = new Float64Array(K), tw = 0; s.forEach(function (i) { tc[y[i]] += W(i); tw += W(i); });
          var lw = 0;
          for (k = 0; k < m - 1; k++) {
            i = s[k]; ww = W(i); lc[y[i]] += ww; lw += ww;
            xv = X[i * p + f]; xn = X[s[k + 1] * p + f]; if (xv === xn || k + 1 < minLeaf || m - k - 1 < minLeaf) continue;
            var rw = tw - lw, gl = 1, gr = 1; for (var c = 0; c < K; c++) { gl -= (lc[c] / lw) * (lc[c] / lw); var rc = tc[c] - lc[c]; gr -= (rc / rw) * (rc / rw); }
            gain = base.v - (gl * lw + gr * rw);
            if (gain > best.gain) best = { gain: gain, f: f, thr: (xv + xn) / 2 };
          }
        }
      }
      if (best.f < 0) { nodes[id] = { leaf: true, v: leafVal(ix), n: ix.length, ix: ix }; return id; }
      imp[best.f] += best.gain;
      var L = [], R = []; ix.forEach(function (i) { (X[i * p + best.f] <= best.thr ? L : R).push(i); });
      var node = { leaf: false, f: best.f, thr: best.thr, n: ix.length }; nodes[id] = node;
      node.l = build(L, depth + 1); node.r = build(R, depth + 1);
      return id;
    }
    build(idx, 0);
    return { nodes: nodes, imp: imp };
  }
  function treeLeaf(T, X, p, i) { var nd = T.nodes[0]; while (!nd.leaf) nd = T.nodes[X[i * p + nd.f] <= nd.thr ? nd.l : nd.r]; return nd; }
  function treeDepth(T) { function d(k) { var nd = T.nodes[k]; return nd.leaf ? 0 : 1 + Math.max(d(nd.l), d(nd.r)); } return d(0); }

  // ---------- binned regression tree (fast; used by Gradient Boosting) ----------
  function bins(P) {
    if (P._bins) return P._bins;
    var p = P.p, n = P.n, codes = new Uint8Array(n * p), thr = [];
    for (var q = 0; q < p; q++) {
      var t = P.tr.map(function (i) { return P.X[i * p + q]; }).sort(function (a, b) { return a - b; }), u = t.filter(function (v, k) { return !k || v !== t[k - 1]; }), th;
      if (u.length <= 64) th = u.slice(0, -1).map(function (v, k) { return (v + u[k + 1]) / 2; });
      else { th = []; for (var k = 1; k < 64; k++) { var c = quant(t, k / 64); if (!th.length || c > th[th.length - 1]) th.push(c); } }
      thr.push(th);
      for (var i = 0; i < n; i++) { var x = P.X[i * p + q], lo = 0, hi = th.length; while (lo < hi) { var m = (lo + hi) >> 1; if (x <= th[m]) hi = m; else lo = m + 1; } codes[i * p + q] = lo; }
    }
    P._bins = { codes: codes, thr: thr };
    return P._bins;
  }
  function histTree(P, R, idx, maxDepth, minLeaf) {
    var B = bins(P), p = P.p, codes = B.codes, nodes = [], imp = new Float64Array(p);
    function build(ix, depth) {
      var id = nodes.length; nodes.push(null);
      var S = 0; ix.forEach(function (i) { S += R[i]; }); var C = ix.length;
      if (depth >= maxDepth || C < 2 * minLeaf) { nodes[id] = { leaf: true, v: [C ? S / C : 0], ix: ix }; return id; }
      var best = { g: 1e-12, f: -1, b: 0 }, base = S * S / C;
      for (var q = 0; q < p; q++) {
        var nb = B.thr[q].length + 1; if (nb < 2) continue;
        var hs = new Float64Array(nb), hc = new Float64Array(nb);
        for (var a = 0; a < C; a++) { var i = ix[a], c = codes[i * p + q]; hs[c] += R[i]; hc[c]++; }
        var ls = 0, lc = 0;
        for (var b = 0; b < nb - 1; b++) { ls += hs[b]; lc += hc[b]; if (lc < minLeaf) continue; var rc = C - lc; if (rc < minLeaf) break; var g = ls * ls / lc + (S - ls) * (S - ls) / rc - base; if (g > best.g) best = { g: g, f: q, b: b }; }
      }
      if (best.f < 0) { nodes[id] = { leaf: true, v: [S / C], ix: ix }; return id; }
      imp[best.f] += best.g;
      var L = [], Rr = []; ix.forEach(function (i) { (codes[i * p + best.f] <= best.b ? L : Rr).push(i); });
      var nd = { leaf: false, f: best.f, b: best.b }; nodes[id] = nd; nd.l = build(L, depth + 1); nd.r = build(Rr, depth + 1); return id;
    }
    build(idx, 0);
    return { nodes: nodes, imp: imp, hist: true, codes: codes, p: p };
  }
  function histLeaf(T, i) { var nd = T.nodes[0]; while (!nd.leaf) nd = T.nodes[T.codes[i * T.p + nd.f] <= nd.b ? nd.l : nd.r]; return nd; }

  // ---------- CHAID (classification, SPSS style) ----------
  function gammaQ(a, x) { // regularised upper incomplete gamma
    if (x <= 0) return 1; var gln = lgamma(a);
    if (x < a + 1) { var ap = a, sum = 1 / a, del = sum; for (var n = 0; n < 500; n++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-12) break; } return 1 - sum * Math.exp(-x + a * Math.log(x) - gln); }
    var b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
    for (var i = 1; i < 500; i++) { var an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; var dl = d * c; h *= dl; if (Math.abs(dl - 1) < 1e-12) break; }
    return Math.exp(-x + a * Math.log(x) - gln) * h;
  }
  function lgamma(x) { var c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5], y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); var s = 1.000000000190015; for (var j = 0; j < 6; j++) s += c[j] / ++y; return -t + Math.log(2.5066282746310005 * s / x); }
  function chiP(table) { // table: array of rows (categories) × K counts → p-value of the chi-square test
    var R = table.length, K = table[0].length, rs = table.map(function (r) { return r.reduce(function (a, b) { return a + b; }, 0); }), cs = [], N = 0, k, i;
    for (k = 0; k < K; k++) { var s = 0; for (i = 0; i < R; i++) s += table[i][k]; cs.push(s); N += s; }
    var chi = 0, dfR = 0, dfC = 0; rs.forEach(function (v) { if (v > 0) dfR++; }); cs.forEach(function (v) { if (v > 0) dfC++; });
    for (i = 0; i < R; i++) for (k = 0; k < K; k++) { var e = rs[i] * cs[k] / N; if (e > 0) chi += (table[i][k] - e) * (table[i][k] - e) / e; }
    var df = (dfR - 1) * (dfC - 1); if (df < 1) return 1;
    return gammaQ(df / 2, chi / 2);
  }
  function betacf(a, b, x) { var qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap; if (Math.abs(d) < 1e-300) d = 1e-300; d = 1 / d; var h = d;
    for (var m = 1; m <= 300; m++) { var m2 = 2 * m, aa = m * (b - m) * x / ((qam + m2) * (a + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2)); d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300; c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; var del = d * c; h *= del; if (Math.abs(del - 1) < 1e-12) break; }
    return h; }
  function betai(a, b, x) { if (x <= 0) return 0; if (x >= 1) return 1; var bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x)); return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b; }
  function anovaP(groups) { // groups: arrays of numbers → p-value of the one-way ANOVA F test
    var k = 0, N = 0, S = 0; groups.forEach(function (g) { if (g.length) { k++; N += g.length; g.forEach(function (v) { S += v; }); } });
    if (k < 2 || N <= k) return 1; var m = S / N, ssb = 0, ssw = 0;
    groups.forEach(function (g) { if (!g.length) return; var gm = 0; g.forEach(function (v) { gm += v; }); gm /= g.length; ssb += g.length * (gm - m) * (gm - m); g.forEach(function (v) { ssw += (v - gm) * (v - gm); }); });
    var d1 = k - 1, d2 = N - k; if (ssw <= 0) return ssb > 0 ? 0 : 1; var F = (ssb / d1) / (ssw / d2); return betai(d2 / 2, d1 / 2, d2 / (d2 + d1 * F)); }
  function logC(n, k) { return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1); }
  function chaidFit(P, idx, opts) {
    var REG = P.task === 'reg', K = REG ? 0 : P.classes.length, y = P.y, maxDepth = opts.maxDepth || 5, aM = opts.alphaMerge || 0.05, aS = opts.alphaSplit || 0.05;
    var minParent = Math.max(2, Math.round(idx.length * (opts.minParent || 0.02))), minChild = Math.max(1, Math.round(idx.length * (opts.minChild || 0.01)));
    // predictors: categorical as is, numerical in up to 10 ordered bins (Training quantiles)
    var preds = P.raw.map(function (r) {
      if (r.type === 'cat') return { name: r.name, ord: false, code: function (i) { return r.vals[i]; }, cats: r.levels.concat(['(missing)']).filter(function (v, q, a) { return a.indexOf(v) === q; }) };
      var t = idx.map(function (i) { return r.vals[i]; }).filter(function (v) { return !isNaN(v); }).sort(function (a, b) { return a - b; }), cuts = [];
      for (var q = 1; q < 10; q++) { var c = quant(t, q / 10); if (cuts.indexOf(c) < 0 && c > t[0] && c <= t[t.length - 1]) cuts.push(c); }
      cuts.sort(function (a, b) { return a - b; });
      var lab = []; for (q = 0; q <= cuts.length; q++) lab.push(q);
      return { name: r.name, ord: true, cuts: cuts, code: function (i) { var v = r.vals[i]; if (isNaN(v)) v = r.med; var b = 0; while (b < cuts.length && v > cuts[b]) b++; return b; }, cats: lab };
    });
    var imp = {}, nodes = [];
    function dist(ix) { if (REG) { var s0 = 0; ix.forEach(function (i) { s0 += y[i]; }); return ix.length ? s0 / ix.length : 0; } var c = new Float64Array(K); ix.forEach(function (i) { c[y[i]]++; }); var t = ix.length; return Array.from(c, function (v) { return t ? v / t : 1 / K; }); }
    function bestSplit(ix) {
      var best = null;
      preds.forEach(function (pr) {
        var groups = {}; ix.forEach(function (i) { var c = pr.code(i); (groups[c] = groups[c] || []).push(i); });
        var G = Object.keys(groups).map(function (k) { return { keys: [pr.ord ? +k : k], ix: groups[k] }; });
        if (pr.ord) G.sort(function (a, b) { return a.keys[0] - b.keys[0]; });
        if (G.length < 2) return;
        var c0 = G.length;
        function cnt(g) { if (REG) return g.ix.map(function (i) { return y[i]; }); var c = new Array(K).fill(0); g.ix.forEach(function (i) { c[y[i]]++; }); return c; }
        function test(T) { return REG ? anovaP(T) : chiP(T); }
        // merge the least different pair while its p-value > alpha merge
        while (G.length > 1) {
          var bp = -1, ba = -1, bb = -1;
          for (var a = 0; a < G.length; a++) for (var b = a + 1; b < G.length; b++) { if (pr.ord && b !== a + 1) continue; var pv = test([cnt(G[a]), cnt(G[b])]); if (pv > bp) { bp = pv; ba = a; bb = b; } }
          if (bp <= aM) break;
          G[ba] = { keys: G[ba].keys.concat(G[bb].keys), ix: G[ba].ix.concat(G[bb].ix) }; G.splice(bb, 1);
        }
        // groups smaller than the minimum child size join their most similar neighbour
        var changed = true;
        while (changed && G.length > 1) { changed = false; for (var g = 0; g < G.length; g++) if (G[g].ix.length < minChild) { var o = g === 0 ? 1 : g - 1; G[o] = { keys: G[o].keys.concat(G[g].keys), ix: G[o].ix.concat(G[g].ix) }; G.splice(g, 1); changed = true; break; } }
        if (G.length < 2) return;
        var p = test(G.map(cnt)), r = G.length;
        var bon = pr.ord ? Math.exp(logC(c0 - 1, r - 1)) : Math.pow(r, c0) / Math.exp(lgamma(r + 1)); // Bonferroni (ordinal exact, nominal approx.)
        var adj = Math.min(1, p * Math.max(1, bon));
        if (!best || adj < best.p) best = { p: adj, pr: pr, G: G };
      });
      return best;
    }
    function build(ix, depth) {
      var id = nodes.length; nodes.push(null);
      var s = depth < maxDepth && ix.length >= minParent ? bestSplit(ix) : null;
      if (!s || s.p > aS) { nodes[id] = { leaf: true, v: dist(ix), n: ix.length }; return id; }
      imp[s.pr.name] = (imp[s.pr.name] || 0) + (1 - s.p) * ix.length;
      var map = {}, kids = []; s.G.forEach(function (g, q) { g.keys.forEach(function (k) { map[k] = q; }); });
      var node = { leaf: false, pr: s.pr, map: map, n: ix.length, p: s.p, kids: kids, v: dist(ix) }; nodes[id] = node;
      s.G.forEach(function (g) { kids.push(build(g.ix, depth + 1)); });
      return id;
    }
    build(idx, 0);
    return { nodes: nodes, imp: imp };
  }
  function chaidPredict(T, i) { var nd = T.nodes[0]; while (!nd.leaf) { var k = nd.map[nd.pr.code(i)]; if (k == null) return nd.v; nd = T.nodes[nd.kids[k]]; } return nd.v; }

  // ---------- naive Bayes (Gaussian for numerical, categorical counts with Laplace smoothing) ----------
  function nbFit(P, idx, prm) {
    prm = prm || {}; var vs = prm.varSmoothing == null ? 1e-9 : +prm.varSmoothing, al = prm.lapAlpha == null ? 1 : +prm.lapAlpha, fp = prm.fitPrior !== 'False';
    var K = P.classes.length, prior = new Float64Array(K), y = P.y;
    idx.forEach(function (i) { prior[y[i]]++; });
    var parts = P.raw.map(function (r) {
      if (r.type === 'num') {
        var mu = new Float64Array(K), s2 = new Float64Array(K), c = new Float64Array(K);
        idx.forEach(function (i) { var v = isNaN(r.vals[i]) ? r.med : r.vals[i]; mu[y[i]] += v; c[y[i]]++; });
        for (var k = 0; k < K; k++) mu[k] /= c[k] || 1;
        idx.forEach(function (i) { var v = isNaN(r.vals[i]) ? r.med : r.vals[i], d = v - mu[y[i]]; s2[y[i]] += d * d; });
        var all = 0; for (k = 0; k < K; k++) { s2[k] = s2[k] / Math.max(1, c[k]); all = Math.max(all, s2[k]); }
        for (k = 0; k < K; k++) s2[k] += vs * all + 1e-12;
        return function (i, k) { var v = isNaN(r.vals[i]) ? r.med : r.vals[i]; return -0.5 * Math.log(2 * Math.PI * s2[k]) - (v - mu[k]) * (v - mu[k]) / (2 * s2[k]); };
      }
      var cnt = {}, ck = new Float64Array(K), L = r.levels.length + 1;
      idx.forEach(function (i) { var key = r.vals[i] + '|' + y[i]; cnt[key] = (cnt[key] || 0) + 1; ck[y[i]]++; });
      return function (i, k) { return Math.log(((cnt[r.vals[i] + '|' + k] || 0) + al + 1e-10) / (ck[k] + al * L + 1e-10)); };
    });
    var lp = Array.from(prior, function (v) { return fp ? Math.log((v + 1) / (idx.length + K)) : Math.log(1 / K); });
    return function (i) { var s = lp.map(function (v, k) { var t = v; parts.forEach(function (f) { t += f(i, k); }); return t; }); var mx = Math.max.apply(null, s), e = s.map(function (v) { return Math.exp(v - mx); }), z = e.reduce(function (a, b) { return a + b; }, 0); return e.map(function (v) { return v / z; }); };
  }

  // ---------- KNN ----------
  function knnFit(P, idx, k, weighted) {
    var p = P.p, X = P.X, y = P.y, task = P.task, K = P.classes ? P.classes.length : 0;
    return function (i) {
      var d = [];
      for (var a = 0; a < idx.length; a++) { var j = idx[a]; if (j === i) continue; var s = 0, o1 = i * p, o2 = j * p; for (var q = 0; q < p; q++) { var t = X[o1 + q] - X[o2 + q]; s += t * t; } d.push([s, j]); }
      // partial selection of the k nearest
      d.sort(function (a, b) { return a[0] - b[0]; }); var nb = d.slice(0, k);
      if (task === 'reg') { var sw = 0, sv = 0; nb.forEach(function (e) { var ww = weighted ? 1 / (Math.sqrt(e[0]) + 1e-9) : 1; sw += ww; sv += ww * y[e[1]]; }); return sv / sw; }
      var c = new Float64Array(K), t = 0; nb.forEach(function (e) { var ww = weighted ? 1 / (Math.sqrt(e[0]) + 1e-9) : 1; c[y[e[1]]] += ww; t += ww; });
      return Array.from(c, function (v) { return v / t; });
    };
  }

  // ---------- algorithms ----------
  // each: id, name, short (column suffix), for: 'reg' | 'cls' | 'both', params: [{k, label, def, min, max, step, opts}], desc
  var ALGOS = [
    { id: 'linreg', name: 'Linear Regression', short: 'LR', for: 'reg', desc: 'ŷ = b₀ + b₁x₁ + … · least squares', params: [] },
    { id: 'ridge', name: 'Ridge Regression', short: 'Ridge', for: 'later', desc: 'linear + L2 penalty · many correlated features', params: [{ k: 'alpha', label: 'alpha (penalty)', def: 1, min: 0, max: 1000, step: 0.1 }] },
    { id: 'lasso', name: 'Lasso Regression', short: 'Lasso', for: 'later', desc: 'linear + L1 penalty · sets weak features to 0', params: [{ k: 'alpha', label: 'alpha (penalty)', def: 0.01, min: 0.0001, max: 100, step: 0.001, scaleY: true }] },
    { id: 'tree', name: 'Decision Tree (C&R Tree)', short: 'DT', for: 'both', desc: 'if-then splits · easy to explain', params: [{ k: 'maxDepth', label: 'Max depth', def: 5, min: 1, max: 30, step: 1 }, { k: 'minLeaf', label: 'Min records in a leaf', def: 5, min: 1, max: 200, step: 1 }] },
    { id: 'chaid', name: 'CHAID', short: 'CHAID', for: 'both', desc: 'chi-square (category) or F-test (number) splits · multi-way tree (SPSS)', params: [{ k: 'maxDepth', label: 'Max depth', def: 5, min: 1, max: 10, step: 1 }, { k: 'alphaSplit', label: 'Alpha for splitting', def: 0.05, min: 0.001, max: 0.5, step: 0.01 }, { k: 'alphaMerge', label: 'Alpha for merging', def: 0.05, min: 0.001, max: 0.5, step: 0.01 }] },
    { id: 'logit', name: 'Logistic Regression', short: 'LogR', for: 'cls', desc: 'probability = sigmoid(b₀ + b₁x₁ + …)', params: [{ k: 'C', label: 'C (1 / penalty)', def: 1, min: 0.001, max: 1000, step: 0.1 }] },
    { id: 'rf', name: 'Random Forest', short: 'RF', for: 'both', desc: 'many trees on bootstrap samples · average / vote', params: [{ k: 'nTrees', label: 'Number of trees', def: 100, min: 5, max: 500, step: 5 }, { k: 'maxDepth', label: 'Max depth', def: 12, min: 1, max: 30, step: 1 }, { k: 'minLeaf', label: 'Min records in a leaf', def: 2, min: 1, max: 100, step: 1 }, { k: 'maxFeatures', label: 'Features per split', def: 'sqrt', opts: ['sqrt', 'log2', '1/3', 'all'] }] },
    { id: 'gb', name: 'Gradient Boosting', short: 'GB', for: 'both', desc: 'trees in sequence · each fixes the errors before it', params: [{ k: 'nTrees', label: 'Number of trees', def: 100, min: 5, max: 500, step: 5 }, { k: 'lr', label: 'Learning rate', def: 0.1, min: 0.01, max: 1, step: 0.01 }, { k: 'maxDepth', label: 'Max depth', def: 3, min: 1, max: 10, step: 1 }, { k: 'subsample', label: 'Row sample per tree', def: 1, min: 0.3, max: 1, step: 0.05 }] },
    { id: 'xgb', name: 'XGBoost', short: 'XGB', for: 'reg', desc: 'boosting + L2 on leaf values + min split gain (gamma) · level-wise trees', params: [{ k: 'nTrees', label: 'Number of trees', def: 100, min: 5, max: 500, step: 5 }, { k: 'lr', label: 'Learning rate (eta)', def: 0.3, min: 0.01, max: 1, step: 0.01 }, { k: 'maxDepth', label: 'Max depth', def: 6, min: 1, max: 12, step: 1 }, { k: 'lambda', label: 'lambda (L2 on leaves)', def: 1, min: 0, max: 100, step: 0.5 }, { k: 'gamma', label: 'gamma (min gain, × variance)', def: 0, min: 0, max: 1, step: 0.01 }, { k: 'subsample', label: 'Row sample per tree', def: 1, min: 0.3, max: 1, step: 0.05 }, { k: 'colsample', label: 'Column sample per tree', def: 1, min: 0.2, max: 1, step: 0.05 }] },
    { id: 'lgbm', name: 'LightGBM', short: 'LGBM', for: 'reg', desc: 'boosting with histogram bins · leaf-wise growth (best leaf first)', params: [{ k: 'nTrees', label: 'Number of trees', def: 100, min: 5, max: 500, step: 5 }, { k: 'lr', label: 'Learning rate', def: 0.1, min: 0.01, max: 1, step: 0.01 }, { k: 'maxLeaves', label: 'Max leaves per tree', def: 31, min: 2, max: 255, step: 1 }, { k: 'minLeaf', label: 'Min records in a leaf', def: 20, min: 1, max: 200, step: 1 }, { k: 'lambda', label: 'lambda (L2 on leaves)', def: 0, min: 0, max: 100, step: 0.5 }, { k: 'colsample', label: 'Column sample per tree', def: 1, min: 0.2, max: 1, step: 0.05 }] },
    { id: 'cat', name: 'CatBoost', short: 'Cat', for: 'reg', desc: 'boosting with symmetric (oblivious) trees · strong L2 · robust defaults', params: [{ k: 'nTrees', label: 'Number of trees', def: 300, min: 5, max: 1000, step: 5 }, { k: 'lr', label: 'Learning rate', def: 0.1, min: 0.01, max: 1, step: 0.01 }, { k: 'maxDepth', label: 'Depth (symmetric)', def: 6, min: 1, max: 10, step: 1 }, { k: 'lambda', label: 'l2_leaf_reg', def: 3, min: 0, max: 100, step: 0.5 }] },
    { id: 'mlp', name: 'Neural Network (MLP)', short: 'NN', for: 'reg', desc: 'one hidden layer of neurons (ReLU) · trained with Adam', params: [{ k: 'hidden', label: 'Neurons in the hidden layer', def: 32, min: 2, max: 256, step: 1 }, { k: 'epochs', label: 'Training passes (epochs)', def: 100, min: 5, max: 500, step: 5 }, { k: 'lr', label: 'Learning rate', def: 0.003, min: 0.0001, max: 0.1, step: 0.0005 }, { k: 'l2', label: 'L2 penalty', def: 0.0001, min: 0, max: 0.1, step: 0.0001 }] },
    { id: 'ada', name: 'AdaBoost', short: 'Ada', for: 'cls', desc: 'weak trees, misclassified rows get more weight', params: [{ k: 'nTrees', label: 'Number of trees', def: 50, min: 5, max: 500, step: 5 }, { k: 'lr', label: 'Learning rate', def: 1, min: 0.01, max: 2, step: 0.05 }, { k: 'maxDepth', label: 'Tree depth', def: 1, min: 1, max: 5, step: 1 }] },
    { id: 'knn', name: 'K-Nearest Neighbors', short: 'KNN', for: 'both', desc: 'the k most similar rows decide', params: [{ k: 'k', label: 'k (neighbours)', def: 7, min: 1, max: 100, step: 1 }, { k: 'weights', label: 'Weights', def: 'uniform', opts: ['uniform', 'distance'] }] },
    { id: 'nb', name: 'Naive Bayes', short: 'NB', for: 'cls', desc: 'Bayes rule, features assumed independent', params: [{ k: 'varSmoothing', label: 'Var smoothing', def: 1e-9, min: 1e-12, max: 1, step: 1e-9 }, { k: 'lapAlpha', label: 'Alpha (Laplace smoothing)', def: 1, min: 0, max: 100, step: 0.1 }, { k: 'fitPrior', label: 'Fit prior', def: 'True', opts: ['True', 'False'] }] },
    { id: 'svm', name: 'Support Vector Machine (linear)', short: 'SVM', for: 'both', desc: 'widest margin between the classes · regression (SVR): ε-tube around the line', params: [{ k: 'C', label: 'C (1 / penalty)', def: 1, min: 0.001, max: 1000, step: 0.1 }, { k: 'epochs', label: 'Training passes', def: 40, min: 5, max: 200, step: 5 }] }
  ];
  function algosFor(task) { var t = task === 'reg' ? 'reg' : 'cls'; return ALGOS.filter(function (a) { return a.for === t || a.for === 'both'; }); }
  function algo(id) { return ALGOS.filter(function (a) { return a.id === id; })[0]; }
  function defaults(id) { var o = {}; (algo(id) || { params: [] }).params.forEach(function (q) { o[q.k] = q.def; }); return o; }

  function mfOf(v, p) { return v === 'all' ? p : v === 'log2' ? Math.max(1, Math.round(Math.log2(p))) : v === '1/3' ? Math.max(1, Math.round(p / 3)) : v === 'sqrt' ? Math.max(1, Math.round(Math.sqrt(p))) : Math.max(1, Math.min(p, +v || p)); }

  // fit one algorithm on the rows idx (default: Training). Returns { score(i) → number (reg) | probabilities (cls), imp: {feature: value} }
  function fit(P, id, prm, idx, seed) {
    prm = Object.assign(defaults(id), prm || {}); idx = idx || P.tr; seed = seed == null ? P.seed : seed;
    var p = P.p, X = P.X, y = P.y, task = P.task, K = P.classes ? P.classes.length : 0, n = idx.length, r = rng(seed + 7);
    var Xs = sub(P, idx), i, k, q;
    function byCol(w) { var o = {}; P.cols.forEach(function (c, j) { o[c.src] = (o[c.src] || 0) + Math.abs(w[j]); }); return o; }
    function rowScore(M) { return function (i) { var s = M.b0, o = i * p; for (var q = 0; q < p; q++) s += M.w[q] * X[o + q]; return s; }; }
    if (task === 'reg') {
      var ys = Float64Array.from(idx, function (i) { return y[i]; }), ym = 0, ysd = 0;
      ys.forEach(function (v) { ym += v; }); ym /= n; ys.forEach(function (v) { ysd += (v - ym) * (v - ym); }); ysd = Math.sqrt(ysd / Math.max(1, n - 1)) || 1;
      if (id === 'linreg' || id === 'ridge') { var M = ridgeFit(Xs, ys, n, p, id === 'ridge' ? +prm.alpha : 0); return { score: rowScore(M), imp: byCol(M.w), coef: M }; }
      if (id === 'lasso') { var yz = Float64Array.from(ys, function (v) { return (v - ym) / ysd; }), L = lassoFit(Xs, yz, n, p, +prm.alpha, 500); var M2 = { b0: L.b0 * ysd + ym, w: Float64Array.from(L.w, function (v) { return v * ysd; }) }; return { score: rowScore(M2), imp: byCol(M2.w), coef: M2, zero: Array.from(L.w).filter(function (v) { return v === 0; }).length }; }
      if (id === 'chaid') { var Tc = chaidFit(P, idx, prm); return { score: function (i) { return chaidPredict(Tc, i); }, imp: Tc.imp, tree: Tc, kind: 'chaid' }; }
      if (id === 'xgb') return boostFit(P, idx, prm, r, 'xgb');
      if (id === 'lgbm') return boostFit(P, idx, prm, r, 'lgbm');
      if (id === 'cat') return boostFit(P, idx, prm, r, 'cat');
      if (id === 'mlp') return mlpFit(P, idx, prm, seed);
      if (id === 'svm') { var yz2 = Float64Array.from(ys, function (v) { return (v - ym) / ysd; }), S = svmSGD(Xs, yz2, n, p, +prm.C, +prm.epochs, seed, 0.1); return { score: function (i) { return rowScore(S)(i) * ysd + ym; }, imp: byCol(S.w) }; }
    } else {
      var t = Int32Array.from(idx, function (i) { return y[i]; });
      if (id === 'logit' || id === 'svm') {
        var models = [], cl = K === 2 ? [P.pos] : P.classes.map(function (c, j) { return j; });
        cl.forEach(function (c) {
          var tb = Float64Array.from(t, function (v) { return v === c ? 1 : 0; });
          if (id === 'logit') models.push(logitFit(Xs, tb, n, p, +prm.C));
          else { var S = svmSGD(Xs, Float64Array.from(tb, function (v) { return v ? 1 : -1; }), n, p, +prm.C, +prm.epochs, seed), f = []; for (var a = 0; a < n; a++) { var s = S.b0, o = a * p; for (var qq = 0; qq < p; qq++) s += S.w[qq] * Xs[o + qq]; f.push(s); } S.cal = platt(f, Array.from(tb)); models.push(S); }
        });
        var imp = {}; models.forEach(function (M) { var b = byCol(M.w); Object.keys(b).forEach(function (kk) { imp[kk] = (imp[kk] || 0) + b[kk]; }); });
        return { imp: imp, coef: K === 2 ? models[0] : null, score: function (i) {
          var raw = models.map(function (M) { var s = rowScore(M)(i); return id === 'logit' ? sigmoid(s) : M.cal(s); });
          if (K === 2) { var pp = raw[0], out = [0, 0]; out[P.pos] = pp; out[1 - P.pos] = 1 - pp; return out; }
          var z = raw.reduce(function (a, b) { return a + b; }, 0) || 1; return raw.map(function (v) { return v / z; });
        } };
      }
      if (id === 'nb') { var f = nbFit(P, idx, prm); return { score: f, imp: null }; }
      if (id === 'chaid') { var T = chaidFit(P, idx, prm); return { score: function (i) { return chaidPredict(T, i); }, imp: T.imp, tree: T, kind: 'chaid' }; }
    }
    if (id === 'knn') { var kf = knnFit(P, idx, Math.max(1, Math.min(+prm.k, n - 1)), prm.weights === 'distance'); return { score: kf, imp: null }; }
    var tsk = task === 'reg' ? 'reg' : 'cls';
    if (id === 'tree') {
      var Tr = treeFit(X, p, y, idx, tsk, K, { maxDepth: +prm.maxDepth, minLeaf: +prm.minLeaf, minSplit: 2 * +prm.minLeaf, rand: r });
      return { score: function (i) { var v = treeLeaf(Tr, X, p, i).v; return tsk === 'reg' ? v[0] : v; }, imp: byCol(Tr.imp), tree: Tr, depth: treeDepth(Tr) };
    }
    if (id === 'rf') {
      var trees = [], mf = mfOf(prm.maxFeatures, p), impRF = new Float64Array(p);
      for (var b = 0; b < +prm.nTrees; b++) {
        var bs = []; for (i = 0; i < n; i++) bs.push(idx[Math.floor(r() * n)]);
        var tt = treeFit(X, p, y, bs, tsk, K, { maxDepth: +prm.maxDepth, minLeaf: +prm.minLeaf, minSplit: 2, maxFeatures: mf, rand: r });
        trees.push(tt); for (q = 0; q < p; q++) impRF[q] += tt.imp[q];
      }
      return { score: function (i) {
        if (tsk === 'reg') { var s = 0; trees.forEach(function (tt) { s += treeLeaf(tt, X, p, i).v[0]; }); return s / trees.length; }
        var c = new Array(K).fill(0); trees.forEach(function (tt) { var v = treeLeaf(tt, X, p, i).v; for (var kk = 0; kk < K; kk++) c[kk] += v[kk]; }); return c.map(function (v) { return v / trees.length; });
      }, imp: byCol(impRF) };
    }
    if (id === 'gb') return gbFit(P, idx, prm, r);
    if (id === 'ada') return adaFit(P, idx, prm, r);
    throw new Error('Unknown algorithm ' + id);
  }

  // one boosting tree on binned features. o: maxDepth, minLeaf, lambda (L2 on leaf values), gamma (min gain),
  // colsample, mode: 'depth' (level by level, XGBoost) | 'leaf' (best leaf first up to maxLeaves, LightGBM) | 'oblivious' (one split per level, CatBoost)
  function boostTree(P, R, idx, o, r) {
    var B = bins(P), p = P.p, codes = B.codes, lam = o.lambda || 0, gam = o.gamma || 0, minLeaf = Math.max(1, o.minLeaf || 1), imp = new Float64Array(p);
    var feats = []; for (var q = 0; q < p; q++) if (B.thr[q].length) feats.push(q);
    if (o.colsample && o.colsample < 1) { feats = shuffle(feats.slice(), r).slice(0, Math.max(1, Math.round(feats.length * o.colsample))); }
    function score(G, C) { return G * G / (C + lam); }
    function hist(ix, q) { var nb = B.thr[q].length + 1, hs = new Float64Array(nb), hc = new Float64Array(nb); for (var a = 0; a < ix.length; a++) { var i = ix[a], c = codes[i * p + q]; hs[c] += R[i]; hc[c]++; } return [hs, hc]; }
    function best(ix) { var S = 0; ix.forEach(function (i) { S += R[i]; }); var C = ix.length, base = score(S, C), bs = { g: gam > 0 ? gam : 1e-12, f: -1, b: 0 };
      feats.forEach(function (q) { var h = hist(ix, q), ls = 0, lc = 0; for (var b = 0; b < h[0].length - 1; b++) { ls += h[0][b]; lc += h[1][b]; if (lc < minLeaf) continue; var rc = C - lc; if (rc < minLeaf) break; var g = score(ls, lc) + score(S - ls, rc) - base; if (g > bs.g) bs = { g: g, f: q, b: b }; } });
      return bs; }
    function leafV(ix) { var S = 0; ix.forEach(function (i) { S += R[i]; }); return S / (ix.length + lam); }
    var nodes = [];
    function split(id, bs) { var nd = nodes[id], L = [], Rr = []; nd.ix.forEach(function (i) { (codes[i * p + bs.f] <= bs.b ? L : Rr).push(i); }); imp[bs.f] += bs.g;
      nodes[id] = { leaf: false, f: bs.f, b: bs.b, l: nodes.length, r: nodes.length + 1 }; nodes.push({ leaf: true, ix: L, d: nd.d + 1 }, { leaf: true, ix: Rr, d: nd.d + 1 }); }
    nodes.push({ leaf: true, ix: idx, d: 0 });
    if (o.mode === 'oblivious') {
      for (var d = 0; d < o.maxDepth; d++) {
        var lv = []; nodes.forEach(function (nd, k) { if (nd.leaf && nd.d === d) lv.push(k); }); var bb = { g: 1e-12, f: -1, b: 0 };
        feats.forEach(function (q) { var nb = B.thr[q].length + 1, tot = new Float64Array(nb);
          lv.forEach(function (k) { var ix = nodes[k].ix, h = hist(ix, q), S = 0; ix.forEach(function (i) { S += R[i]; }); var C = ix.length, base = score(S, C), ls = 0, lc = 0;
            for (var b = 0; b < nb - 1; b++) { ls += h[0][b]; lc += h[1][b]; tot[b] += (lc && C - lc ? score(ls, lc) + score(S - ls, C - lc) : score(S, C)) - base; } });
          for (var b = 0; b < nb - 1; b++) if (tot[b] > bb.g) bb = { g: tot[b], f: q, b: b }; });
        if (bb.f < 0) break; lv.forEach(function (k) { split(k, { g: bb.g / lv.length, f: bb.f, b: bb.b }); });
      }
    } else if (o.mode === 'leaf') {
      var open = [{ k: 0, s: best(idx) }], leaves = 1;
      while (leaves < (o.maxLeaves || 31) && open.length) {
        open.sort(function (a, b) { return b.s.g - a.s.g; }); var t = open.shift(); if (t.s.f < 0) continue;
        if (o.maxDepth && nodes[t.k].d >= o.maxDepth) continue;
        split(t.k, t.s); leaves++; var nd = nodes[t.k]; [nd.l, nd.r].forEach(function (k) { if (nodes[k].ix.length >= 2 * minLeaf) open.push({ k: k, s: best(nodes[k].ix) }); });
      }
    } else {
      (function grow(k) { var nd = nodes[k]; if (nd.d >= o.maxDepth || nd.ix.length < 2 * minLeaf) return; var bs = best(nd.ix); if (bs.f < 0) return; split(k, bs); var n2 = nodes[k]; grow(n2.l); grow(n2.r); })(0);
    }
    nodes.forEach(function (nd) { if (nd.leaf) { nd.v = [leafV(nd.ix)]; } });
    return { nodes: nodes, imp: imp, hist: true, codes: codes, p: p };
  }
  function boostFit(P, idx, prm, r, style) {
    var p = P.p, y = P.y, n = idx.length, M = +prm.nTrees, lr = +prm.lr, impG = new Float64Array(p), q, ss = +prm.subsample || 1;
    var f0 = 0; idx.forEach(function (i) { f0 += y[i]; }); f0 /= n;
    var F = new Float64Array(n).fill(f0), res = new Float64Array(P.n), trees = [];
    var o = { maxDepth: +prm.maxDepth || 0, minLeaf: +prm.minLeaf || 1, lambda: +prm.lambda || 0, gamma: +prm.gamma || 0, colsample: +prm.colsample || 1, maxLeaves: +prm.maxLeaves || 31,
      mode: style === 'lgbm' ? 'leaf' : style === 'cat' ? 'oblivious' : 'depth' };
    // gamma is set on the scale of the squared error: rescale by the target variance so the default means the same for any target
    var v = 0; idx.forEach(function (i) { v += (y[i] - f0) * (y[i] - f0); }); o.gamma *= v / n;
    for (var m = 0; m < M; m++) {
      idx.forEach(function (i, a) { res[i] = y[i] - F[a]; });
      var rows = ss >= 1 ? idx : idx.filter(function () { return r() < ss; }); if (rows.length < 10) rows = idx;
      var T = boostTree(P, res, rows, o, r);
      trees.push(T); for (q = 0; q < p; q++) impG[q] += T.imp[q];
      idx.forEach(function (i, a) { F[a] += lr * histLeaf(T, i).v[0]; });
    }
    function byCol(w) { var oo = {}; P.cols.forEach(function (c, j) { oo[c.src] = (oo[c.src] || 0) + Math.abs(w[j]); }); return oo; }
    return { score: function (i) { var s = f0; trees.forEach(function (T) { s += lr * histLeaf(T, i).v[0]; }); return s; }, imp: byCol(impG) };
  }

  // ---------- neural network: multilayer perceptron, one hidden layer (ReLU), Adam, squared error ----------
  function mlpFit(P, idx, prm, seed) {
    var p = P.p, X = P.X, y = P.y, n = idx.length, H = Math.max(2, +prm.hidden), E = +prm.epochs, lr = +prm.lr, l2 = +prm.l2 || 0, r = rng(seed + 31), bsz = 32;
    var ym = 0, ysd = 0; idx.forEach(function (i) { ym += y[i]; }); ym /= n; idx.forEach(function (i) { ysd += (y[i] - ym) * (y[i] - ym); }); ysd = Math.sqrt(ysd / n) || 1;
    function g() { var u = 1 - r(), v2 = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v2); }
    var W1 = new Float64Array(p * H), b1 = new Float64Array(H), W2 = new Float64Array(H), b2 = 0, sc = Math.sqrt(2 / p);
    for (var a = 0; a < W1.length; a++) W1[a] = g() * sc; for (a = 0; a < H; a++) W2[a] = g() * Math.sqrt(1 / H);
    var prmz = [W1, b1, W2], m1 = prmz.map(function (t) { return new Float64Array(t.length); }), v1 = prmz.map(function (t) { return new Float64Array(t.length); }), mb = 0, vb = 0, t = 0;
    var gW1 = new Float64Array(p * H), gb1 = new Float64Array(H), gW2 = new Float64Array(H), h = new Float64Array(H), order = idx.slice();
    for (var ep = 0; ep < E; ep++) {
      shuffle(order, r);
      for (var s0 = 0; s0 < n; s0 += bsz) {
        gW1.fill(0); gb1.fill(0); gW2.fill(0); var gb2 = 0, B = Math.min(bsz, n - s0);
        for (var k = s0; k < s0 + B; k++) {
          var i = order[k], o = i * p, out = b2;
          for (var j = 0; j < H; j++) { var z = b1[j]; for (var q = 0; q < p; q++) z += W1[q * H + j] * X[o + q]; h[j] = z > 0 ? z : 0; out += W2[j] * h[j]; }
          var d = (out - (y[i] - ym) / ysd) / B; gb2 += d;
          for (j = 0; j < H; j++) { gW2[j] += d * h[j]; if (h[j] > 0) { var dh = d * W2[j]; gb1[j] += dh; for (q = 0; q < p; q++) gW1[q * H + j] += dh * X[o + q]; } }
        }
        t++; var c1 = 1 - Math.pow(0.9, t), c2 = 1 - Math.pow(0.999, t);
        [[W1, gW1, 0], [b1, gb1, 1], [W2, gW2, 2]].forEach(function (z) { var w = z[0], gr = z[1], m = m1[z[2]], v = v1[z[2]];
          for (var a = 0; a < w.length; a++) { var gg = gr[a] + (z[2] !== 1 ? l2 * w[a] : 0); m[a] = 0.9 * m[a] + 0.1 * gg; v[a] = 0.999 * v[a] + 0.001 * gg * gg; w[a] -= lr * (m[a] / c1) / (Math.sqrt(v[a] / c2) + 1e-8); } });
        mb = 0.9 * mb + 0.1 * gb2; vb = 0.999 * vb + 0.001 * gb2 * gb2; b2 -= lr * (mb / c1) / (Math.sqrt(vb / c2) + 1e-8);
      }
    }
    var imp = new Float64Array(p); for (var q2 = 0; q2 < p; q2++) for (var j2 = 0; j2 < H; j2++) imp[q2] += Math.abs(W1[q2 * H + j2] * W2[j2]);
    var o2 = {}; P.cols.forEach(function (c, j3) { o2[c.src] = (o2[c.src] || 0) + imp[j3]; });
    return { score: function (i) { var o = i * p, out = b2; for (var j = 0; j < H; j++) { var z = b1[j]; for (var q = 0; q < p; q++) z += W1[q * H + j] * X[o + q]; if (z > 0) out += W2[j] * z; } return out * ysd + ym; }, imp: o2 };
  }

  function gbFit(P, idx, prm, r) {
    var p = P.p, X = P.X, y = P.y, n = idx.length, M = +prm.nTrees, lr = +prm.lr, depth = +prm.maxDepth, ss = +prm.subsample || 1, impG = new Float64Array(p), i, q;
    var pos = {}; idx.forEach(function (i, a) { pos[i] = a; });
    function sampleIdx() { if (ss >= 1) return idx; var s = idx.filter(function () { return r() < ss; }); return s.length > 10 ? s : idx; }
    function byCol(w) { var o = {}; P.cols.forEach(function (c, j) { o[c.src] = (o[c.src] || 0) + Math.abs(w[j]); }); return o; }
    if (P.task === 'reg') {
      var f0 = 0; idx.forEach(function (i) { f0 += y[i]; }); f0 /= n;
      var F = new Float64Array(n).fill(f0), res = new Float64Array(P.n), trees = [];
      for (var m = 0; m < M; m++) {
        idx.forEach(function (i, a) { res[i] = y[i] - F[a]; });
        var T = histTree(P, res, sampleIdx(), depth, 1);
        trees.push(T); for (q = 0; q < p; q++) impG[q] += T.imp[q];
        idx.forEach(function (i, a) { F[a] += lr * histLeaf(T, i).v[0]; });
      }
      return { score: function (i) { var s = f0; trees.forEach(function (T) { s += lr * histLeaf(T, i).v[0]; }); return s; }, imp: byCol(impG) };
    }
    // classification: one score per class (binary: one), log-loss, Newton leaf values
    var K = P.classes.length, KK = K === 2 ? 1 : K, prior = new Float64Array(K); idx.forEach(function (i) { prior[y[i]]++; });
    var init = []; for (var k = 0; k < KK; k++) { var c = K === 2 ? P.pos : k, pr = Math.min(Math.max(prior[c] / n, 1e-6), 1 - 1e-6); init.push(K === 2 ? Math.log(pr / (1 - pr)) : Math.log(pr)); }
    var Fk = []; for (k = 0; k < KK; k++) Fk.push(new Float64Array(n).fill(init[k]));
    var R = new Float64Array(P.n), stages = [];
    function probs(a) { if (K === 2) { var p1 = sigmoid(Fk[0][a]); return [p1]; } var mx = -Infinity; for (var k = 0; k < K; k++) mx = Math.max(mx, Fk[k][a]); var e = [], z = 0; for (k = 0; k < K; k++) { e.push(Math.exp(Fk[k][a] - mx)); z += e[k]; } return e.map(function (v) { return v / z; }); }
    for (var m2 = 0; m2 < M; m2++) {
      var PR = idx.map(function (i, a) { return probs(a); }), st = [];
      for (k = 0; k < KK; k++) {
        var cls = K === 2 ? P.pos : k;
        idx.forEach(function (i, a) { R[i] = (y[i] === cls ? 1 : 0) - PR[a][k]; });
        var T = histTree(P, R, sampleIdx(), depth, 1);
        // Newton step per leaf: sum(r) / sum(p(1-p))
        T.nodes.forEach(function (nd) { if (!nd.leaf) return; var s = 0, h = 0; nd.ix.forEach(function (i) { var a = pos[i], pp = PR[a][k]; s += R[i]; h += pp * (1 - pp); }); var v = h > 1e-12 ? s / h : 0; if (K > 2) v *= (K - 1) / K; nd.v = [Math.max(-10, Math.min(10, v))]; });
        for (q = 0; q < p; q++) impG[q] += T.imp[q];
        st.push(T);
      }
      for (k = 0; k < KK; k++) { var Tk = st[k]; idx.forEach(function (i, a) { Fk[k][a] += lr * histLeaf(Tk, i).v[0]; }); }
      stages.push(st);
    }
    return { score: function (i) {
      var f = init.slice(); stages.forEach(function (st) { for (var k = 0; k < KK; k++) f[k] += lr * histLeaf(st[k], i).v[0]; });
      if (K === 2) { var p1 = sigmoid(f[0]), o = [0, 0]; o[P.pos] = p1; o[1 - P.pos] = 1 - p1; return o; }
      var mx = Math.max.apply(null, f), e = f.map(function (v) { return Math.exp(v - mx); }), z = e.reduce(function (a, b) { return a + b; }, 0); return e.map(function (v) { return v / z; });
    }, imp: byCol(impG) };
  }

  function adaFit(P, idx, prm, r) { // SAMME
    var p = P.p, X = P.X, y = P.y, n = idx.length, K = P.classes.length, M = +prm.nTrees, lr = +prm.lr, w = new Float64Array(P.n), learners = [], impA = new Float64Array(p), q;
    idx.forEach(function (i) { w[i] = 1 / n; });
    for (var m = 0; m < M; m++) {
      var T = treeFit(X, p, y, idx, 'cls', K, { maxDepth: +prm.maxDepth, minLeaf: 1 }, w), err = 0, sw = 0;
      var pred = {}; idx.forEach(function (i) { var v = treeLeaf(T, X, p, i).v, b = 0; for (var k = 1; k < K; k++) if (v[k] > v[b]) b = k; pred[i] = b; sw += w[i]; if (b !== y[i]) err += w[i]; });
      err /= sw; if (err >= 1 - 1 / K) break;
      var alpha = lr * (Math.log((1 - err) / Math.max(err, 1e-10)) + Math.log(K - 1));
      learners.push({ T: T, a: alpha }); for (q = 0; q < p; q++) impA[q] += alpha * T.imp[q];
      if (err <= 1e-10) break;
      var s = 0; idx.forEach(function (i) { if (pred[i] !== y[i]) w[i] *= Math.exp(alpha); s += w[i]; }); idx.forEach(function (i) { w[i] /= s; });
    }
    function byCol(w) { var o = {}; P.cols.forEach(function (c, j) { o[c.src] = (o[c.src] || 0) + Math.abs(w[j]); }); return o; }
    var tot = learners.reduce(function (a, l) { return a + l.a; }, 0) || 1;
    return { score: function (i) {
      var sc = new Array(K).fill(0); learners.forEach(function (l) { var v = treeLeaf(l.T, X, p, i).v, b = 0; for (var k = 1; k < K; k++) if (v[k] > v[b]) b = k; sc[b] += l.a; });
      // probabilities from the normalised votes (softmax, like scikit-learn's SAMME)
      var z = sc.map(function (v) { return v / tot * (K === 2 ? 4 : K); }), mx = Math.max.apply(null, z), e = z.map(function (v) { return Math.exp(v - mx); }), t = e.reduce(function (a, b) { return a + b; }, 0); return e.map(function (v) { return v / t; });
    }, imp: byCol(impA), n: learners.length };
  }

  // ---------- ensembles ----------
  // spec: { type: 'bagging'|'voting'|'stacking'|'rf'|'gb'|'ada', base: algoId, models: [algoIds], meta: 'logit'|'linreg', n, sample, voting: 'soft'|'hard', folds }
  function fitEnsemble(P, spec, idx, seed) {
    idx = idx || P.tr; seed = seed == null ? P.seed : seed;
    var t = spec.type, K = P.classes ? P.classes.length : 0, reg = P.task === 'reg', r = rng(seed + 99);
    function avg(parts, wts) {
      return function (i) {
        if (reg) { var s = 0, ws = 0; parts.forEach(function (m, q) { var w = wts ? wts[q] : 1; s += w * m.score(i); ws += w; }); return s / ws; }
        var c = new Array(K).fill(0), ws2 = 0; parts.forEach(function (m, q) { var w = wts ? wts[q] : 1, v = m.score(i); for (var k = 0; k < K; k++) c[k] += w * v[k]; ws2 += w; }); return c.map(function (v) { return v / ws2; });
      };
    }
    if (t === 'rf' || t === 'gb' || t === 'ada') return fit(P, t, spec.params, idx, seed);
    if (t === 'bagging') {
      var parts = [], n = idx.length, m = Math.max(5, Math.round(n * (spec.sample || 1)));
      for (var b = 0; b < (spec.n || 10); b++) { var bs = []; for (var a = 0; a < m; a++) bs.push(idx[Math.floor(r() * n)]); parts.push(fit(P, spec.base, spec.params, bs, seed + b + 1)); }
      return { score: avg(parts), imp: mergeImp(parts) };
    }
    if (t === 'boost') {
      // AdaBoost with any base model (SPSS: "Enhance model accuracy (boosting)"): rows are re-sampled by weight,
      // wrongly predicted rows get more weight; classification = SAMME, numbers = AdaBoost.R2
      var nb = idx.length, w = new Float64Array(nb).fill(1 / nb), bp = [], ba = [];
      for (var it = 0; it < (spec.n || 10); it++) {
        var cum = new Float64Array(nb), cs = 0; for (var q2 = 0; q2 < nb; q2++) { cs += w[q2]; cum[q2] = cs; }
        var smp = []; for (var a2 = 0; a2 < nb; a2++) { var u = r() * cs, lo = 0, hi = nb - 1; while (lo < hi) { var md = (lo + hi) >> 1; if (cum[md] < u) lo = md + 1; else hi = md; } smp.push(idx[lo]); }
        var mdl = fit(P, spec.base, spec.params, smp, seed + it + 1), err = 0, L = new Float64Array(nb), alpha;
        if (reg) {
          var mx = 0; idx.forEach(function (i, q) { L[q] = Math.abs(P.y[i] - mdl.score(i)); if (L[q] > mx) mx = L[q]; });
          for (q2 = 0; q2 < nb; q2++) { L[q2] = mx ? L[q2] / mx : 0; err += w[q2] * L[q2]; }
          if (err >= 0.5 && bp.length) break;
          var beta = Math.max(1e-10, err / (1 - err)); alpha = Math.log(1 / beta);
          for (q2 = 0; q2 < nb; q2++) w[q2] *= Math.pow(beta, 1 - L[q2]);
        } else {
          idx.forEach(function (i, q) { var v = mdl.score(i), b = 0; for (var k = 1; k < K; k++) if (v[k] > v[b]) b = k; L[q] = b === P.y[i] ? 0 : 1; err += w[q] * L[q]; });
          if (err >= 1 - 1 / K && bp.length) break;
          err = Math.min(Math.max(err, 1e-10), 1 - 1 / K - 1e-10); alpha = Math.log((1 - err) / err) + Math.log(K - 1);
          for (q2 = 0; q2 < nb; q2++) if (L[q2]) w[q2] *= Math.exp(alpha);
        }
        bp.push(mdl); ba.push(Math.max(alpha, 1e-6));
        var sw = 0; for (q2 = 0; q2 < nb; q2++) sw += w[q2]; for (q2 = 0; q2 < nb; q2++) w[q2] /= sw;
        if (err <= 1e-10) break;
      }
      return { score: avg(bp, ba), imp: mergeImp(bp), n: bp.length };
    }
    if (t === 'voting') {
      var ms = spec.models.map(function (id) { return fit(P, id, null, idx, seed); });
      if (reg || spec.voting !== 'hard') return { score: avg(ms), imp: mergeImp(ms) };
      return { score: function (i) { var c = new Array(K).fill(0); ms.forEach(function (mm) { var v = mm.score(i), bb = 0; for (var k = 1; k < K; k++) if (v[k] > v[bb]) bb = k; c[bb]++; }); return c.map(function (v) { return v / ms.length; }); }, imp: mergeImp(ms) };
    }
    if (t === 'stacking') {
      // out-of-fold predictions of each base model on the Training rows → the meta model learns how to combine them
      var F = Math.max(2, spec.folds || 5), order = shuffle(idx.slice(), r), fold = {}; order.forEach(function (i, q) { fold[i] = q % F; });
      var B = spec.models, D = reg ? 1 : (K === 2 ? 1 : K), oof = {};
      idx.forEach(function (i) { oof[i] = []; });
      for (var f = 0; f < F; f++) {
        var trn = idx.filter(function (i) { return fold[i] !== f; }), tst = idx.filter(function (i) { return fold[i] === f; });
        B.forEach(function (id) { var mm = fit(P, id, null, trn, seed + f); tst.forEach(function (i) { var v = mm.score(i); if (reg) oof[i].push(v); else if (K === 2) oof[i].push(v[P.pos]); else oof[i].push.apply(oof[i], v); }); });
      }
      var full = B.map(function (id) { return fit(P, id, null, idx, seed); });
      var Z = B.length * D, Xm = new Float64Array(idx.length * Z), ym = new Float64Array(idx.length);
      idx.forEach(function (i, a) { for (var q = 0; q < Z; q++) Xm[a * Z + q] = oof[i][q]; ym[a] = reg ? P.y[i] : 0; });
      function feat(i) { var o = []; full.forEach(function (mm) { var v = mm.score(i); if (reg) o.push(v); else if (K === 2) o.push(v[P.pos]); else o.push.apply(o, v); }); return o; }
      var metaW;
      if (reg) { metaW = ridgeFit(Xm, ym, idx.length, Z, 0.01); return { score: function (i) { var z = feat(i), s = metaW.b0; for (var q = 0; q < Z; q++) s += metaW.w[q] * z[q]; return s; }, imp: mergeImp(full), meta: metaW, base: B }; }
      var cl = K === 2 ? [P.pos] : P.classes.map(function (c, j) { return j; }), metas = cl.map(function (c) { return logitFit(Xm, Float64Array.from(idx, function (i) { return P.y[i] === c ? 1 : 0; }), idx.length, Z, 1); });
      return { score: function (i) { var z = feat(i), raw = metas.map(function (M) { var s = M.b0; for (var q = 0; q < Z; q++) s += M.w[q] * z[q]; return sigmoid(s); });
        if (K === 2) { var o = [0, 0]; o[P.pos] = raw[0]; o[1 - P.pos] = 1 - raw[0]; return o; } var zz = raw.reduce(function (a, b) { return a + b; }, 0) || 1; return raw.map(function (v) { return v / zz; }); }, imp: mergeImp(full), meta: metas[0], base: B };
    }
    throw new Error('Unknown ensemble ' + t);
  }
  function mergeImp(parts) { var o = {}, any = false; parts.forEach(function (m) { if (!m.imp) return; any = true; var s = 0; Object.keys(m.imp).forEach(function (k) { s += m.imp[k]; }); Object.keys(m.imp).forEach(function (k) { o[k] = (o[k] || 0) + (s ? m.imp[k] / s : 0); }); }); return any ? o : null; }

  // ---------- scoring and metrics ----------
  // returns per row: pred (number or class index) and proba (array) for classification
  function scoreAll(P, model) {
    var pred = new Array(P.n), proba = P.task === 'reg' ? null : new Array(P.n);
    for (var i = 0; i < P.n; i++) {
      var v = model.score(i);
      if (P.task === 'reg') pred[i] = v; else { proba[i] = v; var b = 0; for (var k = 1; k < v.length; k++) if (v[k] > v[b]) b = k; pred[i] = b; }
    }
    return { pred: pred, proba: proba };
  }
  function regMetrics(y, yh, idx) {
    var n = idx.length, ae = 0, se = 0, ym = 0, ape = 0, apeN = 0; idx.forEach(function (i) { ym += y[i]; }); ym /= n;
    var st = 0; idx.forEach(function (i) { var e = y[i] - yh[i]; ae += Math.abs(e); se += e * e; st += (y[i] - ym) * (y[i] - ym); if (y[i] !== 0) { ape += Math.abs(e / y[i]); apeN++; } });
    return { n: n, MAE: ae / n, MSE: se / n, RMSE: Math.sqrt(se / n), R2: st ? 1 - se / st : NaN, MAPE: apeN ? 100 * ape / apeN : NaN };
  }
  function auc(scores, labels) { // labels 1/0; Mann-Whitney with ties
    var a = scores.map(function (s, q) { return [s, labels[q]]; }).sort(function (x, z) { return x[0] - z[0]; }), np = 0, nn = 0, rs = 0, i = 0;
    while (i < a.length) { var j = i; while (j + 1 < a.length && a[j + 1][0] === a[i][0]) j++; var rank = (i + j) / 2 + 1; for (var q = i; q <= j; q++) if (a[q][1]) rs += rank; i = j + 1; }
    a.forEach(function (e) { if (e[1]) np++; else nn++; });
    return np && nn ? (rs - np * (np + 1) / 2) / (np * nn) : NaN;
  }
  function roc(scores, labels) {
    var a = scores.map(function (s, q) { return [s, labels[q]]; }).sort(function (x, z) { return z[0] - x[0]; }), P1 = 0, N0 = 0; a.forEach(function (e) { if (e[1]) P1++; else N0++; });
    var pts = [[0, 0]], tp = 0, fp = 0;
    for (var i = 0; i < a.length; i++) { if (a[i][1]) tp++; else fp++; if (i === a.length - 1 || a[i + 1][0] !== a[i][0]) pts.push([N0 ? fp / N0 : 0, P1 ? tp / P1 : 0]); }
    return pts;
  }
  function clsMetrics(P, pr, idx, thr) {
    var K = P.classes.length, y = P.y, cm = [], k, i;
    for (k = 0; k < K; k++) cm.push(new Array(K).fill(0));
    var pred = function (i) { if (K === 2 && thr != null) return pr.proba[i][P.pos] >= thr ? P.pos : 1 - P.pos; return pr.pred[i]; };
    idx.forEach(function (i) { cm[y[i]][pred(i)]++; });
    var n = idx.length, correct = 0; for (k = 0; k < K; k++) correct += cm[k][k];
    var per = P.classes.map(function (c, k) { var tp = cm[k][k], fp = 0, fn = 0; for (var j = 0; j < K; j++) { if (j !== k) { fp += cm[j][k]; fn += cm[k][j]; } } var prec = tp + fp ? tp / (tp + fp) : 0, rec = tp + fn ? tp / (tp + fn) : 0; return { tp: tp, fp: fp, fn: fn, tn: n - tp - fp - fn, precision: prec, recall: rec, f1: prec + rec ? 2 * prec * rec / (prec + rec) : 0 }; });
    var out = { n: n, cm: cm, Accuracy: correct / n };
    if (K === 2) {
      var s = per[P.pos], sc = idx.map(function (i) { return pr.proba[i][P.pos]; }), lb = idx.map(function (i) { return y[i] === P.pos ? 1 : 0; });
      out.TP = s.tp; out.FP = s.fp; out.FN = s.fn; out.TN = s.tn;
      out.Precision = s.precision; out.Recall = s.recall; out.F1 = s.f1; out.Specificity = s.tn + s.fp ? s.tn / (s.tn + s.fp) : 0;
      out.AUC = auc(sc, lb); out.Gini = 2 * out.AUC - 1; out.roc = roc(sc, lb);
    } else {
      out.Precision = per.reduce(function (a, b) { return a + b.precision; }, 0) / K; out.Recall = per.reduce(function (a, b) { return a + b.recall; }, 0) / K; out.F1 = per.reduce(function (a, b) { return a + b.f1; }, 0) / K;
      var aucs = P.classes.map(function (c, k) { return auc(idx.map(function (i) { return pr.proba[i][k]; }), idx.map(function (i) { return y[i] === k ? 1 : 0; })); }).filter(function (v) { return !isNaN(v); });
      out.AUC = aucs.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, aucs.length); out.Gini = 2 * out.AUC - 1;
      out.roc = roc(idx.map(function (i) { return pr.proba[i][0]; }), idx.map(function (i) { return y[i] === 0 ? 1 : 0; }));
    }
    out.per = per;
    return out;
  }
  function metrics(P, pr, thr) {
    if (P.task === 'reg') return { train: regMetrics(P.y, pr.pred, P.tr), test: regMetrics(P.y, pr.pred, P.te) };
    return { train: clsMetrics(P, pr, P.tr, thr), test: clsMetrics(P, pr, P.te, thr) };
  }
  // ranking metrics: [key, label, higher is better]
  var RANK = {
    reg: [['RMSE', 'RMSE', false], ['MAE', 'MAE', false], ['MSE', 'MSE', false], ['R2', 'R²', true], ['MAPE', 'MAPE %', false]],
    cls: [['Accuracy', 'Accuracy', true], ['AUC', 'AUC', true], ['Gini', 'Gini', true], ['F1', 'F1 score', true], ['Precision', 'Precision', true], ['Recall', 'Recall', true]]
  };

  // features that give the target away: the target under another name (ZMonthlyIncome, Attrition_code …) or, for a numerical
  // target, a numerical feature with |r| ≥ 0.98. They are listed so the page can leave them out by default.
  function leaks(head, rows, target) {
    var info = colInfo(head, rows), tc = info.filter(function (c) { return c.name === target; })[0], out = {};
    if (!tc) return out;
    var tl = target.toLowerCase().replace(/[^a-z0-9]/g, '');
    info.forEach(function (c) {
      if (c.name === target) return;
      var nl = c.name.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (tl.length >= 4 && nl.indexOf(tl) >= 0) out[c.name] = 'contains the target’s name';
      else if (/^(\$|pred|prob)|_pred_|_prob_|^partition$/i.test(c.name)) out[c.name] = 'a model output';
    });
    if (tc.numeric) {
      var ty = rows.map(function (r) { return num(r[tc.j]); });
      info.forEach(function (c) {
        if (c.name === target || out[c.name] || !c.numeric) return;
        var sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0, n = 0;
        rows.forEach(function (r, i) { var x = num(r[c.j]), yv = ty[i]; if (isNaN(x) || isNaN(yv)) return; n++; sx += x; sy += yv; sxx += x * x; syy += yv * yv; sxy += x * yv; });
        var cv = n * sxy - sx * sy, d = Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy)), rr = d ? cv / d : 0;
        if (Math.abs(rr) >= 0.98) out[c.name] = 'r = ' + rr.toFixed(3) + ' with the target';
      });
    }
    return out;
  }

  window.ML = { leaks: leaks, regMetrics: regMetrics, clsMetrics: clsMetrics, prep: prep, colInfo: colInfo, targetTask: targetTask, algos: ALGOS, algosFor: algosFor, algo: algo, defaults: defaults, fit: fit, fitEnsemble: fitEnsemble,
    scoreAll: scoreAll, metrics: metrics, RANK: RANK, rng: rng, treeDepth: treeDepth, chiP: chiP };
})();
