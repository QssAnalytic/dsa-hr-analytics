/* Session 4 · unsupervised learning in the Statistics Lab.
   Cluster analysis: K-Means (you choose k), TwoStep (k chosen automatically: pre-clusters, then hierarchical merging,
   BIC and the ratio of distance changes, as in SPSS), Kohonen (self-organizing map; colour the map by any feature) and
   Anomaly detection (peer groups, anomaly index, the features that make a row unusual).
   Association rules: Apriori on baskets (transactional: ID + item, or tabular: one flag column per item), with
   antecedent / consequent roles, support, confidence, rule support, lift and the matched baskets of a rule.
   New columns ($KM-K-Means, $T-TwoStep, $KX/$KY-Kohonen, $O-Anomaly …) are added to the data as a Data step. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function site() { return window.HRSite; }
  function f2(x, d) { if (x == null || isNaN(x)) return '–'; d = d == null ? 2 : d; return Math.abs(x) >= 1000 ? Math.round(x).toLocaleString('en-US') : (+x).toFixed(d); }
  function pct(x, d) { return x == null || isNaN(x) ? '–' : (100 * x).toFixed(d == null ? 1 : d) + '%'; }
  function later(f) { setTimeout(f, 30); }
  function miss(v) { return v == null || String(v).trim() === '' || /^(nan|null|na|n\/a)$/i.test(String(v).trim()); }
  function num(v) { if (miss(v)) return NaN; var n = Number(String(v).trim()); return isFinite(n) ? n : NaN; }
  function rng(seed) { return window.ML ? ML.rng(seed) : Math.random; }
  // categorical palette (validated for colour-blind separation); clusters are capped at 8 so no colour repeats
  var PAL = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
  var DG = '#86BC25', DGD = '#26890D', RED = '#C0283E';

  // ---------- sample data ----------
  var SNAME = { mall: 'Mall customers', wholesale: 'Wholesale customers', zoo: 'Zoo animals', cards: 'Card transactions', sensors: 'Machine sensors', groceries: 'Groceries baskets', streaming: 'Streaming viewers' };
  var SDESC = {
    mall: '200 customers · age, income, spending score · real data',
    wholesale: '440 clients of a wholesaler · yearly spend on 6 product groups · real data (UCI)',
    zoo: '101 animals · hair, feathers, eggs, milk, legs … and class · real data (UCI)',
    cards: '2,000 card payments with a few unusual ones · generated for practice',
    sensors: '1,500 machine readings with a few faults · generated for practice',
    groceries: '9,835 shopping baskets · 169 products · real data (one row = basket + item)',
    streaming: '3,000 viewers · 12 genres watched (1 / 0) · generated for practice'
  };
  var SAMP = { kmeans: ['mall', 'wholesale'], twostep: ['wholesale', 'mall'], kohonen: ['zoo', 'mall'], anomaly: ['cards', 'sensors'], assoc: ['groceries', 'streaming'] };
  var dataP = null;
  function loadData() {
    if (window.S4DATA) return Promise.resolve(window.S4DATA);
    if (dataP) return dataP;
    dataP = new Promise(function (ok, bad) { var s = document.createElement('script'); s.src = 's4data.js?v=1797400000'; s.onload = function () { ok(window.S4DATA); }; s.onerror = function () { dataP = null; bad(new Error('Could not load the sample data.')); }; document.head.appendChild(s); });
    return dataP;
  }
  function useSample(key, msgEl) {
    if (msgEl) msgEl.textContent = 'Loading ' + SNAME[key] + '…';
    loadData().then(function (D) {
      var d = D[key], text = d.csv;
      if (!text && d.baskets) { var o = ['BasketID,Item']; d.baskets.forEach(function (l, i) { l.split(',').forEach(function (it) { it = it.trim(); if (it) o.push('B' + (i + 1) + ',"' + it.replace(/"/g, '""') + '"'); }); }); text = o.join('\n'); }
      var file = new File([text], d.file, { type: 'text/csv' }), inp = $('upfile');
      try { var dt = new DataTransfer(); dt.items.add(file); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); if (msgEl) msgEl.textContent = '✓ ' + SNAME[key] + ' is now the current data (' + d.file + ').'; }
      catch (e) { if (msgEl) msgEl.textContent = 'Could not open the sample here.'; }
    }).catch(function (e) { if (msgEl) msgEl.textContent = e.message; });
  }
  function sampleRow(kind) { return '<div class="c4-samp"><span>SAMPLE DATA</span>' + SAMP[kind].map(function (k) { return '<button type="button" class="c4-sb" data-sample="' + k + '"><b>' + SNAME[k] + '</b><small>' + SDESC[k] + '</small></button>'; }).join('') + '<p class="muted ml-hint c4-smsg" role="status"></p>' + curData() + '</div>'; }
  function curData() {
    var T = site() && site().table(); if (!T || !T.rows || !T.rows.length) return '';
    return '<div class="c4-cur"><button type="button" class="btn ghostb" data-c4="open">Open data ↗</button></div>'; }

  // ---------- data → matrix ----------
  function table() { return site().table(); }
  function cols() {
    var T = table();
    return T.head.map(function (h, j) {
      var lv = {}, k = 0, nn = 0, ok = 0, ints = true;
      for (var i = 0; i < T.rows.length; i++) { var v = T.rows[i][j]; if (miss(v)) continue; nn++; var x = num(v); if (!isNaN(x)) { ok++; if (x !== Math.round(x)) ints = false; } var s = String(v).trim(); if (!(s in lv)) { lv[s] = 1; k++; } }
      var numeric = nn > 0 && ok / nn >= 0.9, text = !numeric;
      return { name: h, j: j, k: k, numeric: numeric && k > 2, flag: k === 2, id: (k === nn && k > 30) || /^\$|_pred_|_prob_|^Partition$/.test(h), constant: k < 2 };
    });
  }
  function usable(c) { return !c.id && !c.constant && (c.numeric || c.k <= 40); }
  // numerical → z-score (missing = mean), categorical → one column per level (value 1/√2, so two different categories are 1 apart)
  function matrix(feats) {
    var T = table(), C = cols(), F = feats.map(function (n) { return C.filter(function (c) { return c.name === n; })[0]; }).filter(Boolean), n = T.rows.length, parts = [];
    F.forEach(function (c) {
      if (c.numeric) {
        var v = T.rows.map(function (r) { return num(r[c.j]); }), ok = v.filter(function (x) { return !isNaN(x); }), m = ok.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, ok.length);
        var sd = Math.sqrt(ok.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / Math.max(1, ok.length - 1)) || 1;
        parts.push({ name: c.name, type: 'num', mean: m, sd: sd, raw: v, dims: [function (i) { return isNaN(v[i]) ? 0 : (v[i] - m) / sd; }] });
      } else {
        var sv = T.rows.map(function (r) { return miss(r[c.j]) ? '(missing)' : String(r[c.j]).trim(); }), L = {}; sv.forEach(function (s) { L[s] = (L[s] || 0) + 1; });
        var lev = Object.keys(L).sort(function (a, b) { return L[b] - L[a]; });
        parts.push({ name: c.name, type: 'cat', levels: lev, counts: L, raw: sv, dims: lev.map(function (l) { return function (i) { return sv[i] === l ? Math.SQRT1_2 : 0; }; }) });
      }
    });
    var p = parts.reduce(function (a, b) { return a + b.dims.length; }, 0), X = new Float64Array(n * p), q = 0, owner = [];
    parts.forEach(function (pt, k) { pt.dims.forEach(function (f) { for (var i = 0; i < n; i++) X[i * p + q] = f(i); owner.push(k); q++; }); });
    return { n: n, p: p, X: X, parts: parts, owner: owner };
  }
  function d2(X, p, i, C, c) { var s = 0, a = i * p, b = c * p; for (var q = 0; q < p; q++) { var d = X[a + q] - C[b + q]; s += d * d; } return s; }

  // ---------- K-Means (k-means++ start, best of several starts) ----------
  function kmeans(M, k, seed, starts, idx) {
    idx = idx || null; var n = idx ? idx.length : M.n, p = M.p, X = M.X, best = null;
    function row(a) { return idx ? idx[a] : a; }
    for (var s = 0; s < (starts || 5); s++) {
      var r = rng(seed + 17 * s), C = new Float64Array(k * p), D = new Float64Array(n).fill(Infinity), lab = new Int32Array(n);
      var f = row(Math.floor(r() * n)); for (var q = 0; q < p; q++) C[q] = X[f * p + q];
      for (var c = 1; c < k; c++) {
        var tot = 0; for (var a = 0; a < n; a++) { var dd = d2(X, p, row(a), C, c - 1); if (dd < D[a]) D[a] = dd; tot += D[a]; }
        var t = r() * tot, pick = n - 1; for (a = 0; a < n; a++) { t -= D[a]; if (t <= 0) { pick = a; break; } }
        for (q = 0; q < p; q++) C[c * p + q] = X[row(pick) * p + q];
      }
      var inertia = 0;
      for (var it = 0; it < 100; it++) {
        var moved = 0; inertia = 0;
        for (a = 0; a < n; a++) { var bi = 0, bd = Infinity; for (c = 0; c < k; c++) { var v = d2(X, p, row(a), C, c); if (v < bd) { bd = v; bi = c; } } if (lab[a] !== bi || it === 0) { moved++; lab[a] = bi; } inertia += bd; }
        var S = new Float64Array(k * p), N = new Float64Array(k);
        for (a = 0; a < n; a++) { var o = row(a) * p, cc = lab[a]; N[cc]++; for (q = 0; q < p; q++) S[cc * p + q] += X[o + q]; }
        for (c = 0; c < k; c++) { if (N[c]) for (q = 0; q < p; q++) C[c * p + q] = S[c * p + q] / N[c]; else { var z = row(Math.floor(r() * n)); for (q = 0; q < p; q++) C[c * p + q] = X[z * p + q]; } }
        if (!moved && it) break;
      }
      if (!best || inertia < best.inertia) best = { C: C, lab: lab, inertia: inertia, k: k };
    }
    return best;
  }
  function relabel(R) { // clusters numbered by size, largest = 1
    var k = R.k, N = new Array(k).fill(0); R.lab.forEach(function (c) { N[c]++; });
    var ord = N.map(function (v, c) { return c; }).sort(function (a, b) { return N[b] - N[a]; }), map = {}; ord.forEach(function (c, i) { map[c] = i; });
    var p = R.C.length / k, C = new Float64Array(R.C.length); ord.forEach(function (c, i) { for (var q = 0; q < p; q++) C[i * p + q] = R.C[c * p + q]; });
    R.lab = Int32Array.from(R.lab, function (c) { return map[c]; }); R.C = C; R.sizes = ord.map(function (c) { return N[c]; }); return R;
  }
  function silhouette(M, lab, k, seed, cap) {
    var n = M.n, idx = []; for (var i = 0; i < n; i++) idx.push(i);
    if (n > (cap || 1500)) { var r = rng(seed + 3); for (i = n - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = idx[i]; idx[i] = idx[j]; idx[j] = t; } idx = idx.slice(0, cap || 1500); }
    var p = M.p, X = M.X, per = new Float64Array(k), cnt = new Float64Array(k), tot = 0, m = 0;
    idx.forEach(function (a) {
      var s = new Float64Array(k), c = new Float64Array(k);
      idx.forEach(function (b) { if (a === b) return; var d = 0, o = a * p, o2 = b * p; for (var q = 0; q < p; q++) { var e = X[o + q] - X[o2 + q]; d += e * e; } s[lab[b]] += Math.sqrt(d); c[lab[b]]++; });
      var A = c[lab[a]] ? s[lab[a]] / c[lab[a]] : 0, B = Infinity; for (var g = 0; g < k; g++) if (g !== lab[a] && c[g]) B = Math.min(B, s[g] / c[g]);
      var v = !c[lab[a]] || B === Infinity ? 0 : (B - A) / Math.max(A, B); tot += v; m++; per[lab[a]] += v; cnt[lab[a]]++;
    });
    return { avg: m ? tot / m : NaN, per: Array.from(per, function (v, g) { return cnt[g] ? v / cnt[g] : NaN; }), n: m };
  }

  // ---------- TwoStep: pre-clusters (CF leaves) → hierarchical merging; k from BIC and the ratio of distance changes ----------
  function bicOf(M, lab, k) {
    // SPSS log-likelihood distance: numerical (z) features σ²_k = 1 overall, categorical features by entropy
    var n = M.n, Nj = new Float64Array(k), xi = 0, KA = 0, cats = 0;
    lab.forEach(function (c) { Nj[c]++; });
    M.parts.forEach(function (pt) {
      if (pt.type === 'num') {
        KA++; var S = new Float64Array(k), S2 = new Float64Array(k);
        for (var i = 0; i < n; i++) { var v = isNaN(pt.raw[i]) ? 0 : (pt.raw[i] - pt.mean) / pt.sd; S[lab[i]] += v; S2[lab[i]] += v * v; }
        for (var c = 0; c < k; c++) if (Nj[c]) { var m = S[c] / Nj[c], vv = Math.max(0, S2[c] / Nj[c] - m * m); xi += -Nj[c] * 0.5 * Math.log(1 + vv); }
      } else {
        cats += pt.levels.length - 1; var Cn = {};
        for (i = 0; i < n; i++) { var key = lab[i] + '|' + pt.raw[i]; Cn[key] = (Cn[key] || 0) + 1; }
        Object.keys(Cn).forEach(function (key) { var c2 = +key.split('|')[0], f = Cn[key] / Nj[c2]; xi += Cn[key] * Math.log(f); });
      }
    });
    var mJ = k * (2 * KA + cats);
    return -2 * xi + mJ * Math.log(n);
  }
  function twostep(M, seed, maxK) {
    maxK = maxK || 8; var n = M.n, p = M.p, X = M.X;
    var m0 = Math.min(n, Math.max(20, Math.min(60, Math.round(Math.sqrt(n) * 2)))), pre = kmeans(M, m0, seed, 2);
    // groups: centroid sums and counts of the pre-clusters
    var G = []; for (var c = 0; c < m0; c++) G.push({ n: 0, s: new Float64Array(p), members: [c] });
    for (var i = 0; i < n; i++) { var g = G[pre.lab[i]]; g.n++; for (var q = 0; q < p; q++) g.s[q] += X[i * p + q]; }
    G = G.filter(function (g) { return g.n > 0; });
    var merges = {}, snaps = {};
    function cen(g) { return Array.from(g.s, function (v) { return v / g.n; }); }
    while (G.length > 1) {
      if (G.length <= 15) snaps[G.length] = G.map(function (g) { return g.members.slice(); });
      var bi = 0, bj = 1, bc = Infinity, ci = G.map(cen);
      for (var a = 0; a < G.length; a++) for (var b = a + 1; b < G.length; b++) { var d = 0; for (q = 0; q < p; q++) { var e = ci[a][q] - ci[b][q]; d += e * e; } var w = G[a].n * G[b].n / (G[a].n + G[b].n) * d; if (w < bc) { bc = w; bi = a; bj = b; } }
      merges[G.length] = bc; // the cost of going from G.length clusters to one fewer
      var A = G[bi], B = G[bj]; for (q = 0; q < p; q++) A.s[q] += B.s[q]; A.n += B.n; A.members = A.members.concat(B.members); G.splice(bj, 1);
    }
    snaps[1] = [Array.from({ length: m0 }, function (x, c) { return c; })];
    var labOf = function (K) { var map = {}; snaps[K].forEach(function (mem, g) { mem.forEach(function (c) { map[c] = g; }); }); return Int32Array.from(pre.lab, function (c) { return map[c]; }); };
    var rows = [], top = Math.min(15, m0);
    for (var K = 1; K <= top; K++) { if (!snaps[K]) continue; rows.push({ k: K, bic: bicOf(M, labOf(K), K), dist: merges[K] }); }
    rows.forEach(function (r, ix) { var prev = rows[ix - 1]; r.dBic = prev ? r.bic - prev.bic : NaN; });
    var d1 = rows.length > 1 ? rows[1].dBic : NaN; rows.forEach(function (r) { r.rBic = isNaN(d1) || !d1 ? NaN : r.dBic / d1; });
    rows.forEach(function (r) { var nx = rows.filter(function (x) { return x.k === r.k + 1; })[0]; r.ratio = r.dist && nx && nx.dist ? r.dist / nx.dist : NaN; });
    var cand = rows.filter(function (r) { return r.k >= 2 && r.k <= maxK && !isNaN(r.ratio); }), best = cand.slice().sort(function (a, b) { return b.ratio - a.ratio; })[0];
    var K2 = best ? best.k : 2, lab = labOf(K2), C = new Float64Array(K2 * p), N = new Float64Array(K2);
    for (i = 0; i < n; i++) { N[lab[i]]++; for (q = 0; q < p; q++) C[lab[i] * p + q] += X[i * p + q]; }
    for (c = 0; c < K2; c++) for (q = 0; q < p; q++) C[c * p + q] /= N[c] || 1;
    return { k: K2, lab: lab, C: C, table: rows, pre: m0 };
  }

  // ---------- Kohonen self-organizing map ----------
  function som(M, W, H, epochs, seed) {
    var n = M.n, p = M.p, X = M.X, r = rng(seed + 5), U = W * H, Wt = new Float64Array(U * p);
    for (var u = 0; u < U; u++) { var i = Math.floor(r() * n); for (var q = 0; q < p; q++) Wt[u * p + q] = X[i * p + q] + (r() - 0.5) * 0.1; }
    var T = Math.max(1, epochs) * n, R0 = Math.max(W, H) / 2, ord = []; for (i = 0; i < n; i++) ord.push(i);
    for (var t = 0; t < T; t++) {
      if (t % n === 0) for (i = n - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), z = ord[i]; ord[i] = ord[j]; ord[j] = z; }
      var x = ord[t % n], frac = t / T, lr = 0.5 * Math.pow(0.02, frac), rad = Math.max(0.5, R0 * Math.pow(0.5 / R0, frac)), bu = bmu(x);
      var bx = bu % W, by = Math.floor(bu / W), lim = Math.ceil(rad * 2);
      for (var yy = Math.max(0, by - lim); yy <= Math.min(H - 1, by + lim); yy++) for (var xx = Math.max(0, bx - lim); xx <= Math.min(W - 1, bx + lim); xx++) {
        var dd = (xx - bx) * (xx - bx) + (yy - by) * (yy - by), h = Math.exp(-dd / (2 * rad * rad)) * lr; if (h < 1e-4) continue;
        var o = (yy * W + xx) * p, a = x * p; for (q = 0; q < p; q++) Wt[o + q] += h * (X[a + q] - Wt[o + q]);
      }
    }
    function bmu(i) { var b = 0, bd = Infinity; for (var u2 = 0; u2 < U; u2++) { var v = d2(X, p, i, Wt, u2); if (v < bd) { bd = v; b = u2; } } return b; }
    var lab = new Int32Array(n), qe = 0; for (i = 0; i < n; i++) { lab[i] = bmu(i); qe += Math.sqrt(d2(X, p, i, Wt, lab[i])); }
    // U-matrix: mean distance of a unit to its neighbours
    var um = new Float64Array(U); for (u = 0; u < U; u++) { var ux = u % W, uy = Math.floor(u / W), s = 0, c = 0; [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (d) { var nx = ux + d[0], ny = uy + d[1]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) return; var e = 0; for (var q2 = 0; q2 < p; q2++) { var df = Wt[u * p + q2] - Wt[(ny * W + nx) * p + q2]; e += df * df; } s += Math.sqrt(e); c++; }); um[u] = c ? s / c : 0; }
    return { W: W, H: H, Wt: Wt, lab: lab, qe: qe / n, um: um };
  }

  // ---------- Anomaly detection (SPSS style: peer groups, group deviation index, anomaly index) ----------
  function anomaly(M, seed) {
    var ts = twostep(M, seed, 6), n = M.n, p = M.p, X = M.X, lab = ts.lab, k = ts.k;
    var gdi = new Float64Array(n), contrib = [], sum = new Float64Array(k), cnt = new Float64Array(k);
    for (var i = 0; i < n; i++) {
      var o = i * p, c = lab[i], per = new Float64Array(M.parts.length), tot = 0;
      for (var q = 0; q < p; q++) { var e = X[o + q] - ts.C[c * p + q], v = e * e; per[M.owner[q]] += v; tot += v; }
      gdi[i] = tot; contrib.push(per); sum[c] += tot; cnt[c]++;
    }
    var idx = Float64Array.from(gdi, function (g, i) { var m = sum[lab[i]] / cnt[lab[i]]; return m ? g / m : 0; });
    return { k: k, lab: lab, C: ts.C, gdi: gdi, idx: idx, contrib: contrib, sizes: Array.from(cnt) };
  }

  // ---------- profiles: what makes each cluster different ----------
  function profiles(M, lab, k) {
    var n = M.n, N = new Array(k).fill(0); lab.forEach(function (c) { N[c]++; });
    return M.parts.map(function (pt) {
      if (pt.type === 'num') {
        var S = new Array(k).fill(0), C = new Array(k).fill(0), vals = []; for (var g = 0; g < k; g++) vals.push([]);
        for (var i = 0; i < n; i++) { var v = pt.raw[i]; if (isNaN(v)) continue; S[lab[i]] += v; C[lab[i]]++; vals[lab[i]].push(v); }
        var means = S.map(function (s, g) { return C[g] ? s / C[g] : NaN; });
        // importance: F statistic of a one-way ANOVA (between / within), scaled later to 0..1
        var gm = pt.mean, bss = 0, wss = 0; means.forEach(function (m, g) { if (!isNaN(m)) bss += C[g] * (m - gm) * (m - gm); });
        for (i = 0; i < n; i++) { var x = pt.raw[i]; if (!isNaN(x)) wss += (x - means[lab[i]]) * (x - means[lab[i]]); }
        var F = k > 1 && wss ? (bss / (k - 1)) / (wss / Math.max(1, n - k)) : 0;
        return { name: pt.name, type: 'num', means: means, mean: pt.mean, sd: pt.sd, vals: vals, F: F };
      }
      var L = pt.levels, T = []; for (var g2 = 0; g2 < k; g2++) T.push({});
      for (var j = 0; j < n; j++) { var t = T[lab[j]]; t[pt.raw[j]] = (t[pt.raw[j]] || 0) + 1; }
      var chi = 0; L.forEach(function (l) { var tot = pt.counts[l]; T.forEach(function (t, g) { var e = tot * N[g] / n, o = t[l] || 0; if (e) chi += (o - e) * (o - e) / e; }); });
      var V = Math.sqrt(chi / (n * Math.max(1, Math.min(L.length - 1, k - 1))));
      return { name: pt.name, type: 'cat', levels: L, counts: T, N: N, all: pt.counts, n: n, V: V, F: V };
    });
  }
  function importanceOf(P) { var mx = 0; P.forEach(function (q) { q.imp = q.type === 'num' ? Math.sqrt(q.F) : q.V * 10; mx = Math.max(mx, q.imp); }); P.forEach(function (q) { q.imp = mx ? q.imp / mx : 0; }); return P.slice().sort(function (a, b) { return b.imp - a.imp; }); }

  // ---------- charts ----------
  function donut(sizes, labels, center, sub) {
    var tot = sizes.reduce(function (a, b) { return a + b; }, 0), R = 118, r0 = 74, cx = 170, cy = 150, a0 = -Math.PI / 2, out = '', lab = '';
    sizes.forEach(function (s, g) {
      var a1 = a0 + 2 * Math.PI * s / tot, gap = sizes.length > 1 ? 0.012 : 0, A = a0 + gap, B = a1 - gap, big = B - A > Math.PI ? 1 : 0;
      var p = function (a, rr) { return (cx + rr * Math.cos(a)).toFixed(2) + ' ' + (cy + rr * Math.sin(a)).toFixed(2); };
      out += sizes.length === 1 ? '<circle cx="' + cx + '" cy="' + cy + '" r="' + (R + r0) / 2 + '" fill="none" stroke="' + PAL[0] + '" stroke-width="' + (R - r0) + '"/>' : '<path d="M' + p(A, R) + 'A' + R + ' ' + R + ' 0 ' + big + ' 1 ' + p(B, R) + 'L' + p(B, r0) + 'A' + r0 + ' ' + r0 + ' 0 ' + big + ' 0 ' + p(A, r0) + 'Z" fill="' + PAL[g % 8] + '"><title>' + esc(labels[g]) + ': ' + s + ' (' + pct(s / tot) + ')</title></path>';
      var m = (a0 + a1) / 2; if (s / tot >= 0.05) lab += '<text x="' + (cx + (R + 20) * Math.cos(m)).toFixed(1) + '" y="' + (cy + (R + 20) * Math.sin(m) + 4 + (Math.sin(m) < -0.3 ? -16 : 0)).toFixed(1) + '" text-anchor="' + (Math.cos(m) > 0.2 ? 'start' : Math.cos(m) < -0.2 ? 'end' : 'middle') + '" class="dl">' + s.toLocaleString('en-US') + '</text>' + '<text x="' + (cx + (R + 20) * Math.cos(m)).toFixed(1) + '" y="' + (cy + (R + 20) * Math.sin(m) + 20 + (Math.sin(m) < -0.3 ? -16 : 0)).toFixed(1) + '" text-anchor="' + (Math.cos(m) > 0.2 ? 'start' : Math.cos(m) < -0.2 ? 'end' : 'middle') + '" class="dlp">' + pct(s / tot, 0) + '</text>';
      a0 = a1;
    });
    return '<svg class="c4-donut" viewBox="0 0 340 320" role="img" aria-label="Cluster sizes">' + out + lab + '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" class="big">' + esc(center) + '</text><text x="' + cx + '" y="' + (cy + 18) + '" text-anchor="middle" class="sm">' + esc(sub) + '</text></svg>' +
      '<ul class="c4-key">' + sizes.map(function (s, g) { return '<li><i style="background:' + PAL[g % 8] + '"></i><b>' + esc(labels[g]) + '</b></li>'; }).join('') + '</ul>';
  }
  function quality(s) { // SPSS cluster quality: silhouette measure of cohesion and separation
    var x = function (v) { return (100 * (v + 1) / 2).toFixed(2); }, lab = s < 0.25 ? 'Poor' : s < 0.5 ? 'Fair' : 'Good';
    var v = Math.max(-1, Math.min(1, s));
    return '<div class="c4-q"><div class="c4-qv" style="left:' + x(v) + '%"><b>' + f2(s) + '</b> ' + lab + '</div><div class="c4-qb"><span style="left:0;width:' + x(0.25) + '%">Poor</span><span style="left:' + x(0.25) + '%;width:' + (x(0.5) - x(0.25)) + '%">Fair</span><span style="left:' + x(0.5) + '%;width:' + (100 - x(0.5)) + '%">Good</span><i style="left:' + x(v) + '%"></i></div>' +
      '<div class="c4-qx">' + [[-1, '−1'], [0, '0'], [0.25, '0.25'], [0.5, '0.5'], [1, '1']].map(function (t) { return '<span style="left:' + x(t[0]) + '%">' + t[1] + '</span>'; }).join('') + '</div></div>';
  }
  function heat(P, k, names) { // cluster comparison table: mean (numbers) or most frequent level (categories), shaded by difference to all rows
    var h = '<div class="citw"><table class="c4-heat"><thead><tr><th>Feature · importance</th>' + names.map(function (nm, g) { return '<th><i style="background:' + PAL[g % 8] + '"></i>' + esc(nm) + '</th>'; }).join('') + '<th>All rows</th></tr></thead><tbody>';
    P.forEach(function (q) {
      h += '<tr><th><b>' + esc(q.name) + '</b><span class="c4-imp"><i style="width:' + (100 * q.imp).toFixed(0) + '%"></i></span></th>';
      if (q.type === 'num') {
        q.means.forEach(function (m) { var z = (m - q.mean) / q.sd, a = Math.min(1, Math.abs(z) / 1.5); h += '<td style="background:' + (z >= 0 ? 'rgba(38,137,13,' : 'rgba(0,0,0,') + (0.06 + 0.7 * a).toFixed(2) + ');color:' + (a > 0.6 ? '#fff' : '#000') + '"><b>' + f2(m, Math.abs(m) < 10 ? 2 : 1) + '</b></td>'; });
        h += '<td class="all"><b>' + f2(q.mean, Math.abs(q.mean) < 10 ? 2 : 1) + '</b></td>';
      } else {
        q.counts.forEach(function (t, g) { var lv = Object.keys(t).sort(function (a, b) { return t[b] - t[a]; })[0], sh = t[lv] / q.N[g], base = q.all[lv] / q.n, a = Math.min(1, Math.max(0, sh - base) * 2.2); h += '<td style="background:rgba(38,137,13,' + (0.06 + 0.7 * a).toFixed(2) + ');color:' + (a > 0.6 ? '#fff' : '#000') + '"><b>' + esc(lv) + '</b><small>' + pct(sh, 0) + ' of cluster</small></td>'; });
        var top = Object.keys(q.all).sort(function (a, b) { return q.all[b] - q.all[a]; })[0]; h += '<td class="all"><b>' + esc(top) + '</b><small>' + pct(q.all[top] / q.n, 0) + '</small></td>';
      }
      h += '</tr>';
    });
    return h + '</tbody></table></div>';
  }
  function boxes(q, names) { // one numerical feature: a box plot per cluster (cluster comparison view)
    var all = [].concat.apply([], q.vals), lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), d = hi - lo || 1, W = 460, rowH = 30, L = 110, w = W - L - 20, H = q.vals.length * rowH + 34;
    function X(v) { return (L + (v - lo) / d * w).toFixed(1); }
    function qt(a, p) { if (!a.length) return NaN; var i = (a.length - 1) * p, l = Math.floor(i), u = Math.ceil(i); return a[l] + (a[u] - a[l]) * (i - l); }
    var s = '<svg class="c4-box" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(q.name) + ' by cluster">';
    q.vals.forEach(function (v, g) {
      var a = v.slice().sort(function (x, y) { return x - y; }), y = 10 + g * rowH, q1 = qt(a, 0.25), q2 = qt(a, 0.5), q3 = qt(a, 0.75), iq = q3 - q1, wl = Math.max(a[0], q1 - 1.5 * iq), wh = Math.min(a[a.length - 1], q3 + 1.5 * iq);
      if (!a.length) return;
      s += '<text x="' + (L - 10) + '" y="' + (y + 15) + '" text-anchor="end">' + esc(names[g]) + '</text><line x1="' + X(wl) + '" x2="' + X(wh) + '" y1="' + (y + 11) + '" y2="' + (y + 11) + '" stroke="#000"/><rect x="' + X(q1) + '" y="' + (y + 2) + '" width="' + Math.max(1, X(q3) - X(q1)) + '" height="18" fill="' + PAL[g % 8] + '" stroke="#000"/><line x1="' + X(q2) + '" x2="' + X(q2) + '" y1="' + (y + 2) + '" y2="' + (y + 20) + '" stroke="#000" stroke-width="2.5"/>';
    });
    var ym = 10 + q.vals.length * rowH;
    s += '<line x1="' + X(q.mean) + '" x2="' + X(q.mean) + '" y1="6" y2="' + ym + '" stroke="#000" stroke-dasharray="3 3"/>';
    [lo, (lo + hi) / 2, hi].forEach(function (v) { s += '<text x="' + X(v) + '" y="' + (ym + 16) + '" text-anchor="middle">' + f2(v, Math.abs(v) < 10 ? 1 : 0) + '</text>'; });
    return s + '</svg>';
  }
  function scatter(xs, ys, col, opt) { // opt: {xl, yl, R (radius fn), stroke fn, centers}
    var W = 520, H = 380, L = 62, T = 14, w = W - L - 18, h = H - T - 48;
    var ok = []; for (var i = 0; i < xs.length; i++) if (!isNaN(xs[i]) && !isNaN(ys[i])) ok.push(i);
    var xa = ok.map(function (i) { return xs[i]; }), ya = ok.map(function (i) { return ys[i]; }), x0 = Math.min.apply(null, xa), x1 = Math.max.apply(null, xa), y0 = Math.min.apply(null, ya), y1 = Math.max.apply(null, ya), dx = x1 - x0 || 1, dy = y1 - y0 || 1;
    function X(v) { return (L + (v - x0) / dx * w).toFixed(1); } function Y(v) { return (T + h - (v - y0) / dy * h).toFixed(1); }
    var g = ''; for (var q = 0; q <= 4; q++) { var vx = x0 + dx * q / 4, vy = y0 + dy * q / 4; g += '<line x1="' + L + '" x2="' + (L + w) + '" y1="' + Y(vy) + '" y2="' + Y(vy) + '" stroke="#EDEDED"/><text x="' + (L - 6) + '" y="' + (+Y(vy) + 4) + '" text-anchor="end">' + f2(vy, Math.abs(vy) < 10 ? 1 : 0) + '</text><text x="' + X(vx) + '" y="' + (T + h + 16) + '" text-anchor="middle">' + f2(vx, Math.abs(vx) < 10 ? 1 : 0) + '</text>'; }
    if (ok.length > 4000) { var r = rng(9), keep = {}; while (Object.keys(keep).length < 4000) keep[ok[Math.floor(r() * ok.length)]] = 1; ok = ok.filter(function (i) { return keep[i] || (opt.always && opt.always(i)); }); }
    ok.sort(function (a, b) { return (opt.z ? opt.z(a) : 0) - (opt.z ? opt.z(b) : 0); });
    var pts = ok.map(function (i) { var R = opt.R ? opt.R(i) : 4; return '<circle cx="' + X(xs[i]) + '" cy="' + Y(ys[i]) + '" r="' + R + '" fill="' + col(i) + '" fill-opacity="' + (opt.op ? opt.op(i) : 0.75) + '"' + (opt.stroke ? ' stroke="' + opt.stroke(i) + '" stroke-width="1.5"' : ' stroke="#fff" stroke-width="0.8"') + '>' + (opt.tip ? '<title>' + esc(opt.tip(i)) + '</title>' : '') + '</circle>'; }).join('');
    var cen = (opt.centers || []).map(function (c, gi) { return '<g><circle cx="' + X(c[0]) + '" cy="' + Y(c[1]) + '" r="11" fill="#fff" stroke="#000" stroke-width="2.5"/><text x="' + X(c[0]) + '" y="' + (+Y(c[1]) + 4.5) + '" text-anchor="middle" class="cn">' + (gi + 1) + '</text></g>'; }).join('');
    return '<svg class="dl-roc c4-sc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Scatter plot">' + g + pts + cen + '<text x="' + (L + w / 2) + '" y="' + (H - 6) + '" text-anchor="middle" class="ax">' + esc(opt.xl) + '</text><text transform="translate(14 ' + (T + h / 2) + ') rotate(-90)" text-anchor="middle" class="ax">' + esc(opt.yl) + '</text></svg>';
  }
  function lineChart(xs, series, opt) { // series: [{name, ys, color, dash}] · opt: {mark: x, yl}
    var W = 520, H = 260, L = 62, T = 14, w = W - L - 18, h = H - T - 46, all = [];
    series.forEach(function (s) { s.ys.forEach(function (v) { if (!isNaN(v)) all.push(v); }); });
    var y0 = Math.min.apply(null, all), y1 = Math.max.apply(null, all), dy = y1 - y0 || 1, x0 = xs[0], x1 = xs[xs.length - 1], dx = x1 - x0 || 1;
    function X(v) { return (L + (v - x0) / dx * w).toFixed(1); } function Y(v) { return (T + h - (v - y0) / dy * h).toFixed(1); }
    var g = ''; for (var q = 0; q <= 4; q++) { var vy = y0 + dy * q / 4; g += '<line x1="' + L + '" x2="' + (L + w) + '" y1="' + Y(vy) + '" y2="' + Y(vy) + '" stroke="#EDEDED"/><text x="' + (L - 6) + '" y="' + (+Y(vy) + 4) + '" text-anchor="end">' + f2(vy, Math.abs(vy) < 10 ? 2 : 0) + '</text>'; }
    xs.forEach(function (x) { g += '<text x="' + X(x) + '" y="' + (T + h + 16) + '" text-anchor="middle">' + x + '</text>'; });
    var mk = opt.mark != null ? '<line x1="' + X(opt.mark) + '" x2="' + X(opt.mark) + '" y1="' + T + '" y2="' + (T + h) + '" stroke="' + DG + '" stroke-width="6" stroke-opacity=".35"/>' : '';
    var ls = series.map(function (s) { return '<path d="' + s.ys.map(function (v, i) { return isNaN(v) ? '' : (i && !isNaN(s.ys[i - 1]) ? 'L' : 'M') + X(xs[i]) + ' ' + Y(v); }).join('') + '" fill="none" stroke="' + s.color + '" stroke-width="2.5"' + (s.dash ? ' stroke-dasharray="6 4"' : '') + '/>' + s.ys.map(function (v, i) { return isNaN(v) ? '' : '<circle cx="' + X(xs[i]) + '" cy="' + Y(v) + '" r="' + (xs[i] === opt.mark ? 6 : 3.5) + '" fill="' + (xs[i] === opt.mark ? DG : '#fff') + '" stroke="' + s.color + '" stroke-width="2"/>'; }).join(''); }).join('');
    return '<svg class="dl-roc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(opt.yl) + '">' + g + mk + ls + '<text x="' + (L + w / 2) + '" y="' + (H - 4) + '" text-anchor="middle" class="ax">' + esc(opt.xl || 'Number of clusters (k)') + '</text><text transform="translate(14 ' + (T + h / 2) + ') rotate(-90)" text-anchor="middle" class="ax">' + esc(opt.yl) + '</text></svg>';
  }

  // ---------- Cluster analysis panel ----------
  var C = { algo: 'kmeans', feats: {}, featsFor: '', k: 4, W: 6, H: 5, epochs: 30, seed: 42, method: 'top', top: 1.5, cut: 3, last: null, viz: null, label: null, sx: null, sy: null };
  var ALGOS = [
    ['kmeans', 'K-Means', 'you choose k · each row joins the nearest centre'],
    ['twostep', 'TwoStep', 'k chosen automatically · pre-clusters, then merging (BIC)'],
    ['kohonen', 'Kohonen', 'self-organizing map · similar rows land on nearby cells'],
    ['anomaly', 'Anomaly detection', 'rows far from their peer group · anomaly index']
  ];
  function feats() { return Object.keys(C.feats).filter(function (k) { return C.feats[k]; }); }
  function resetFeats() {
    var T = table(), cs = cols(), key = T.name + '|' + T.head.join('|') + '|' + C.algo;
    if (C.featsFor === key) return;
    var old = C.feats; C.feats = {};
    cs.forEach(function (c) { C.feats[c.name] = c.name in old ? old[c.name] : usable(c) && (c.numeric || C.algo === 'kohonen' || (C.algo === 'anomaly' && c.k <= 12)); });
    if (C.algo === 'kohonen') { var lab = cs.filter(function (c) { return /class|type|species|label/i.test(c.name); })[0]; if (lab) C.feats[lab.name] = false; }
    C.featsFor = key;
  }
  function renderCl() {
    var box = $('x4clwork'); if (!box || !site()) return; resetFeats();
    var cs = cols(), a = C.algo;
    var h = '<p class="dpk">CLUSTER ANALYSIS · ALGORITHM</p><div class="c4-seg" role="tablist">' + ALGOS.map(function (x) { return '<button type="button" role="tab" aria-selected="' + (a === x[0]) + '" data-cl="' + x[0] + '" class="' + (a === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join('') + '</div>';
    h += sampleRow(a);
    h += '<div class="ml-two c4-set"><div><div class="dph"><p class="dpk">FEATURES</p><div class="dpa"><button type="button" class="lnk" data-cf="all">Select all</button><button type="button" class="lnk" data-cf="none">Clear</button></div></div><div class="chks c4-f">' +
      cs.map(function (c) { return '<label><input type="checkbox" data-cfe="' + esc(c.name) + '"' + (C.feats[c.name] ? ' checked' : '') + '><span>' + esc(c.name) + '</span>' + (c.id ? '<em>id</em>' : c.constant ? '<em>constant</em>' : c.numeric ? '' : '<em>cat</em>') + '</label>'; }).join('') + '</div>' +
      '</div><div class="ml-opt">' + (a === 'kohonen' ? '<button type="button" class="btn ghostb c4-optb" data-c4="kopt" aria-expanded="' + !!C.kopt + '">Options ' + (C.kopt ? '▴' : '▾') + '</button>' : '') + '<div' + (a === 'kohonen' && !C.kopt ? ' hidden' : '') + '><p class="dpk">OPTIONS · ' + ALGOS.filter(function (x) { return x[0] === a; })[0][1].toUpperCase() + '</p><div class="ml-prm">';
    if (a === 'kmeans') h += '<label><span>Number of clusters (k)</span><input type="number" data-co="k" min="2" max="8" step="1" value="' + C.k + '"></label>';
    if (a === 'kohonen') h += '<label><span>Map width (columns)</span><input type="number" data-co="W" min="2" max="12" step="1" value="' + C.W + '"></label><label><span>Map height (rows)</span><input type="number" data-co="H" min="2" max="12" step="1" value="' + C.H + '"></label><label><span>Training passes (epochs)</span><input type="number" data-co="epochs" min="5" max="200" step="5" value="' + C.epochs + '"></label>';
    if (a === 'anomaly') h += '<label><span>Flag the rows</span><select data-co="method"><option value="top"' + (C.method === 'top' ? ' selected' : '') + '>with the highest anomaly index (top %)</option><option value="cut"' + (C.method === 'cut' ? ' selected' : '') + '>with anomaly index ≥ a cutoff</option></select></label>' + (C.method === 'top' ? '<label><span>Top % of rows</span><input type="number" data-co="top" min="0.1" max="20" step="0.1" value="' + C.top + '"></label>' : '<label><span>Anomaly index cutoff</span><input type="number" data-co="cut" min="1" max="20" step="0.1" value="' + C.cut + '"></label>');
    h += '<label><span>Seed</span><input type="number" data-co="seed" min="0" step="1" value="' + C.seed + '"></label></div>';
    if (a === 'anomaly') h += '<p class="muted ml-hint">Peer groups are found with TwoStep. A row’s group deviation index is its squared distance to its group centre; the anomaly index divides it by the group average, so 1 = typical and 5 = five times as far as a typical member.</p>';
    h += '</div></div></div><div class="dpfoot"><p id="x4clmsg" class="err" role="alert"></p><button id="x4clgo" type="button" class="btn" style="margin-left:auto">Run ' + ALGOS.filter(function (x) { return x[0] === a; })[0][1] + ' →</button></div>';
    box.innerHTML = h;
  }
  function names(k, pre) { var o = []; for (var g = 0; g < k; g++) o.push((pre || 'Cluster ') + (g + 1)); return o; }
  function addCols(spec, label) { // spec: [{name, vals}]
    var T = table(), head = T.head.slice(), J = spec.map(function (s) { var j = head.indexOf(s.name); if (j < 0) { head.push(s.name); j = head.length - 1; } return j; });
    var rows = T.rows.map(function (r, i) { var o = r.slice(); while (o.length < head.length) o.push(''); spec.forEach(function (s, q) { o[J[q]] = s.vals[i]; }); return o; });
    site().replace([head].concat(rows), T.name, { tool: 'Clustering', label: label, features: spec.map(function (s) { return s.name; }) });
  }
  function runCl() {
    var msg = $('x4clmsg'), F = feats(); msg.textContent = '';
    if (!F.length) { msg.textContent = 'Choose at least one feature.'; return; }
    if (table().rows.length < 10) { msg.textContent = 'Not enough rows.'; return; }
    var go = $('x4clgo'); go.disabled = true; go.textContent = 'Running…';
    later(function () {
      try {
        var M = matrix(F), t0 = performance.now(), a = C.algo, R;
        if (a === 'kmeans') { var k = Math.max(2, Math.min(8, C.k | 0)); R = relabel(kmeans(M, k, C.seed, 6)); R.algo = 'kmeans'; }
        else if (a === 'twostep') { var ts = twostep(M, C.seed, 8); R = relabel({ k: ts.k, lab: ts.lab, C: ts.C }); R.table = ts.table; R.pre = ts.pre; R.algo = 'twostep'; }
        else if (a === 'kohonen') { R = som(M, Math.max(2, Math.min(12, C.W | 0)), Math.max(2, Math.min(12, C.H | 0)), Math.max(5, Math.min(200, C.epochs | 0)), C.seed); R.algo = 'kohonen'; }
        else { R = anomaly(M, C.seed); R.algo = 'anomaly'; }
        R.M = M; R.F = F; R.ms = Math.round(performance.now() - t0); C.last = R;
        if (a === 'kmeans' || a === 'twostep') {
          R.sil = silhouette(M, R.lab, R.k, C.seed);
          var cn = a === 'kmeans' ? '$KM-K-Means' : '$T-TwoStep', T = table();
          var cen = R.C, p = M.p, dist = Array.from(R.lab, function (c, i) { return Math.round(Math.sqrt(d2(M.X, p, i, cen, c)) * 1000) / 1000; });
          var spec = [{ name: cn, vals: Array.from(R.lab, function (c) { return 'cluster-' + (c + 1); }) }];
          if (a === 'kmeans') spec.push({ name: '$KMD-K-Means', vals: dist });
          addCols(spec, (a === 'kmeans' ? 'K-Means (k = ' + R.k + ')' : 'TwoStep (' + R.k + ' clusters)') + ' → ' + spec.map(function (s) { return s.name; }).join(', '));
          R.cols = spec.map(function (s) { return s.name; });
          clusterOut(R);
        } else if (a === 'kohonen') {
          var sp = [{ name: '$KX-Kohonen', vals: Array.from(R.lab, function (u) { return u % R.W; }) }, { name: '$KY-Kohonen', vals: Array.from(R.lab, function (u) { return Math.floor(u / R.W); }) }, { name: '$KXY-Kohonen', vals: Array.from(R.lab, function (u) { return 'X' + (u % R.W) + '-Y' + Math.floor(u / R.W); }) }];
          addCols(sp, 'Kohonen map ' + R.W + ' × ' + R.H + ' → $KX, $KY, $KXY'); R.cols = sp.map(function (s) { return s.name; });
          var cs = cols(); if (!C.viz || !cs.some(function (c) { return c.name === C.viz; })) { var cand = cs.filter(function (c) { return !c.id && !c.numeric && c.k >= 3 && c.k <= 10 && F.indexOf(c.name) < 0; })[0]; C.viz = cand ? cand.name : F[0]; }
          if (!C.label || !cs.some(function (c) { return c.name === C.label; })) { var lb = cs.filter(function (c) { return !c.numeric && c.k >= 0.9 * table().rows.length; })[0]; C.label = lb ? lb.name : ''; }
          kohOut(R);
        } else {
          var n = M.n, flag = new Uint8Array(n), ord = Array.from(R.idx).map(function (v, i) { return i; }).sort(function (x, y) { return R.idx[y] - R.idx[x]; });
          if (C.method === 'top') { var m = Math.max(1, Math.round(n * Math.max(0.1, Math.min(20, +C.top)) / 100)); ord.slice(0, m).forEach(function (i) { flag[i] = 1; }); }
          else { for (var i = 0; i < n; i++) if (R.idx[i] >= +C.cut) flag[i] = 1; }
          R.flag = flag; R.ord = ord;
          var reason = function (i, r) { var c = R.contrib[i], o = c.map(function (v, k2) { return k2; }).sort(function (x, y) { return c[y] - c[x]; }); return o[r]; };
          R.reason = reason;
          var spa = [{ name: '$O-Anomaly', vals: Array.from(flag, function (f) { return f ? 'T' : 'F'; }) }, { name: '$O-AnomalyIndex', vals: Array.from(R.idx, function (v) { return Math.round(v * 1000) / 1000; }) }, { name: '$O-PeerGroup', vals: Array.from(R.lab, function (c) { return 'peer-' + (c + 1); }) },
            { name: '$O-Field-1', vals: Array.from(R.idx, function (v, i2) { return F.length ? M.parts[reason(i2, 0)].name : ''; }) }, { name: '$O-FieldImpact-1', vals: Array.from(R.idx, function (v, i2) { var c = R.contrib[i2], s = c.reduce(function (x, y) { return x + y; }, 0); return s ? Math.round(c[reason(i2, 0)] / s * 1000) / 1000 : 0; }) },
            { name: '$O-Field-2', vals: Array.from(R.idx, function (v, i2) { return M.parts.length > 1 ? M.parts[reason(i2, 1)].name : ''; }) }];
          addCols(spa, 'Anomaly detection (' + flag.reduce(function (x, y) { return x + y; }, 0) + ' anomalies) → $O-Anomaly, $O-AnomalyIndex, $O-PeerGroup, $O-Field-1 …'); R.cols = spa.map(function (s) { return s.name; });
          anOut(R);
        }
      } catch (e) { msg.textContent = 'Could not run: ' + e.message; }
      go = $('x4clgo'); if (go) { go.disabled = false; go.textContent = 'Run ' + ALGOS.filter(function (x) { return x[0] === C.algo; })[0][1] + ' →'; }
    });
  }
  function newCols(R) { return '<p class="ml-new">✓ Added to the data: ' + R.cols.map(function (c) { return '<code>' + esc(c) + '</code>'; }).join(' ') + '<span class="muted"> · open the data to see them on every row</span></p>'; }
  function numParts(R) { return R.M.parts.filter(function (pt) { return pt.type === 'num'; }); }
  function domPanes(o, key) { // every result panel becomes a button; at most 2 open at once, opening a 3rd closes the oldest
    var secs = Array.prototype.slice.call(o.querySelectorAll('section.dl-p')).filter(function (x) { return x.querySelector('.dl-pt'); });
    if (secs.length < 2) return;
    var titles = secs.map(function (x) { return x.querySelector('.dl-pt').textContent; });
    C.open = C.open || {}; var keep = (C.open[key] || []).filter(function (t) { return titles.indexOf(t) >= 0; });
    C.open[key] = keep.length ? keep : titles.slice(0, 2);
    var bar = document.createElement('div'); bar.className = 'c4-pbar'; bar.setAttribute('data-pkey', key);
    bar.innerHTML = titles.map(function (t) { return '<button type="button" data-pt="' + esc(t) + '">' + esc(t) + '</button>'; }).join('');
    var grid = document.createElement('div'); grid.className = 'c4-pg';
    var first = secs[0], anchor = first.parentNode.classList.contains('dl-g2') ? first.parentNode : first;
    anchor.parentNode.insertBefore(bar, anchor); anchor.parentNode.insertBefore(grid, anchor);
    secs.forEach(function (x) { x.classList.remove('dl-pi'); x.setAttribute('data-ps', x.querySelector('.dl-pt').textContent); grid.appendChild(x); });
    Array.prototype.slice.call(o.querySelectorAll('.dl-g2')).forEach(function (g) { if (!g.children.length) g.remove(); });
    showPanes(o, key);
  }
  function showPanes(o, key) {
    var open = C.open[key], bar = o.querySelector('.c4-pbar'), grid = o.querySelector('.c4-pg'); if (!bar) return;
    bar.querySelectorAll('[data-pt]').forEach(function (b) { var on = open.indexOf(b.getAttribute('data-pt')) >= 0; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    var n = 0; grid.querySelectorAll('[data-ps]').forEach(function (x) { var on = open.indexOf(x.getAttribute('data-ps')) >= 0; x.hidden = !on; if (on) n++; });
    grid.classList.toggle('one', n < 2);
  }
  function clusterOut(R) {
    var M = R.M, k = R.k, nm = names(k), P = importanceOf(profiles(M, R.lab, k)), q = R.sil.avg, small = Math.min.apply(null, R.sizes), big = Math.max.apply(null, R.sizes);
    var h = '<div class="dl"><div class="dl-hd"><div><p class="dl-ey">' + (R.algo === 'kmeans' ? 'K-Means' : 'TwoStep') + ' · cluster analysis<i></i></p><h3>' + k + ' clusters · ' + M.n.toLocaleString('en-US') + ' rows · ' + R.F.length + ' features</h3><p class="dl-sub">' + (R.algo === 'kmeans' ? 'k = ' + k + ' chosen by you · best of 6 k-means++ starts' : 'k = ' + k + ' chosen automatically from ' + R.pre + ' pre-clusters') + ' · ' + R.ms + ' ms</p></div>' +
      '<div class="dl-hk"><p>Cluster quality</p><b>' + f2(q) + '</b><span>silhouette · ' + (q < 0.25 ? 'Poor' : q < 0.5 ? 'Fair' : 'Good') + '</span></div><div class="dl-hk"><p>Size ratio</p><b>' + f2(big / small, 1) + '</b><span>largest ' + big + ' ÷ smallest ' + small + '</span></div></div>';
    h += '<div class="dl-g2"><section class="dl-p"><p class="dl-pt">Cluster sizes</p><div class="c4-dn">' + donut(R.sizes, nm, String(M.n.toLocaleString('en-US')), 'rows') + '</div></section><section class="dl-p"><p class="dl-pt">Cluster quality</p>' + quality(q) + '</section></div>';
    h += '<section class="dl-p dl-pi"><p class="dl-pt">Profiles</p>' + heat(P, k, nm) + '</section>';
    var NP = numParts(R), Pn = P.filter(function (x) { return x.type === 'num'; }).slice(0, 4), Pall = P.filter(function (x) { return x.type === 'num'; }), panes = [];
    C.bxP = Pall; C.bxN = nm;
    if (Pall.length) {
      if (!C.bx || !Pall.some(function (x) { return x.name === C.bx; })) C.bx = Pall[0].name;
      panes.push(['box', 'Box plot', '<div class="c4-bxh"><label>Feature <select data-bx>' + Pall.map(function (x) { return '<option' + (x.name === C.bx ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('') + '</select></label></div><div id="x4clbx">' + boxes(Pall.filter(function (x) { return x.name === C.bx; })[0], nm) + '</div>']);
    }
    if (NP.length) {
      if (!C.sx || !NP.some(function (p) { return p.name === C.sx; })) C.sx = Pn[0] ? Pn[0].name : NP[0].name;
      if (!C.sy || !NP.some(function (p) { return p.name === C.sy; }) || C.sy === C.sx) C.sy = (Pn[1] || NP[1] || NP[0]).name;
      panes.push(['sc', 'Scatter plot', '<div class="c4-axs"><label>X <select data-sx>' + NP.map(function (p) { return '<option' + (p.name === C.sx ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label><label>Y <select data-sy>' + NP.map(function (p) { return '<option' + (p.name === C.sy ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label></div><div id="x4clsc" class="c4-pane-w">' + clScatter(R, nm) + '</div>']);
    }
    if (R.algo === 'kmeans' && NP.length) panes.push(['k', 'Elbow & silhouette', '<div id="x4elbow" class="c4-pane-w"><button type="button" class="btn ghostb" data-cl-elbow>Compare k = 2 … 8 →</button></div>']);
    if (R.algo === 'twostep') panes.push(['k', 'Auto-clustering (BIC)', autoTable(R)]);
    panes.push(['imp', 'Feature importance', P.map(function (x) { return '<div class="ml-ib"><span>' + esc(x.name) + '</span><i style="width:' + (100 * x.imp).toFixed(1) + '%;background:#000"></i><em>' + x.imp.toFixed(2) + '</em></div>'; }).join('')]);
    h += panes.map(function (p) { return '<section class="dl-p dl-pi"><p class="dl-pt">' + p[1] + '</p>' + p[2] + '</section>'; }).join('');
    h += '<div class="c4-act">' + newCols(R) + '<div class="dup-act"><button type="button" class="btn" data-c4="open">Open data with the clusters ↗</button></div></div></div>';
    var o = $('x4clout'); o.innerHTML = h; o.hidden = false; domPanes(o, 'cl'); setTimeout(function () { o.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
  }
  function clScatter(R, nm) {
    var M = R.M, px = M.parts.filter(function (p) { return p.name === C.sx; })[0], py = M.parts.filter(function (p) { return p.name === C.sy; })[0];
    var cx = names(R.k).map(function (x, g) { var sx = 0, sy = 0, c = 0; for (var i = 0; i < M.n; i++) if (R.lab[i] === g && !isNaN(px.raw[i]) && !isNaN(py.raw[i])) { sx += px.raw[i]; sy += py.raw[i]; c++; } return [sx / (c || 1), sy / (c || 1)]; });
    return scatter(px.raw, py.raw, function (i) { return PAL[R.lab[i] % 8]; }, { xl: C.sx, yl: C.sy, centers: cx, tip: function (i) { return nm[R.lab[i]] + ' · ' + C.sx + ' ' + px.raw[i] + ' · ' + C.sy + ' ' + py.raw[i]; } }) + '<p class="dl-leg">' + nm.map(function (x, g) { return '<span><i style="background:' + PAL[g] + ';height:10px;width:10px;border-radius:50%"></i>' + x + '</span>'; }).join('') + '</p>';
  }
  function autoTable(R) {
    var rows = R.table.filter(function (r) { return r.k <= 10; });
    return lineChart(rows.map(function (r) { return r.k; }), [{ name: 'ratio', ys: rows.map(function (r) { return r.ratio; }), color: '#000' }], { mark: R.k, yl: 'Ratio of distance changes' }) +
      '<div class="citw"><table class="citbl c4-auto-t"><thead><tr><th>Clusters</th><th>BIC</th><th>BIC change</th><th>Ratio of BIC changes</th><th>Ratio of distance measures</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr class="' + (r.k === R.k ? 'best' : '') + '"><td><b>' + r.k + '</b>' + (r.k === R.k ? ' <span class="ml-badge">chosen</span>' : '') + '</td><td>' + f2(r.bic, 1) + '</td><td>' + (isNaN(r.dBic) ? '' : f2(r.dBic, 1)) + '</td><td>' + (isNaN(r.rBic) ? '' : f2(r.rBic, 3)) + '</td><td>' + (isNaN(r.ratio) ? '' : f2(r.ratio, 3)) + '</td></tr>'; }).join('') + '</tbody></table></div><p class="muted ml-hint">The chosen number of clusters has the largest ratio of distance changes: merging one step further would join two clusters that are much further apart than any merge before.</p>';
  }
  function elbow() {
    var R = C.last; if (!R || R.algo !== 'kmeans') return; var box = $('x4elbow'); box.innerHTML = '<p class="muted">Running K-Means for k = 2 … 8…</p>';
    var ks = [2, 3, 4, 5, 6, 7, 8], w = [], s = [], q = 0;
    (function next() {
      if (q >= ks.length) { box.innerHTML = lineChart(ks, [{ name: 'WCSS', ys: w, color: '#000' }], { mark: R.k, yl: 'Within-cluster sum of squares' }) + lineChart(ks, [{ name: 'Silhouette', ys: s, color: DGD }], { mark: R.k, yl: 'Silhouette' }) + '<p class="muted ml-hint">Your k = ' + R.k + ' is highlighted. Best silhouette: k = ' + ks[s.indexOf(Math.max.apply(null, s))] + '.</p>'; return; }
      later(function () { var r = kmeans(R.M, ks[q], C.seed, 3); w.push(r.inertia); s.push(silhouette(R.M, r.lab, ks[q], C.seed, 600).avg); q++; next(); });
    })();
  }
  function kohOut(R) {
    var cs = cols().filter(function (c) { return !c.id || c.name === C.label; });
    var h = '<div class="dl"><div class="dl-hd"><div><p class="dl-ey">Kohonen · self-organizing map<i></i></p><h3>' + R.W + ' × ' + R.H + ' map · ' + R.M.n.toLocaleString('en-US') + ' rows · ' + R.F.length + ' features</h3><p class="dl-sub">Neighbouring cells hold similar rows · ' + R.ms + ' ms</p></div>' +
      '<div class="dl-hk"><p>Cells used</p><b>' + new Set(Array.from(R.lab)).size + ' / ' + R.W * R.H + '</b><span>cells with at least one row</span></div><div class="dl-hk"><p>Quantization error</p><b>' + f2(R.qe) + '</b><span>mean distance of a row to its cell</span></div></div>';
    h += '<section class="dl-p dl-pi"><p class="dl-pt">Visualize the map by a feature</p><div class="c4-axs"><label>Colour the dots by <select data-kviz><option value="__u"' + (C.viz === '__u' ? ' selected' : '') + '>(U-matrix: distance to neighbouring cells)</option><option value="__n"' + (C.viz === '__n' ? ' selected' : '') + '>(number of rows)</option>' + cs.filter(function (c) { return c.name.charAt(0) !== '$'; }).map(function (c) { return '<option' + (c.name === C.viz ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label><label>Names next to dots <select data-klab><option value="">(no names)</option>' + cs.filter(function (c) { return !c.numeric; }).map(function (c) { return '<option' + (c.name === C.label ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label></div><div id="x4kmap">' + kmap(R) + '</div></section>';
    h += '<div class="c4-act">' + newCols(R) + '<div class="dup-act"><button type="button" class="btn" data-c4="open">Open data with the map position ↗</button></div></div></div>';
    var o = $('x4clout'); o.innerHTML = h; o.hidden = false; setTimeout(function () { o.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
  }
  function kmap(R) {
    var T = table(), W = R.W, H = R.H, U = W * H, j = T.head.indexOf(C.viz), jl = C.label ? T.head.indexOf(C.label) : -1;
    var cs = cols(), vc = cs.filter(function (c) { return c.name === C.viz; })[0], isNum = vc && vc.numeric, cell = [];
    for (var u = 0; u < U; u++) cell[u] = [];
    for (var i = 0; i < R.M.n; i++) cell[R.lab[i]].push(i);
    var levels = [], lo = Infinity, hi = -Infinity, umx = Math.max.apply(null, Array.from(R.um)), nmx = 0, lvi = {};
    if (j >= 0 && !isNum) { var tot = {}; T.rows.forEach(function (r) { var s2 = miss(r[j]) ? '(missing)' : String(r[j]).trim(); tot[s2] = (tot[s2] || 0) + 1; }); levels = Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a]; }).slice(0, 8); levels.forEach(function (l, q) { lvi[l] = q; }); }
    if (j >= 0 && isNum) T.rows.forEach(function (r) { var x = num(r[j]); if (!isNaN(x)) { lo = Math.min(lo, x); hi = Math.max(hi, x); } });
    for (u = 0; u < U; u++) nmx = Math.max(nmx, cell[u].length);
    var cw = Math.max(90, Math.min(160, Math.floor(940 / W))), ch = cw, L = 34, Tp = 8, B = 40, VW = L + W * cw + 8, VH = Tp + H * ch + B, big = R.M.n > 400;
    var rnd = (function (s) { return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; })(7 + (C.seed | 0));
    var colOf = function (r) {
      if (j < 0) return '#1A1A24';
      var v = T.rows[r][j];
      if (isNum) { var x = num(v); if (isNaN(x)) return '#BDBDBD'; var t = hi > lo ? (x - lo) / (hi - lo) : 0.5; return 'rgba(38,137,13,' + (0.18 + 0.82 * t).toFixed(2) + ')'; }
      var s2 = miss(v) ? '(missing)' : String(v).trim(); return s2 in lvi ? PAL[lvi[s2]] : '#9A9AA8';
    };
    var h = '<div class="c4-kw"><svg class="c4-ksvg" viewBox="0 0 ' + VW + ' ' + VH + '" style="max-width:' + VW + 'px" role="img" aria-label="Kohonen map, one dot per row">';
    for (var y = 0; y < H; y++) for (var x2 = 0; x2 < W; x2++) {
      var uu = y * W + x2, X = L + x2 * cw, Y = Tp + y * ch, fill = '#fff';
      if (C.viz === '__u') { var umn = Math.min.apply(null, Array.from(R.um)); fill = 'rgba(0,0,0,' + (0.02 + 0.38 * (umx > umn ? (R.um[uu] - umn) / (umx - umn) : 0)).toFixed(2) + ')'; }
      else if (C.viz === '__n') fill = cell[uu].length ? 'rgba(38,137,13,' + (0.04 + 0.3 * cell[uu].length / nmx).toFixed(2) + ')' : '#fff';
      h += '<rect x="' + X + '" y="' + Y + '" width="' + cw + '" height="' + ch + '" fill="' + fill + '" stroke="#DADAE2"><title>' + esc('X' + x2 + ' Y' + y + ' · ' + cell[uu].length + ' rows' + (C.viz === '__u' ? ' · U ' + f2(R.um[uu]) : '')) + '</title></rect>';
      var c = cell[uu], n = c.length;
      if (n) h += '<text x="' + (X + cw - 5) + '" y="' + (Y + 12) + '" text-anchor="end" font-size="10" fill="#9a9aa6">' + n + '</text>';
      if (!n) continue;
      if (jl >= 0 && j >= 0 && !isNum) c = c.slice().sort(function (a, b) { var sa = String(T.rows[a][j]).trim(), sb = String(T.rows[b][j]).trim(); return (lvi[sa] == null ? 99 : lvi[sa]) - (lvi[sb] == null ? 99 : lvi[sb]); });
      var named = jl >= 0 && n <= 2 * Math.floor((ch - 18) / 13);
      if (named) {
        var col = n > Math.floor((ch - 18) / 13) || (n > 6 && cw >= 140) ? 2 : 1, rows = Math.ceil(n / col), sp = Math.min(15, (ch - 18) / rows), oy = Y + 16 + (ch - 16 - (rows - 1) * sp) / 2, mx = col === 2 ? Math.floor(cw / 2 - 16) : cw - 22, fs = col === 2 ? 10 : 10.5;
        c.forEach(function (r, k) {
          var cx = X + (col === 2 ? (k < rows ? 9 : cw / 2 + 3) : Math.max(9, cw / 2 - 34)), cy = oy + (k % rows) * sp, nm = String(T.rows[r][jl]), mc = Math.floor(mx / (fs * 0.56));
          h += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="4.4" fill="' + colOf(r) + '" stroke="#fff" stroke-width="1"><title>' + esc(nm) + '</title></circle><text x="' + (cx + 7).toFixed(1) + '" y="' + (cy + 3.5).toFixed(1) + '" font-size="' + fs + '" fill="#1A1A24">' + esc(nm.length > mc ? nm.slice(0, mc - 1) + '…' : nm) + '</text>';
        });
      } else {
        var rr = big ? 2.2 : 3.6, R0 = (Math.min(cw, ch) / 2 - 8) * Math.min(1, 0.35 + Math.sqrt(n / Math.max(1, nmx)));
        c.forEach(function (r) { var a = rnd() * 2 * Math.PI, q = Math.sqrt(rnd()) * R0; h += '<circle cx="' + (X + cw / 2 + Math.cos(a) * q).toFixed(1) + '" cy="' + (Y + ch / 2 + 4 + Math.sin(a) * q * 0.92).toFixed(1) + '" r="' + rr + '" fill="' + colOf(r) + '"' + (big ? ' fill-opacity=".75"' : ' stroke="#fff" stroke-width=".8"') + '>' + (jl >= 0 ? '<title>' + esc(String(T.rows[r][jl])) + '</title>' : '') + '</circle>'; });
      }
    }
    for (x2 = 0; x2 < W; x2++) h += '<text x="' + (L + x2 * cw + cw / 2) + '" y="' + (Tp + H * ch + 15) + '" text-anchor="middle" font-size="11" fill="#747480">' + x2 + '</text>';
    for (y = 0; y < H; y++) h += '<text x="' + (L - 8) + '" y="' + (Tp + y * ch + ch / 2 + 4) + '" text-anchor="end" font-size="11" fill="#747480">' + y + '</text>';
    h += '<text x="' + (L + W * cw / 2) + '" y="' + (VH - 6) + '" text-anchor="middle" font-size="11.5" font-weight="700">$KX-Kohonen</text><text transform="translate(11 ' + (Tp + H * ch / 2) + ') rotate(-90)" text-anchor="middle" font-size="11.5" font-weight="700">$KY-Kohonen</text></svg></div>';
    if (j >= 0 && !isNum) h += '<p class="dl-leg">' + levels.map(function (l, q) { return '<span><i style="background:' + PAL[q] + ';height:11px;width:11px;border-radius:50%"></i>' + esc(l) + '</span>'; }).join('') + '</p>';
    else if (isNum) h += '<p class="dl-leg"><span><i style="background:rgba(38,137,13,.18);height:11px;width:11px;border-radius:50%"></i>' + f2(lo, 1) + '</span><span><i style="background:rgba(38,137,13,1);height:11px;width:11px;border-radius:50%"></i>' + f2(hi, 1) + ' ' + esc(C.viz) + '</span></p>';
    return h;
  }
  function anOut(R) {
    var M = R.M, n = M.n, na = R.flag.reduce(function (x, y) { return x + y; }, 0), T = table(), idc = cols().filter(function (c) { return c.id; })[0], jid = idc ? idc.j : -1;
    var h = '<div class="dl"><div class="dl-hd"><div><p class="dl-ey">Anomaly detection<i></i></p><h3>' + na + ' unusual rows of ' + n.toLocaleString('en-US') + '</h3><p class="dl-sub">' + R.k + ' peer groups (TwoStep) · ' + (C.method === 'top' ? 'top ' + C.top + '% by anomaly index' : 'anomaly index ≥ ' + C.cut) + ' · ' + R.F.length + ' features</p></div>' +
      '<div class="dl-hk"><p>Anomalies</p><b>' + pct(na / n) + '</b><span>' + na + ' rows flagged T</span></div><div class="dl-hk"><p>Highest index</p><b>' + f2(R.idx[R.ord[0]], 1) + '</b><span>typical row = 1</span></div></div>';
    // histogram of the anomaly index
    var mx = Math.min(Math.max.apply(null, Array.from(R.idx)), 30), B = 40, hb = new Array(B).fill(0), hf = new Array(B).fill(0);
    for (var i = 0; i < n; i++) { var b = Math.min(B - 1, Math.floor(Math.min(R.idx[i], mx) / mx * B)); hb[b]++; if (R.flag[i]) hf[b]++; }
    var W = 520, H = 250, L = 50, Tt = 14, w = W - L - 14, hh = H - Tt - 44, top = Math.max.apply(null, hb), lg = function (v) { return v ? Math.log(1 + v) / Math.log(1 + top) : 0; };
    var cut = C.method === 'cut' ? +C.cut : Math.min.apply(null, R.ord.slice(0, Math.max(1, na)).map(function (i2) { return R.idx[i2]; }));
    var hist = '<svg class="dl-roc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Anomaly index histogram">' + [0, 0.5, 1].map(function (t) { var v = Math.round(Math.exp(t * Math.log(1 + top)) - 1); return '<text x="' + (L - 6) + '" y="' + (Tt + hh - t * hh + 4) + '" text-anchor="end">' + v + '</text><line x1="' + L + '" x2="' + (L + w) + '" y1="' + (Tt + hh - t * hh) + '" y2="' + (Tt + hh - t * hh) + '" stroke="#EDEDED"/>'; }).join('') +
      hb.map(function (c, q) { var x = L + q * w / B, bh = lg(c) * hh, fh = lg(hf[q]) / (lg(c) || 1) * bh; return '<rect x="' + (x + 1).toFixed(1) + '" y="' + (Tt + hh - bh).toFixed(1) + '" width="' + (w / B - 2).toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="#BDBDBD"/>' + (hf[q] ? '<rect x="' + (x + 1).toFixed(1) + '" y="' + (Tt + hh - bh).toFixed(1) + '" width="' + (w / B - 2).toFixed(1) + '" height="' + bh.toFixed(1) + '" fill="' + RED + '"/>' : ''); }).join('') +
      '<line x1="' + (L + Math.min(cut, mx) / mx * w).toFixed(1) + '" x2="' + (L + Math.min(cut, mx) / mx * w).toFixed(1) + '" y1="' + Tt + '" y2="' + (Tt + hh) + '" stroke="#000" stroke-width="2" stroke-dasharray="5 3"/><text x="' + (L + Math.min(cut, mx) / mx * w + 6).toFixed(1) + '" y="' + (Tt + 12) + '" class="ax">cutoff ' + f2(cut, 2) + '</text>' +
      [0, mx / 4, mx / 2, 3 * mx / 4, mx].map(function (v) { return '<text x="' + (L + v / mx * w).toFixed(1) + '" y="' + (Tt + hh + 16) + '" text-anchor="middle">' + f2(v, 1) + '</text>'; }).join('') + '<text x="' + (L + w / 2) + '" y="' + (H - 4) + '" text-anchor="middle" class="ax">Anomaly index (rows per bar on a log scale)</text></svg>';
    var NP = numParts(R);
    if (!C.sx || !NP.some(function (p) { return p.name === C.sx; })) C.sx = NP[0] ? NP[0].name : null;
    if (!C.sy || !NP.some(function (p) { return p.name === C.sy; }) || C.sy === C.sx) C.sy = NP[1] ? NP[1].name : C.sx;
    h += '<div class="dl-g2"><section class="dl-p"><p class="dl-pt">Anomaly index</p>' + hist + '</section><section class="dl-p"><p class="dl-pt">Scatter plot</p>' + (NP.length ? '<div class="c4-axs"><label>X <select data-sx>' + NP.map(function (p) { return '<option' + (p.name === C.sx ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label><label>Y <select data-sy>' + NP.map(function (p) { return '<option' + (p.name === C.sy ? ' selected' : '') + '>' + esc(p.name) + '</option>'; }).join('') + '</select></label></div><div id="x4ansc">' + anScatter(R) + '</div>' : '<p class="muted">No numerical feature to plot.</p>') + '</section></div>';
    // most unusual rows with their reasons
    var show = R.ord.slice(0, Math.min(25, Math.max(na, 10)));
    function why(i2, r) { var k2 = R.reason(i2, r), pt = M.parts[k2], c = R.contrib[i2], s = c.reduce(function (x, y) { return x + y; }, 0), g = R.lab[i2];
      if (pt.type === 'num') { var gm = 0, gc = 0; for (var z = 0; z < n; z++) if (R.lab[z] === g && !isNaN(pt.raw[z])) { gm += pt.raw[z]; gc++; } gm /= gc || 1; return '<b>' + esc(pt.name) + '</b> ' + f2(pt.raw[i2], Math.abs(pt.raw[i2]) < 10 ? 2 : 1) + ' <span class="muted">(group ' + f2(gm, Math.abs(gm) < 10 ? 2 : 1) + ') · ' + pct(s ? c[k2] / s : 0, 0) + '</span>'; }
      return '<b>' + esc(pt.name) + '</b> = ' + esc(pt.raw[i2]) + ' <span class="muted">· ' + pct(s ? c[k2] / s : 0, 0) + '</span>'; }
    h += '<section class="dl-p dl-pi"><p class="dl-pt">Most unusual rows · why</p><div class="citw"><table class="citbl c4-an"><thead><tr><th>#</th><th>' + (jid >= 0 ? esc(idc.name) : 'Row') + '</th><th>Anomaly index</th><th>Peer group</th><th>Reason 1</th><th>Reason 2</th><th>Flag</th></tr></thead><tbody>' +
      show.map(function (i2, q) { return '<tr class="' + (R.flag[i2] ? 'an' : '') + '"><td>' + (q + 1) + '</td><td><b>' + (jid >= 0 ? esc(T.rows[i2][jid]) : i2 + 1) + '</b></td><td><b>' + f2(R.idx[i2], 2) + '</b></td><td>peer-' + (R.lab[i2] + 1) + '</td><td>' + why(i2, 0) + '</td><td>' + (M.parts.length > 1 ? why(i2, 1) : '') + '</td><td>' + (R.flag[i2] ? '<span class="c4-t">T</span>' : 'F') + '</td></tr>'; }).join('') + '</tbody></table></div><p class="muted ml-hint">Reason = the feature that adds most to the row’s distance from its peer group, with its share of that distance. In brackets: the peer-group average.</p></section>';
    h += '<div class="c4-act">' + newCols(R) + '<div class="dup-act"><button type="button" class="btn" data-c4="open">Open data with the anomaly index ↗</button></div></div></div>';
    var o = $('x4clout'); o.innerHTML = h; o.hidden = false; domPanes(o, 'an'); setTimeout(function () { o.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
  }
  function anScatter(R) {
    var M = R.M, px = M.parts.filter(function (p) { return p.name === C.sx; })[0], py = M.parts.filter(function (p) { return p.name === C.sy; })[0];
    return scatter(px.raw, py.raw, function (i) { return R.flag[i] ? RED : '#9A9AA8'; }, { xl: C.sx, yl: C.sy, R: function (i) { return R.flag[i] ? 6.5 : 3.2; }, op: function (i) { return R.flag[i] ? 0.95 : 0.45; }, z: function (i) { return R.flag[i]; }, always: function (i) { return R.flag[i]; }, stroke: function (i) { return R.flag[i] ? '#000' : '#fff'; }, tip: function (i) { return 'anomaly index ' + R.idx[i].toFixed(2); } }) +
      '<p class="dl-leg"><span><i style="background:' + RED + ';height:10px;width:10px;border-radius:50%"></i>anomaly (T)</span><span><i style="background:#9A9AA8;height:10px;width:10px;border-radius:50%"></i>normal</span></p>';
  }

  // ---------- Association rules (Apriori) ----------
  var A = { fmt: null, id: null, item: null, flags: {}, roles: {}, minSup: 1, minConf: 20, maxAnt: 2, minLift: 1, sort: 'lift', last: null, sel: 0, q: '', key: '' };
  function guessFormat() {
    var cs = cols(), T = table(), key = T.name + '|' + T.head.join('|'); if (A.key === key) return; A.key = key;
    var fl = cs.filter(function (c) { return c.flag && !c.id; }), idc = cs.filter(function (c) { return !c.numeric || c.id; });
    // transactional: an ID column that repeats + an item column with many values
    var rep = cs.filter(function (c) { return c.k < T.rows.length && c.k > 1 && /id|basket|trans|order|invoice|customer/i.test(c.name); })[0];
    var item = cs.filter(function (c) { return !c.numeric && c !== rep && c.k > 2; }).sort(function (a, b) { return b.k - a.k; })[0];
    A.fmt = rep && item && fl.length < 3 ? 'trans' : 'tab';
    A.id = rep ? rep.name : (idc[0] ? idc[0].name : null); A.item = item ? item.name : null;
    A.flags = {}; fl.forEach(function (c) { A.flags[c.name] = true; }); A.roles = {};
    A.minSup = A.fmt === 'trans' ? 1 : 5; A.minConf = A.fmt === 'trans' ? 20 : 40; A.last = null;
  }
  function trueFlag(v) { var s = String(v).trim().toLowerCase(); return s === '1' || s === 't' || s === 'true' || s === 'yes' || s === 'y'; }
  function baskets() { // → { tx: [[item ids]], items: [names], ids: [basket ids] }
    var T = table(), items = [], ix = {}, tx = [], ids = [];
    function code(nm) { if (!(nm in ix)) { ix[nm] = items.length; items.push(nm); } return ix[nm]; }
    if (A.fmt === 'trans') {
      var j = T.head.indexOf(A.id), k = T.head.indexOf(A.item), by = {}, ord = [];
      T.rows.forEach(function (r) { var b = String(r[j]), it = r[k]; if (miss(it)) return; if (!(b in by)) { by[b] = {}; ord.push(b); } by[b][code(String(it).trim())] = 1; });
      ord.forEach(function (b) { tx.push(Object.keys(by[b]).map(Number)); ids.push(b); });
    } else {
      var F = Object.keys(A.flags).filter(function (f) { return A.flags[f]; }), J = F.map(function (f) { return T.head.indexOf(f); }), jid = A.id ? T.head.indexOf(A.id) : -1;
      F.forEach(code);
      T.rows.forEach(function (r, i) { var t = []; J.forEach(function (jj, q) { if (trueFlag(r[jj])) t.push(q); }); tx.push(t); ids.push(jid >= 0 ? r[jid] : 'row ' + (i + 1)); });
    }
    return { tx: tx, items: items, ids: ids };
  }
  function role(nm) { return A.roles[nm] || 'both'; }
  function apriori(Bk) {
    var N = Bk.tx.length, I = Bk.items.length, minS = A.minSup / 100 * N, cnt = new Array(I).fill(0);
    Bk.tx.forEach(function (t) { t.forEach(function (i) { cnt[i]++; }); });
    var ok = function (i) { return role(Bk.items[i]) !== 'none'; };
    var L = [], cur = []; for (var i = 0; i < I; i++) if (cnt[i] >= minS && ok(i)) cur.push([i]);
    var sup = {}; cur.forEach(function (s) { sup[s.join(',')] = cnt[s[0]]; });
    // itemsets up to (antecedents + 1) items; counted by scanning the baskets
    var maxLen = Math.max(1, Math.min(5, A.maxAnt | 0)) + 1, sets = Bk.tx.map(function (t) { var o = {}; t.forEach(function (x) { o[x] = 1; }); return o; });
    L.push(cur);
    for (var len = 2; len <= maxLen && cur.length; len++) {
      var cand = {}, prev = {}; cur.forEach(function (s) { prev[s.join(',')] = 1; });
      for (var a = 0; a < cur.length; a++) for (var b = a + 1; b < cur.length; b++) {
        var x = cur[a], y = cur[b], same = true; for (var q = 0; q < len - 2; q++) if (x[q] !== y[q]) { same = false; break; } if (!same) continue;
        var c = x.concat([y[len - 2]]).sort(function (u, v) { return u - v; }), good = true;
        for (q = 0; q < c.length && good; q++) { var sub = c.slice(0, q).concat(c.slice(q + 1)); if (!prev[sub.join(',')]) good = false; }
        if (good) cand[c.join(',')] = c;
      }
      var keys = Object.keys(cand); if (!keys.length) break; if (keys.length > 60000) throw new Error('Too many item sets: raise the minimum support.');
      var cc = {}; keys.forEach(function (kk) { cc[kk] = 0; });
      sets.forEach(function (st) { keys.forEach(function (kk) { var c2 = cand[kk]; for (var q2 = 0; q2 < c2.length; q2++) if (!st[c2[q2]]) return; cc[kk]++; }); });
      cur = keys.filter(function (kk) { return cc[kk] >= minS; }).map(function (kk) { sup[kk] = cc[kk]; return cand[kk]; }); L.push(cur);
    }
    // rules: every item of a frequent set as consequent, the rest as antecedents
    var rules = [];
    L.forEach(function (lev, li) { if (li === 0) return; lev.forEach(function (s) {
      s.forEach(function (cq) {
        if (role(Bk.items[cq]) === 'ant') return;
        var ant = s.filter(function (x) { return x !== cq; }); if (ant.some(function (x) { return role(Bk.items[x]) === 'cons'; })) return;
        var as = sup[ant.join(',')], rs = sup[s.join(',')]; if (!as) return;
        var conf = rs / as, lift = conf / (cnt[cq] / N);
        if (conf * 100 < A.minConf || lift < A.minLift) return;
        rules.push({ ant: ant, cons: cq, inst: as, antSup: as / N, conf: conf, ruleSup: rs / N, consSup: cnt[cq] / N, lift: lift, deploy: (as - rs) / N, n: rs });
      });
    }); });
    return { rules: rules, N: N, cnt: cnt, items: Bk.items, sets: sets, ids: Bk.ids, tx: Bk.tx };
  }
  function renderAr() {
    var box = $('x4arwork'); if (!box || !site()) return; guessFormat();
    var cs = cols(), T = table();
    var h = sampleRow('assoc') + '<div class="ml-two c4-set"><div><p class="dpk">DATA FORMAT</p><div class="dq-seg ml-on c4-fmt"><button type="button" data-afmt="trans" class="' + (A.fmt === 'trans' ? 'on' : '') + '"><b>Transactional</b><span>one row = basket ID + one item</span></button><button type="button" data-afmt="tab" class="' + (A.fmt === 'tab' ? 'on' : '') + '"><b>Tabular</b><span>one row = basket · one flag column per item</span></button></div>';
    if (A.fmt === 'trans') {
      h += '<div class="ml-prm" style="margin-top:12px"><label><span>Basket ID column</span><select data-ao="id">' + cs.map(function (c) { return '<option' + (c.name === A.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label><label><span>Item column</span><select data-ao="item">' + cs.map(function (c) { return '<option' + (c.name === A.item ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label></div>';
    } else {
      var fl = cs.filter(function (c) { return c.flag && !c.id; });
      h += '<p class="dpk" style="margin-top:14px">ITEM (FLAG) COLUMNS · 1 / T / Yes = in the basket</p>' + (fl.length ? '<div class="chks c4-f">' + fl.map(function (c) { return '<label><input type="checkbox" data-afl="' + esc(c.name) + '"' + (A.flags[c.name] ? ' checked' : '') + '><span>' + esc(c.name) + '</span></label>'; }).join('') + '</div>' : '<p class="err">No flag columns (two values like 1/0 or Yes/No) in this data.</p>');
    }
    // roles of the items: antecedent, consequent, both, none
    var Bk = null; try { Bk = baskets(); } catch (e) {}
    var its = Bk ? Bk.items.slice() : [];
    var freq = {}; if (Bk) { Bk.tx.forEach(function (t) { t.forEach(function (i) { freq[i] = (freq[i] || 0) + 1; }); }); }
    var order = its.map(function (x, i) { return i; }).sort(function (a, b) { return (freq[b] || 0) - (freq[a] || 0); });
    h += '</div><div><p class="dpk">ROLES OF THE ITEMS · ' + its.length + ' items</p><input type="search" class="dps" placeholder="Search items…" data-aq value="' + esc(A.q) + '"><div class="c4-roles">' +
      order.map(function (i) { var nm = its[i], r = role(nm); return '<div class="c4-role" data-name="' + esc(nm.toLowerCase()) + '"' + (A.q && nm.toLowerCase().indexOf(A.q.toLowerCase()) < 0 ? ' hidden' : '') + '><span>' + esc(nm) + ' <small>' + pct((freq[i] || 0) / (Bk.tx.length || 1)) + '</small></span><select data-arole="' + esc(nm) + '"><option value="both"' + (r === 'both' ? ' selected' : '') + '>Both</option><option value="ant"' + (r === 'ant' ? ' selected' : '') + '>Antecedent only</option><option value="cons"' + (r === 'cons' ? ' selected' : '') + '>Consequent only (target)</option><option value="none"' + (r === 'none' ? ' selected' : '') + '>Leave out</option></select></div>'; }).join('') + '</div>' +
      '<p class="muted ml-hint">Both = the item may be on either side of a rule. Consequent only = the target you want to predict (e.g. “what leads to buying beer?”).</p></div></div>';
    h += '<p class="dpk" style="margin-top:18px">RULE CRITERIA · set before building</p><div class="ml-prm"><label><span>Min support % (rule)</span><input type="number" data-ao="minSup" min="0.1" max="90" step="0.1" value="' + A.minSup + '"></label><label><span>Min confidence %</span><input type="number" data-ao="minConf" min="1" max="100" step="1" value="' + A.minConf + '"></label><label><span>Min lift</span><input type="number" data-ao="minLift" min="0" max="50" step="0.1" value="' + A.minLift + '"></label><label><span>Max antecedents</span><input type="number" data-ao="maxAnt" min="1" max="5" step="1" value="' + A.maxAnt + '"></label></div>' +
      '<p class="muted ml-hint">Min support = a rule’s items (antecedent and consequent together) must be in at least this share of the baskets. Support = share of baskets with the item set. Confidence = rule support ÷ antecedent support. Lift = confidence ÷ consequent support (1 = no link, above 1 = bought together more than by chance).</p>' +
      '<div class="dpfoot"><p id="x4armsg" class="err" role="alert"></p><button id="x4argo" type="button" class="btn" style="margin-left:auto">Build rules →</button></div>';
    box.innerHTML = h;
  }
  function runAr() {
    var msg = $('x4armsg'); msg.textContent = ''; var go = $('x4argo'); go.disabled = true; go.textContent = 'Building rules…';
    later(function () {
      try {
        var t0 = performance.now(), Bk = baskets();
        if (Bk.tx.length < 5 || Bk.items.length < 2) throw new Error('Need at least 5 baskets and 2 items.');
        var R = apriori(Bk); R.ms = Math.round(performance.now() - t0); A.last = R; A.sel = 0; A.sort = A.sort || 'lift'; arOut();
      } catch (e) { msg.textContent = e.message; }
      go = $('x4argo'); if (go) { go.disabled = false; go.textContent = 'Build rules →'; }
    });
  }
  function ruleTxt(R, r) { return r.ant.map(function (i) { return R.items[i]; }).join(' & ') + ' → ' + R.items[r.cons]; }
  function arOut() {
    var R = A.last, rs = R.rules.slice(), key = { lift: 'lift', conf: 'conf', sup: 'antSup', rsup: 'ruleSup', inst: 'inst' }[A.sort] || 'lift';
    rs.sort(function (a, b) { return b[key] - a[key] || b.lift - a.lift; }); R.sorted = rs;
    var h = '<div class="dl"><div class="dl-hd"><div><p class="dl-ey">Association rules · Apriori<i></i></p><h3>' + rs.length.toLocaleString('en-US') + ' rules from ' + R.N.toLocaleString('en-US') + ' baskets</h3><p class="dl-sub">' + R.items.length + ' items · antecedent support ≥ ' + A.minSup + '% · confidence ≥ ' + A.minConf + '% · lift ≥ ' + A.minLift + ' · up to ' + A.maxAnt + ' antecedent' + (A.maxAnt > 1 ? 's' : '') + ' · ' + R.ms + ' ms</p></div>' +
      (rs.length ? '<div class="dl-hk"><p>Highest lift</p><b>' + f2(Math.max.apply(null, rs.map(function (r) { return r.lift; }))) + '</b><span>× more likely than by chance</span></div><div class="dl-hk"><p>Highest confidence</p><b>' + pct(Math.max.apply(null, rs.map(function (r) { return r.conf; })), 0) + '</b><span>of the antecedent baskets</span></div>' : '') + '</div>';
    if (!rs.length) { h += '<section class="dl-p dl-pi"><p>No rule meets the criteria. Lower the minimum support or confidence, or allow more items.</p></section></div>'; var o0 = $('x4arout'); o0.innerHTML = h; o0.hidden = false; return; }
    var sel = rs[Math.min(A.sel, rs.length - 1)];
    // the selected rule, step by step: support → confidence → lift
    h += '<section class="dl-p dl-pi c4-rule"><p class="dl-pt">Selected rule · from support to confidence to lift</p><h4><span class="ant">' + sel.ant.map(function (i) { return esc(R.items[i]); }).join(' <i>&amp;</i> ') + '</span><b>→</b><span class="cons">' + esc(R.items[sel.cons]) + '</span></h4>' +
      '<div class="c4-steps"><div><p>Antecedent support</p><b>' + pct(sel.antSup) + '</b><span>' + sel.inst.toLocaleString('en-US') + ' of ' + R.N.toLocaleString('en-US') + ' baskets have the antecedent</span></div><div><p>Rule support</p><b>' + pct(sel.ruleSup) + '</b><span>' + sel.n.toLocaleString('en-US') + ' baskets have antecedent and consequent</span></div><div><p>Confidence</p><b>' + pct(sel.conf) + '</b><span>rule support ÷ antecedent support = ' + pct(sel.ruleSup) + ' ÷ ' + pct(sel.antSup) + '</span></div><div><p>Consequent support</p><b>' + pct(sel.consSup) + '</b><span>of all baskets have ' + esc(R.items[sel.cons]) + ' anyway</span></div><div class="lift"><p>Lift</p><b>' + f2(sel.lift) + '</b><span>confidence ÷ consequent support = ' + pct(sel.conf) + ' ÷ ' + pct(sel.consSup) + '</span></div></div>' +
      '<div class="c4-vs"><div><span>Baskets with the antecedent</span><div class="bar"><i style="width:' + (100 * sel.conf).toFixed(1) + '%"></i></div><em>' + pct(sel.conf, 0) + ' also have ' + esc(R.items[sel.cons]) + '</em></div><div><span>All baskets</span><div class="bar g"><i style="width:' + (100 * sel.consSup).toFixed(1) + '%"></i></div><em>' + pct(sel.consSup, 0) + ' have ' + esc(R.items[sel.cons]) + '</em></div></div>' + matched(R, sel) + '</section>';
    // rules table
    var cols2 = [['Consequent', null], ['Antecedent', null], ['inst', 'Instances'], ['sup', 'Support %'], ['conf', 'Confidence %'], ['rsup', 'Rule support %'], ['lift', 'Lift'], [null, 'Deployability %']];
    h += '<section class="dl-p dl-pi"><p class="dl-pt">Rules · click a rule to see its baskets · sort by a column</p><div class="citw c4-rt"><table class="citbl"><thead><tr><th>#</th>' + cols2.map(function (c) { return '<th>' + (c[0] && c[1] ? '<button type="button" class="ml-th" data-asort="' + c[0] + '">' + c[1] + (A.sort === c[0] ? ' ↓' : '') + '</button>' : c[1] || c[0]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rs.slice(0, 200).map(function (r, i) { return '<tr class="' + (r === sel ? 'sel' : '') + '" data-arule="' + i + '"><td>' + (i + 1) + '</td><td><b>' + esc(R.items[r.cons]) + '</b></td><td>' + r.ant.map(function (x) { return esc(R.items[x]); }).join(' &amp; ') + '</td><td>' + r.inst.toLocaleString('en-US') + '</td><td>' + f2(100 * r.antSup) + '</td><td>' + f2(100 * r.conf) + '</td><td>' + f2(100 * r.ruleSup) + '</td><td><b>' + f2(r.lift) + '</b></td><td>' + f2(100 * r.deploy) + '</td></tr>'; }).join('') + '</tbody></table></div>' + (rs.length > 200 ? '<p class="muted ml-hint">Showing the first 200 of ' + rs.length + ' rules.</p>' : '') +
      '<p class="muted ml-hint">Instances = baskets with the antecedent. Support % = antecedent support (SPSS). Deployability % = baskets with the antecedent but without the consequent: where the rule could recommend something new.</p></section>';
    // charts: support × confidence coloured by lift; top lifts; item frequency
    var mxL = Math.max.apply(null, rs.map(function (r) { return r.lift; })), sc = rs.slice(0, 600);
    h += '<div class="dl-g2"><section class="dl-p"><p class="dl-pt">Rules · support × confidence · darker and bigger = higher lift</p>' + scatter(sc.map(function (r) { return 100 * r.ruleSup; }), sc.map(function (r) { return 100 * r.conf; }), function (i) { var t = (sc[i].lift - 1) / Math.max(0.01, mxL - 1); return 'rgba(38,137,13,' + (0.15 + 0.85 * Math.max(0, t)).toFixed(2) + ')'; }, { xl: 'Rule support %', yl: 'Confidence %', R: function (i) { return 3 + 6 * Math.max(0, (sc[i].lift - 1) / Math.max(0.01, mxL - 1)); }, stroke: function (i) { return sc[i] === sel ? '#000' : 'rgba(0,0,0,.25)'; }, op: function () { return 0.9; }, tip: function (i) { return ruleTxt(R, sc[i]) + ' · lift ' + sc[i].lift.toFixed(2); } }) + '</section>' +
      '<section class="dl-p"><p class="dl-pt">Top 10 rules by lift</p>' + rs.slice().sort(function (a, b) { return b.lift - a.lift; }).slice(0, 10).map(function (r) { return '<div class="ml-ib c4-lb"><span title="' + esc(ruleTxt(R, r)) + '">' + esc(ruleTxt(R, r)) + '</span><i style="width:' + (100 * r.lift / mxL).toFixed(1) + '%;background:' + DGD + '"></i><em>' + f2(r.lift) + '</em></div>'; }).join('') +
      '<p class="dl-pt" style="margin-top:20px">Most frequent items</p>' + R.cnt.map(function (c, i) { return [i, c]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 8).map(function (e) { return '<div class="ml-ib c4-lb"><span>' + esc(R.items[e[0]]) + '</span><i style="width:' + (100 * e[1] / R.N / (Math.max.apply(null, R.cnt) / R.N)).toFixed(1) + '%;background:#000"></i><em>' + pct(e[1] / R.N, 0) + '</em></div>'; }).join('') + '</section></div></div>';
    var o = $('x4arout'); o.innerHTML = h; o.hidden = false;
  }
  function matched(R, r) { // the baskets that contain the antecedent: ✓ with the consequent, ✗ without
    var out = [], hit = 0, miss2 = 0;
    for (var i = 0; i < R.sets.length && out.length < 12; i++) { var st = R.sets[i]; if (!r.ant.every(function (x) { return st[x]; })) continue; out.push(i); }
    var rows = out.map(function (i) { var st = R.sets[i], has = !!st[r.cons]; if (has) hit++; else miss2++; var other = R.tx[i].filter(function (x) { return r.ant.indexOf(x) < 0 && x !== r.cons; }).slice(0, 6).map(function (x) { return esc(R.items[x]); });
      return '<tr><td><b>' + esc(R.ids[i]) + '</b></td><td>' + r.ant.map(function (x) { return '<span class="c4-it a">' + esc(R.items[x]) + '</span>'; }).join('') + (has ? '<span class="c4-it c">' + esc(R.items[r.cons]) + '</span>' : '') + (other.length ? '<span class="muted"> + ' + other.join(', ') + (R.tx[i].length > other.length + r.ant.length + 1 ? ' …' : '') + '</span>' : '') + '</td><td class="' + (has ? 'ml-ok' : 'ml-bad') + '">' + (has ? '✓ consequent' : '✗ no consequent') + '</td></tr>'; });
    return '<p class="dl-pt" style="margin-top:22px">Matched baskets · the first ' + out.length + ' baskets with the antecedent</p><div class="citw"><table class="citbl c4-mb"><thead><tr><th>Basket</th><th>Items (antecedent · consequent · other)</th><th>Rule</th></tr></thead><tbody>' + rows.join('') + '</tbody></table></div>';
  }

  // ---------- events ----------
  function mount() {
    if (!$('x4clpanel')) return;
    var wait = setInterval(function () {
      if (!site() || !site().table || !window.ML) return; clearInterval(wait);
      site().onData(function () { if (!$('x4clpanel').hidden) renderCl(); if (!$('x4arpanel').hidden) { renderAr(); } });
    }, 100);
    new MutationObserver(function () { if (!$('x4clpanel').hidden) renderCl(); }).observe($('x4clpanel'), { attributes: true, attributeFilter: ['hidden'] });
    new MutationObserver(function () { if (!$('x4arpanel').hidden) renderAr(); }).observe($('x4arpanel'), { attributes: true, attributeFilter: ['hidden'] });
    var sess = $('sess4');
    sess.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-sample]'))) { useSample(b.getAttribute('data-sample'), b.closest('.c4-samp').querySelector('.c4-smsg')); return; }
      if ((b = e.target.closest('[data-cl]'))) { C.algo = b.getAttribute('data-cl'); C.featsFor = ''; renderCl(); $('x4clout').hidden = true; return; }
      if ((b = e.target.closest('[data-cf]'))) { var all = b.getAttribute('data-cf') === 'all'; var ok = {}; cols().forEach(function (c) { ok[c.name] = usable(c); }); Object.keys(C.feats).forEach(function (k) { C.feats[k] = all && !!ok[k]; }); renderCl(); return; }
      if (e.target.closest('#x4clgo')) return runCl();
      if (e.target.closest('[data-cl-elbow]')) return elbow();
      if ((b = e.target.closest('[data-pt]'))) { var bar = b.closest('.c4-pbar'), key = bar.getAttribute('data-pkey'), t = b.getAttribute('data-pt'), L = C.open[key], ix = L.indexOf(t); if (ix >= 0) L.splice(ix, 1); else { L.push(t); if (L.length > 2) L.shift(); } showPanes($('x4clout'), key); return; }
      if ((b = e.target.closest('[data-c4="kopt"]'))) { C.kopt = !C.kopt; renderCl(); return; }
      if ((b = e.target.closest('[data-c4]'))) { var f = $('b-full'); if (f) f.click(); return; }
      if ((b = e.target.closest('[data-afmt]'))) { A.fmt = b.getAttribute('data-afmt'); A.roles = {}; renderAr(); return; }
      if (e.target.closest('#x4argo')) return runAr();
      if ((b = e.target.closest('[data-asort]'))) { A.sort = b.getAttribute('data-asort'); A.sel = 0; arOut(); return; }
      if ((b = e.target.closest('[data-arule]'))) { A.sel = +b.getAttribute('data-arule'); arOut(); var r = $('x4arout').querySelector('.c4-rule'); if (r) r.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    });
    sess.addEventListener('change', function (e) {
      var t = e.target, k;
      if ((k = t.getAttribute('data-cfe'))) { C.feats[k] = t.checked; return; }
      if ((k = t.getAttribute('data-co'))) { C[k] = t.tagName === 'SELECT' ? t.value : +t.value; if (k === 'method') renderCl(); return; }
      if (t.hasAttribute('data-sx') || t.hasAttribute('data-sy')) { if (t.hasAttribute('data-sx')) C.sx = t.value; else C.sy = t.value; var R = C.last; if (!R) return; if (R.algo === 'anomaly') $('x4ansc').innerHTML = anScatter(R); else $('x4clsc').innerHTML = clScatter(R, names(R.k)); return; }
      if (t.hasAttribute('data-bx')) { C.bx = t.value; var q = (C.bxP || []).filter(function (x) { return x.name === C.bx; })[0]; if (q) $('x4clbx').innerHTML = boxes(q, C.bxN); return; }
      if (t.hasAttribute('data-kviz')) { C.viz = t.value; $('x4kmap').innerHTML = kmap(C.last); return; }
      if (t.hasAttribute('data-klab')) { C.label = t.value; $('x4kmap').innerHTML = kmap(C.last); return; }
      if ((k = t.getAttribute('data-ao'))) { A[k] = t.tagName === 'SELECT' ? t.value : +t.value; if (k === 'id' || k === 'item') { A.roles = {}; renderAr(); } return; }
      if ((k = t.getAttribute('data-afl'))) { A.flags[k] = t.checked; renderAr(); return; }
      if ((k = t.getAttribute('data-arole'))) { A.roles[k] = t.value; return; }
    });
    sess.addEventListener('input', function (e) { if (e.target.hasAttribute('data-aq')) { A.q = e.target.value; var q = A.q.toLowerCase(); $('x4arwork').querySelectorAll('.c4-role').forEach(function (d) { d.hidden = q && d.getAttribute('data-name').indexOf(q) < 0; }); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
