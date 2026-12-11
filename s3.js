/* Session 3 · Machine learning in the Statistics Lab.
   One shared setup (target, features, Training / Testing partition) and four tools, one open at a time:
   Build a model (one algorithm → Predict adds the prediction columns to the data), All models (every algorithm for the
   target, ranked by the metric you choose), Ensemble learning (Bagging, Random Forest, Boosting, Voting, Stacking) and
   Evaluate (MAE, MSE, RMSE, R², MAPE · Accuracy, Precision, Recall, F1, confusion matrix, ROC, AUC, Gini).
   The models themselves are in ml.js. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function site() { return window.HRSite; }
  function f2(x, d) { if (x == null || isNaN(x)) return '–'; d = d == null ? 3 : d; return Math.abs(x) >= 1000 ? x.toLocaleString('en-US', { maximumFractionDigits: 1 }) : (+x).toFixed(d); }
  function pct(x) { return x == null || isNaN(x) ? '–' : (100 * x).toFixed(1) + '%'; }
  function later(f) { setTimeout(f, 30); }

  var S = { target: null, feats: {}, featsFor: null, train: 70, seed: 42, pos: null, algo: null, prm: {}, ens: 'bagging', ensOpt: {}, rankBy: null, rankOn: 'test' };
  var BUILT = [], ALL = null, EV = 0, P = null, Pkey = '', ver = 0, busy = false;

  // ---------- data ----------
  function table() { return site().table(); }
  function info() { var T = table(); return ML.colInfo(T.head, T.rows); }
  function usable(c) { return !c.constant && !c.id; }
  function taskOf() { var c = info().filter(function (x) { return x.name === S.target; })[0]; return ML.targetTask(c); }
  function levels(name) {
    var T = table(), j = T.head.indexOf(name), lv = {};
    T.rows.forEach(function (r) { var v = r[j]; if (v != null && String(v).trim() !== '') lv[String(v).trim()] = 1; });
    var L = Object.keys(lv), allNum = L.every(function (v) { return !isNaN(+v); });
    return L.sort(function (a, b) { return allNum ? a - b : a.localeCompare(b); });
  }
  function chosenFeats() { return Object.keys(S.feats).filter(function (k) { return S.feats[k]; }); }
  function prep() {
    var key = [ver, S.target, chosenFeats().join('|'), S.train, S.seed, S.pos].join('#');
    if (P && key === Pkey) return P;
    var T = table();
    P = ML.prep(T.head, T.rows, S.target, chosenFeats(), { train: S.train / 100, seed: S.seed, positive: S.pos }); Pkey = key;
    return P;
  }

  // ---------- setup: target, features, partition ----------
  function defaultTarget(cs) { var names = cs.map(function (c) { return c.name; }); return names.indexOf('Attrition') >= 0 ? 'Attrition' : names[names.length - 1]; }
  function resetFeats() {
    var cs = info().filter(usable), L = ML.leaks(table().head, table().rows, S.target), old = S.feats; S.feats = {};
    cs.forEach(function (c) { if (c.name === S.target) return; S.feats[c.name] = S.featsFor === S.target && c.name in old ? old[c.name] && !L[c.name] : !L[c.name]; });
    S.featsFor = S.target; S.leaks = L;
  }
  function renderSetup() {
    var box = $('s3setup'); if (!box || !site()) return;
    var cs = info().filter(usable);
    if (!S.target || !cs.some(function (c) { return c.name === S.target; })) { S.target = defaultTarget(cs); S.featsFor = null; }
    if (S.featsFor !== S.target) resetFeats();
    else { var L = ML.leaks(table().head, table().rows, S.target); S.leaks = L; var now = {}; cs.forEach(function (c) { if (c.name !== S.target) now[c.name] = c.name in S.feats ? S.feats[c.name] : !L[c.name]; }); S.feats = now; }
    var task = taskOf(), tc = cs.filter(function (c) { return c.name === S.target; })[0];
    var h = '<div class="dpcol"><div class="dph"><p class="dpk">TARGET</p></div><select id="s3target" class="dgsel" aria-label="Target">' +
      cs.map(function (c) { return '<option' + (c.name === S.target ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select>';
    if (task === 'reg') h += '<p class="ml-task"><b>Numerical target</b> · ' + tc.k + ' different values → <b>Regression models</b></p>';
    else {
      var L = levels(S.target); if (task === 'bin' && (S.pos == null || L.indexOf(S.pos) < 0)) S.pos = L.indexOf('Yes') >= 0 ? 'Yes' : L[L.length - 1];
      h += '<p class="ml-task"><b>Categorical target</b> · ' + L.length + ' classes (' + esc(L.slice(0, 6).join(', ')) + (L.length > 6 ? ' …' : '') + ') → <b>Classification models</b></p>';
      if (task === 'bin') h += '<label class="ml-inl">Positive class <select id="s3pos">' + L.map(function (v) { return '<option' + (v === S.pos ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('') + '</select></label><p class="muted ml-hint">The class you want to find (e.g. Attrition = Yes). Precision, Recall, ROC and the probability column use it.</p>';
    }
    h += '<div class="dph" style="margin-top:16px"><p class="dpk">PARTITION</p></div><div class="ml-part"><label>Training <input id="s3train" type="number" min="50" max="95" step="5" value="' + S.train + '"> %</label><span>Testing <b id="s3test">' + (100 - S.train) + '</b> %</span><label>Seed <input id="s3seed" type="number" min="0" step="1" value="' + S.seed + '"></label></div>' +
      '<p class="muted ml-hint">Models learn on the Training rows and are checked on the Testing rows they never saw (SPSS: Partition node). The same seed gives the same split.</p></div>';
    var fs = cs.filter(function (c) { return c.name !== S.target; });
    h += '<div class="dpcol"><div class="dph"><p class="dpk">FEATURES (INPUTS)</p><div class="dpa"><button type="button" class="lnk" data-fs="all">Select all</button><button type="button" class="lnk" data-fs="none">Clear</button></div></div>' +
      '<input id="s3fsearch" type="search" class="dps" placeholder="Search features…" aria-label="Search features"><div id="s3flist" class="chks">' +
      fs.map(function (c) { var lk = S.leaks[c.name]; return '<label' + (lk ? ' class="ml-leak" title="Left out: ' + esc(lk) + '"' : '') + '><input type="checkbox" value="' + esc(c.name) + '"' + (S.feats[c.name] ? ' checked' : '') + '><span>' + esc(c.name) + '</span>' + (c.numeric ? '' : '<em>cat</em>') + (lk ? '<em class="lk">leaks target</em>' : '') + '</label>'; }).join('') + '</div>';
    var nl = Object.keys(S.leaks).length;
    h += '<p class="muted ml-hint" id="s3fcount">' + chosenFeats().length + ' of ' + fs.length + ' features' + (nl ? ' · <b>' + nl + ' left out</b>: model outputs or columns that give the target away (' + esc(Object.keys(S.leaks).slice(0, 4).join(', ')) + (nl > 4 ? ' …' : '') + ')' : '') + '. ID columns and columns with one value are not listed.</p></div>';
    box.innerHTML = h;
  }
  function onSetup(e) {
    var t = e.target;
    if (t.id === 's3target') { S.target = t.value; S.featsFor = null; S.pos = null; S.algo = null; renderSetup(); refreshTools(); return; }
    if (t.id === 's3pos') { S.pos = t.value; return; }
    if (t.id === 's3train') { S.train = Math.max(50, Math.min(95, +t.value || 70)); $('s3test').textContent = 100 - S.train; return; }
    if (t.id === 's3seed') { S.seed = Math.max(0, Math.round(+t.value || 0)); return; }
    if (t.type === 'checkbox' && t.closest('#s3flist')) { S.feats[t.value] = t.checked; countF(); }
  }
  function countF() { var e = $('s3fcount'); if (e) e.firstChild.textContent = chosenFeats().length + ' of ' + Object.keys(S.feats).length + ' features'; }

  // ---------- Build a model ----------
  function algoList(group, task) {
    var on = group === 'reg' ? task === 'reg' : task !== 'reg';
    var list = ML.algos.filter(function (a) { return a.for === group || a.for === 'both'; });
    return '<div class="ml-grp' + (on ? '' : ' off') + '"><p class="dpk">' + (group === 'reg' ? 'REGRESSION MODELS · numerical target' : 'CLASSIFICATION MODELS · categorical target') + '</p>' +
      (on ? '' : '<p class="muted ml-hint">' + (group === 'reg' ? 'Choose a numerical target to use these.' : 'Choose a categorical target to use these.') + '</p>') +
      '<div class="pr-methods ml-algos">' + list.map(function (a) { return '<button type="button" data-algo="' + a.id + '" class="' + (on && S.algo === a.id ? 'on' : '') + '"' + (on ? '' : ' disabled') + '><b>' + esc(a.name) + '</b><span>' + esc(a.desc) + '</span></button>'; }).join('') + '</div></div>';
  }
  function paramForm(id, store, prefix) {
    var a = ML.algo(id); if (!a || !a.params.length) return '<p class="muted ml-hint">No options: this model has no settings to choose.</p>';
    var v = store[id] || (store[id] = ML.defaults(id));
    return '<div class="ml-prm">' + a.params.map(function (q) {
      var inp = q.opts ? '<select data-' + prefix + '="' + q.k + '">' + q.opts.map(function (o) { return '<option' + (String(v[q.k]) === String(o) ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select>'
        : '<input type="number" data-' + prefix + '="' + q.k + '" min="' + q.min + '" max="' + q.max + '" step="' + q.step + '" value="' + v[q.k] + '">';
      return '<label><span>' + esc(q.label) + '</span>' + inp + '</label>';
    }).join('') + '<button type="button" class="lnk" data-reset="' + prefix + '">Default values</button></div>';
  }
  function renderBuild() {
    var task = taskOf(), A = ML.algosFor(task);
    if (!S.algo || !A.some(function (a) { return a.id === S.algo; })) S.algo = task === 'reg' ? 'linreg' : 'logit';
    var h = '<div class="ml-two">' + algoList('cls', task) + algoList('reg', task) + '</div>';
    h += '<div class="ml-opt"><p class="dpk">OPTIONS · ' + esc(ML.algo(S.algo).name.toUpperCase()) + '</p>' + paramForm(S.algo, S.prm, 'p') + '</div>';
    h += '<div class="dpfoot"><p id="mbmsg" class="err" role="alert"></p><button id="mbgo" type="button" class="btn" style="margin-left:auto">Predict →</button></div>';
    $('mbwork').innerHTML = h;
  }

  // ---------- fitting ----------
  function check() {
    if (!chosenFeats().length) return 'Choose at least one feature.';
    var p = prep(); if (p.tr.length < 10 || p.te.length < 5) return 'Not enough rows with a target value.';
    if (p.task !== 'reg' && p.classes.length > 30) return 'The target has ' + p.classes.length + ' classes: choose a target with fewer categories.';
    return '';
  }
  function run(spec) { // spec: {kind:'single', id, prm} | {kind:'ens', ...}
    var p = prep(), t0 = performance.now(), m;
    if (spec.kind === 'single') m = ML.fit(p, spec.id, spec.prm);
    else m = ML.fitEnsemble(p, spec);
    var pr = ML.scoreAll(p, m), M = ML.metrics(p, pr);
    return { P: p, m: m, pr: pr, M: M, ms: Math.round(performance.now() - t0), spec: spec, name: spec.name, short: spec.short, target: S.target, thr: 0.5 };
  }
  function colName(B, kind) { return B.target + '_' + kind + '_' + B.short; }
  function addColumns(B) {
    var T = table(), head = T.head.slice(), p = B.P, task = p.task;
    var cp = colName(B, 'pred'), cq = task === 'reg' ? null : colName(B, 'prob');
    var jPart = head.indexOf('Partition'); if (jPart < 0) { head.push('Partition'); jPart = head.length - 1; }
    var jp = head.indexOf(cp); if (jp < 0) { head.push(cp); jp = head.length - 1; }
    var jq = -1; if (cq) { jq = head.indexOf(cq); if (jq < 0) { head.push(cq); jq = head.length - 1; } }
    var trS = {}; p.tr.forEach(function (i) { trS[i] = 1; }); var teS = {}; p.te.forEach(function (i) { teS[i] = 1; });
    var rows = T.rows.map(function (r, i) {
      var o = r.slice(); while (o.length < head.length) o.push('');
      o[jPart] = trS[i] ? '1_Training' : teS[i] ? '2_Testing' : '';
      if (task === 'reg') o[jp] = Math.round(B.pr.pred[i] * 100) / 100;
      else { o[jp] = p.classes[B.pr.pred[i]]; var pv = B.pr.proba[i]; o[jq] = Math.round((task === 'bin' ? pv[p.pos] : Math.max.apply(null, pv)) * 10000) / 10000; }
      return o;
    });
    B.cols = [cp].concat(cq ? [cq] : []).concat(['Partition']);
    site().replace([head].concat(rows), T.name, { tool: 'Model', label: B.name + ' → ' + B.cols.slice(0, -1).join(', '), features: B.cols });
  }
  function mainMetric(B) {
    var t = B.M.test;
    if (B.P.task === 'reg') return [['RMSE', f2(t.RMSE, 1)], ['R²', f2(t.R2)], ['MAE', f2(t.MAE, 1)]];
    return [['Accuracy', pct(t.Accuracy)], ['AUC', f2(t.AUC)], ['Gini', f2(t.Gini)]];
  }
  function importance(imp, title) {
    if (!imp) return '';
    var a = Object.keys(imp).map(function (k) { return [k, imp[k]]; }).filter(function (e) { return e[1] > 0; }).sort(function (x, y) { return y[1] - x[1]; }).slice(0, 10);
    if (!a.length) return ''; var mx = a[0][1];
    return '<div class="ml-imp"><p class="cik">' + (title || 'PREDICTOR IMPORTANCE') + ' · TOP ' + a.length + '</p>' + a.map(function (e) { return '<div class="ml-ib"><span>' + esc(e[0]) + '</span><i style="width:' + (100 * e[1] / mx).toFixed(1) + '%"></i><em>' + (e[1] / mx).toFixed(2) + '</em></div>'; }).join('') + '<p class="muted ml-hint">Relative importance (most important = 1). Trees: how much a feature’s splits reduce the error; linear models: size of the standardized coefficient.</p></div>';
  }
  function result(B, outId) {
    var p = B.P, mm = mainMetric(B);
    var h = '<p class="cik">MODEL · ' + esc(B.name.toUpperCase()) + ' · TARGET: ' + esc(B.target) + '</p>';
    h += '<div class="dup-kpi">' + mm.map(function (e) { return '<div><b>' + e[1] + '</b><span>' + e[0] + ' · Testing</span></div>'; }).join('') + '<div><b>' + p.tr.length.toLocaleString('en-US') + ' / ' + p.te.length.toLocaleString('en-US') + '</b><span>Training / Testing rows · ' + (B.ms < 1000 ? B.ms + ' ms' : (B.ms / 1000).toFixed(1) + ' s') + '</span></div></div>';
    h += '<p class="ml-new">✓ Added to the data: ' + B.cols.map(function (c) { return '<code>' + esc(c) + '</code>'; }).join(' ') + '<span class="muted"> · prediction' + (p.task === 'bin' ? ', probability of ' + esc(p.classes[p.pos]) : p.task === 'multi' ? ', probability of the predicted class' : '') + ' and the partition of every row</span></p>';
    // preview: first Testing rows
    var rows = p.te.slice(0, 8);
    h += '<div class="citw"><table class="citbl ml-prev"><thead><tr><th>Row</th><th>Partition</th><th>' + esc(B.target) + ' (actual)</th><th>' + esc(B.cols[0]) + '</th>' + (p.task === 'reg' ? '<th>Error</th>' : '<th>' + esc(B.cols[1]) + '</th><th></th>') + '</tr></thead><tbody>' +
      rows.map(function (i) {
        if (p.task === 'reg') { var e = p.y[i] - B.pr.pred[i]; return '<tr><td>' + (i + 1) + '</td><td>2_Testing</td><td>' + f2(p.y[i], 2) + '</td><td><b>' + f2(B.pr.pred[i], 2) + '</b></td><td>' + f2(e, 2) + '</td></tr>'; }
        var ok = p.y[i] === B.pr.pred[i], pv = B.pr.proba[i];
        return '<tr><td>' + (i + 1) + '</td><td>2_Testing</td><td>' + esc(p.classes[p.y[i]]) + '</td><td><b>' + esc(p.classes[B.pr.pred[i]]) + '</b></td><td>' + f2(p.task === 'bin' ? pv[p.pos] : Math.max.apply(null, pv), 3) + '</td><td class="' + (ok ? 'ml-ok' : 'ml-bad') + '">' + (ok ? '✓ correct' : '✗ wrong') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    h += '<div class="dup-act"><button type="button" class="btn" data-ml="open">Open data with predictions ↗</button><button type="button" class="btn ghostb" data-ml="eval" data-k="' + BUILT.indexOf(B) + '">Evaluate this model →</button>' + (window.TreeView && TreeView.has(B) ? '<button type="button" class="btn ghostb" data-ml="tree" data-k="' + BUILT.indexOf(B) + '">🌳 Tree</button>' : '') + '</div>';
    h += importance(B.m.imp);
    var o = $(outId); o.innerHTML = h; o.hidden = false; setTimeout(function () { o.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
  }
  function predictSingle() {
    var msg = $('mbmsg'), err = check(); msg.textContent = err; if (err || busy) return;
    var a = ML.algo(S.algo), prm = Object.assign({}, S.prm[S.algo] || ML.defaults(S.algo));
    busy = true; $('mbgo').textContent = 'Building ' + a.name + '…'; $('mbgo').disabled = true;
    later(function () {
      try { var B = run({ kind: 'single', id: a.id, prm: prm, name: a.name, short: a.short }); BUILT.push(B); addColumns(B); result(B, 'mbout'); }
      catch (e) { msg.textContent = 'Could not build the model: ' + e.message; }
      busy = false; var g = $('mbgo'); if (g) { g.textContent = 'Predict →'; g.disabled = false; }
    });
  }

  // ---------- All models ----------
  function renderAll() {
    var task = taskOf(), A = ML.algosFor(task), R = ML.RANK[task === 'reg' ? 'reg' : 'cls'];
    if (!S.rankBy || !R.some(function (r) { return r[0] === S.rankBy; })) S.rankBy = R[0][0];
    if (!S.allSel || S.allSelFor !== task) { S.allSel = {}; A.forEach(function (a) { S.allSel[a.id] = true; }); S.allSelFor = task; }
    var h = '<div class="ml-two"><div><p class="dpk">' + (task === 'reg' ? 'REGRESSION MODELS' : 'CLASSIFICATION MODELS') + ' TO BUILD · ' + A.length + '</p><div class="chks ml-allc">' +
      A.map(function (a) { return '<label><input type="checkbox" data-all="' + a.id + '"' + (S.allSel[a.id] ? ' checked' : '') + '><span>' + esc(a.name) + '</span></label>'; }).join('') +
      '</div><p class="muted ml-hint">Each model uses its default options (SPSS: Auto Classifier / Auto Numeric). Change one in step 4 to tune it.</p></div>' +
      '<div><p class="dpk">RANK BY</p><div class="dq-seg ml-rank" role="radiogroup">' + R.map(function (r) { return '<button type="button" data-rank="' + r[0] + '" class="' + (S.rankBy === r[0] ? 'on' : '') + '"><b>' + r[1] + '</b><span>' + (r[2] ? 'higher is better' : 'lower is better') + '</span></button>'; }).join('') + '</div>' +
      '<p class="dpk" style="margin-top:14px">ON THE PARTITION</p><div class="dq-seg ml-on"><button type="button" data-on="test" class="' + (S.rankOn === 'test' ? 'on' : '') + '"><b>Testing</b><span>new data · use this</span></button><button type="button" data-on="train" class="' + (S.rankOn === 'train' ? 'on' : '') + '"><b>Training</b><span>shows overfitting</span></button></div></div></div>';
    h += '<div class="dpfoot"><p id="allmsg" class="err" role="alert"></p><button id="allgo" type="button" class="btn" style="margin-left:auto">Build all models →</button></div>';
    $('allwork').innerHTML = h;
  }
  function buildAll() {
    var msg = $('allmsg'), err = check(); msg.textContent = err; if (err || busy) return;
    var ids = Object.keys(S.allSel).filter(function (k) { return S.allSel[k]; }); if (!ids.length) { msg.textContent = 'Choose at least one model.'; return; }
    busy = true; var out = [], go = $('allgo'), q = 0; go.disabled = true;
    (function next() {
      if (q >= ids.length) { busy = false; go.disabled = false; go.textContent = 'Build all models →'; ALL = { list: out, task: taskOf(), target: S.target }; renderRank(); return; }
      var a = ML.algo(ids[q]); go.textContent = 'Building ' + (q + 1) + ' / ' + ids.length + ' · ' + a.name + '…';
      later(function () { try { var B = run({ kind: 'single', id: a.id, prm: Object.assign({}, S.prm[a.id] || ML.defaults(a.id)), name: a.name, short: a.short }); B.all = true; out.push(B); } catch (e) { out.push({ name: a.name, error: e.message }); } q++; next(); });
    })();
  }
  function metricVal(B, key, on) { var m = B.M[on]; return m ? m[key] : NaN; }
  function renderRank() {
    if (!ALL) return;
    var task = ALL.task, R = ML.RANK[task === 'reg' ? 'reg' : 'cls'], rk = R.filter(function (r) { return r[0] === S.rankBy; })[0] || R[0], hi = rk[2];
    var ok = ALL.list.filter(function (B) { return !B.error; }).slice().sort(function (a, b) { var x = metricVal(a, rk[0], S.rankOn), y = metricVal(b, rk[0], S.rankOn); if (isNaN(x)) return 1; if (isNaN(y)) return -1; return hi ? y - x : x - y; });
    var show = task === 'reg' ? ['RMSE', 'MAE', 'MSE', 'R2', 'MAPE'] : ['Accuracy', 'AUC', 'Gini', 'F1', 'Precision', 'Recall'], lab = {}; R.forEach(function (r) { lab[r[0]] = r[1]; });
    var fmt = function (k, v) { return task === 'reg' ? (k === 'R2' ? f2(v) : k === 'MAPE' ? f2(v, 1) + '%' : f2(v, Math.abs(v) < 10 ? 3 : 1)) : (k === 'AUC' || k === 'Gini' ? f2(v) : pct(v)); };
    var h = '<p class="cik">ALL MODELS · TARGET: ' + esc(ALL.target) + ' · RANKED BY ' + esc(rk[1]) + ' ON ' + (S.rankOn === 'test' ? 'TESTING' : 'TRAINING') + ' (' + (hi ? 'higher' : 'lower') + ' is better)</p>';
    // sort control: rank by any metric; every metric stays in the table
    h += '<div class="ml-sort" role="group" aria-label="Sort models by"><span>SORT BY</span>' + show.map(function (k) { return '<button type="button" data-rank="' + k + '" class="' + (k === rk[0] ? 'on' : '') + '" aria-pressed="' + (k === rk[0]) + '">' + lab[k] + (k === rk[0] ? (hi ? ' ↓' : ' ↑') : '') + '</button>'; }).join('') +
      '<span class="ml-sort-on"><button type="button" data-on="test" class="' + (S.rankOn === 'test' ? 'on' : '') + '">Testing</button><button type="button" data-on="train" class="' + (S.rankOn === 'train' ? 'on' : '') + '">Training</button></span></div>';
    h += '<div class="ml-ibh"><span>MODEL</span><span>' + esc(rk[1]).toUpperCase() + ' · ' + (S.rankOn === 'test' ? 'TESTING' : 'TRAINING') + '</span></div>';
    // bar chart of the ranking metric
    var vals = ok.map(function (B) { return metricVal(B, rk[0], S.rankOn); }).filter(function (v) { return !isNaN(v); }), mx = Math.max.apply(null, vals.map(Math.abs)) || 1;
    h += '<div class="ml-bars">' + ok.map(function (B, i) { var v = metricVal(B, rk[0], S.rankOn); return '<div class="ml-ib' + (i === 0 ? ' best' : '') + '"><span>' + (i + 1) + '. ' + esc(B.name) + '</span><i style="width:' + (isNaN(v) ? 0 : 100 * Math.abs(v) / mx).toFixed(1) + '%"></i><em>' + fmt(rk[0], v) + '</em></div>'; }).join('') + '</div>';
    h += '<div class="citw"><table class="citbl ml-rk"><thead><tr><th>#</th><th>Model</th>' + show.map(function (k) { return '<th class="' + (k === rk[0] ? 'sel' : '') + '"><button type="button" class="ml-th" data-rank="' + k + '" title="Sort by ' + lab[k] + '">' + lab[k] + (k === rk[0] ? (hi ? ' ↓' : ' ↑') : '') + '</button></th>'; }).join('') + '<th>' + lab[rk[0]] + ' · ' + (S.rankOn === 'test' ? 'Training' : 'Testing') + '</th><th>Time</th><th></th></tr></thead><tbody>' +
      ok.map(function (B, i) { var k = BUILT.indexOf(B); return '<tr class="' + (i === 0 ? 'best' : '') + '"><td>' + (i + 1) + '</td><td><b>' + esc(B.name) + '</b>' + (i === 0 ? ' <span class="ml-badge">best</span>' : '') + '</td>' + show.map(function (key) { return '<td class="' + (key === rk[0] ? 'sel' : '') + '">' + fmt(key, metricVal(B, key, S.rankOn)) + '</td>'; }).join('') + '<td class="muted">' + fmt(rk[0], metricVal(B, rk[0], S.rankOn === 'test' ? 'train' : 'test')) + '</td><td class="muted">' + (B.ms < 1000 ? B.ms + ' ms' : (B.ms / 1000).toFixed(1) + ' s') + '</td><td class="ml-rowb"><button type="button" class="lnk" data-ml="addpred" data-i="' + ALL.list.indexOf(B) + '">Add predictions</button><button type="button" class="lnk" data-ml="evall" data-i="' + ALL.list.indexOf(B) + '">Evaluate</button>' + (window.TreeView && TreeView.has(B) ? '<button type="button" class="lnk" data-ml="treeall" data-i="' + ALL.list.indexOf(B) + '">Tree</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
    var bad = ALL.list.filter(function (B) { return B.error; }); if (bad.length) h += '<p class="err">' + bad.map(function (B) { return esc(B.name) + ': ' + esc(B.error); }).join('; ') + '</p>';
    h += '<p class="muted ml-hint">A big gap between Training and Testing means the model learned the Training rows by heart (overfitting). Rank on Testing to choose the model for new data. Click a metric in “Sort by” or a column header to re-rank without building again.</p>';
    var o = $('allout'); o.innerHTML = h; o.hidden = false;
  }

  // ---------- Ensemble learning ----------
  var ENS = [
    ['bagging', 'Bagging', 'the same model on many bootstrap samples · average / vote'],
    ['rf', 'Random Forest', 'bagging of trees + a random subset of features at each split'],
    ['gb', 'Gradient Boosting', 'trees in sequence · each one corrects the errors of the ones before'],
    ['ada', 'AdaBoost', 'boosting: wrongly classified rows get more weight · classification'],
    ['voting', 'Voting', 'different models vote (classes) or are averaged (numbers)'],
    ['stacking', 'Stacking', 'a meta model learns how to combine the base models’ predictions']
  ];
  function renderEns() {
    var task = taskOf(), reg = task === 'reg', A = ML.algosFor(task), o = S.ensOpt;
    if (reg && S.ens === 'ada') S.ens = 'bagging';
    if (!o.base || !A.some(function (a) { return a.id === o.base; })) o.base = 'tree';
    if (!o.models || o.modelsFor !== task) { o.models = reg ? { linreg: 1, rf: 1, gb: 1 } : { logit: 1, rf: 1, gb: 1 }; o.modelsFor = task; }
    var h = '<div class="ml-two"><div><p class="dpk">ENSEMBLE METHOD</p><div class="pr-methods ml-algos">' + ENS.map(function (e) { var dis = reg && e[0] === 'ada'; return '<button type="button" data-ens="' + e[0] + '" class="' + (S.ens === e[0] ? 'on' : '') + '"' + (dis ? ' disabled title="AdaBoost here is for classification"' : '') + '><b>' + e[1] + '</b><span>' + e[2] + '</span></button>'; }).join('') + '</div></div><div class="ml-opt"><p class="dpk">OPTIONS · ' + ENS.filter(function (e) { return e[0] === S.ens; })[0][1].toUpperCase() + '</p>';
    if (S.ens === 'bagging') h += '<div class="ml-prm"><label><span>Base model</span><select data-eo="base">' + A.filter(function (a) { return a.id !== 'rf' && a.id !== 'gb' && a.id !== 'ada'; }).map(function (a) { return '<option value="' + a.id + '"' + (o.base === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select></label><label><span>Number of models</span><input type="number" data-eo="n" min="2" max="100" step="1" value="' + (o.n || 10) + '"></label><label><span>Sample size (% of Training)</span><input type="number" data-eo="sample" min="20" max="100" step="5" value="' + (o.sample || 100) + '"></label></div><p class="muted ml-hint">Each model sees a different bootstrap sample (rows drawn with replacement). Averaging them lowers the variance: best with unstable models like deep trees.</p>';
    else if (S.ens === 'voting' || S.ens === 'stacking') {
      h += '<p class="ml-sub">Base models (choose 2 or more)</p><div class="chks ml-allc">' + A.filter(function (a) { return S.ens !== 'stacking' || a.id !== 'knn' || true; }).map(function (a) { return '<label><input type="checkbox" data-em="' + a.id + '"' + (o.models[a.id] ? ' checked' : '') + '><span>' + esc(a.name) + '</span></label>'; }).join('') + '</div>';
      if (S.ens === 'voting') h += reg ? '<p class="muted ml-hint">Numerical target: the prediction is the average of the models.</p>' : '<div class="ml-prm"><label><span>Voting</span><select data-eo="voting"><option value="soft"' + (o.voting !== 'hard' ? ' selected' : '') + '>soft · average the probabilities</option><option value="hard"' + (o.voting === 'hard' ? ' selected' : '') + '>hard · majority of the classes</option></select></label></div>';
      else h += '<div class="ml-prm"><label><span>Meta model</span><select disabled><option>' + (reg ? 'Linear Regression' : 'Logistic Regression') + '</option></select></label><label><span>Folds (cross-validation)</span><input type="number" data-eo="folds" min="2" max="10" step="1" value="' + (o.folds || 5) + '"></label></div><p class="muted ml-hint">The base models predict each Training row while it is held out (k folds); the meta model learns from those predictions how much to trust each model.</p>';
    } else h += paramForm(S.ens, S.prm, 'p') + '<p class="muted ml-hint">' + (S.ens === 'rf' ? 'Features per split: sqrt = √(number of inputs), the usual choice for classification; 1/3 for regression.' : S.ens === 'gb' ? 'A lower learning rate with more trees usually generalises better; depth 2–4 is typical.' : 'Depth 1 = decision stumps, the classic AdaBoost weak learner.') + '</p>';
    h += '</div></div><div class="dpfoot"><p id="ensmsg" class="err" role="alert"></p><button id="ensgo" type="button" class="btn" style="margin-left:auto">Predict →</button></div>';
    $('enswork').innerHTML = h;
  }
  function predictEns() {
    var msg = $('ensmsg'), err = check(); msg.textContent = err; if (err || busy) return;
    var o = S.ensOpt, t = S.ens, spec = { kind: 'ens', type: t }, nm = ENS.filter(function (e) { return e[0] === t; })[0][1];
    if (t === 'bagging') { spec.base = o.base; spec.n = +o.n || 10; spec.sample = (+o.sample || 100) / 100; spec.params = S.prm[o.base]; spec.name = 'Bagging (' + spec.n + ' × ' + ML.algo(o.base).name + ')'; spec.short = 'Bag'; }
    else if (t === 'voting' || t === 'stacking') {
      spec.models = Object.keys(o.models).filter(function (k) { return o.models[k] && ML.algo(k) && ML.algosFor(taskOf()).some(function (a) { return a.id === k; }); });
      if (spec.models.length < 2) { msg.textContent = 'Choose at least two base models.'; return; }
      spec.voting = o.voting || 'soft'; spec.folds = +o.folds || 5;
      spec.name = nm + ' (' + spec.models.map(function (k) { return ML.algo(k).short; }).join(' + ') + ')'; spec.short = t === 'voting' ? 'Vote' : 'Stack';
    } else { spec.params = Object.assign({}, S.prm[t] || ML.defaults(t)); spec.name = nm; spec.short = ML.algo(t).short; }
    busy = true; var go = $('ensgo'); go.disabled = true; go.textContent = 'Building ' + nm + '…';
    later(function () {
      try { var B = run(spec); BUILT.push(B); addColumns(B); result(B, 'ensout'); }
      catch (e) { msg.textContent = 'Could not build the ensemble: ' + e.message; }
      busy = false; go = $('ensgo'); if (go) { go.disabled = false; go.textContent = 'Predict →'; }
    });
  }

  // ---------- Evaluate ----------
  function card(k, tr, te, formula) { return '<div class="ml-mc"><p>' + k + '</p><b' + (String(te).length > 8 ? ' class="ml-sm"' : '') + '>' + te + '</b><span>Training ' + tr + '</span>' + (formula ? '<small>' + formula + '</small>' : '') + '</div>'; }
  function rocSvg(B) {
    var W = 380, H = 300, L = 44, T = 14, w = W - L - 14, h = H - T - 40;
    function path(pts) { return pts.map(function (q, i) { return (i ? 'L' : 'M') + (L + q[0] * w).toFixed(1) + ' ' + (T + h - q[1] * h).toFixed(1); }).join(''); }
    var te = B.M.test.roc, tr = B.M.train.roc, g = '';
    for (var k = 0; k <= 5; k++) { var v = k / 5; g += '<line x1="' + L + '" x2="' + (L + w) + '" y1="' + (T + h - v * h) + '" y2="' + (T + h - v * h) + '" stroke="#ECECF2"/><text x="' + (L - 6) + '" y="' + (T + h - v * h + 4) + '" text-anchor="end">' + v.toFixed(1) + '</text><text x="' + (L + v * w) + '" y="' + (T + h + 16) + '" text-anchor="middle">' + v.toFixed(1) + '</text>'; }
    return '<svg class="ml-roc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="ROC curve">' + g +
      '<line x1="' + L + '" y1="' + (T + h) + '" x2="' + (L + w) + '" y2="' + T + '" stroke="#C0283E" stroke-dasharray="5 4"/>' +
      '<path d="' + path(tr) + '" fill="none" stroke="#9A9AA8" stroke-width="2" stroke-dasharray="6 3"/><path d="' + path(te) + '" fill="none" stroke="#188CE5" stroke-width="2.5"/>' +
      '<text x="' + (L + w / 2) + '" y="' + (H - 4) + '" text-anchor="middle" class="ax">False positive rate (1 − Specificity)</text><text transform="translate(12 ' + (T + h / 2) + ') rotate(-90)" text-anchor="middle" class="ax">True positive rate (Recall)</text></svg>' +
      '<p class="ml-leg"><span><i style="background:#188CE5"></i>Testing · AUC ' + f2(B.M.test.AUC) + '</span><span><i style="background:#9A9AA8"></i>Training · AUC ' + f2(B.M.train.AUC) + '</span><span><i style="background:#C0283E"></i>random model · AUC 0.5</span></p>';
  }
  function scatter(B) {
    var p = B.P, idx = p.te.slice(0, 800), W = 380, H = 300, L = 56, T = 12, w = W - L - 26, h = H - T - 42;
    var ys = idx.map(function (i) { return p.y[i]; }), ps = idx.map(function (i) { return B.pr.pred[i]; }), lo = Math.min.apply(null, ys.concat(ps)), hi = Math.max.apply(null, ys.concat(ps)), d = hi - lo || 1;
    function X(v) { return L + (v - lo) / d * w; } function Y(v) { return T + h - (v - lo) / d * h; }
    function tk(v) { return d >= 20 ? Math.round(v).toLocaleString('en-US') : (+v).toFixed(2); }
    var g = ''; for (var k = 0; k <= 4; k++) { var v = lo + d * k / 4; g += '<text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + tk(v) + '</text><text x="' + X(v) + '" y="' + (T + h + 16) + '" text-anchor="middle">' + tk(v) + '</text>'; }
    return '<svg class="ml-roc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Actual against predicted">' + g + '<line x1="' + X(lo) + '" y1="' + Y(lo) + '" x2="' + X(hi) + '" y2="' + Y(hi) + '" stroke="#C0283E" stroke-dasharray="5 4"/>' +
      idx.map(function (i, q) { return '<circle cx="' + X(ys[q]).toFixed(1) + '" cy="' + Y(ps[q]).toFixed(1) + '" r="2.6" fill="#188CE5" fill-opacity=".55"/>'; }).join('') +
      '<text x="' + (L + w / 2) + '" y="' + (H - 4) + '" text-anchor="middle" class="ax">Actual ' + esc(B.target) + '</text><text transform="translate(12 ' + (T + h / 2) + ') rotate(-90)" text-anchor="middle" class="ax">Predicted</text></svg>' +
      '<p class="ml-leg"><span><i style="background:#188CE5"></i>Testing rows</span><span><i style="background:#C0283E"></i>perfect prediction (predicted = actual)</span></p>';
  }
  function cmTable(B, m) {
    var p = B.P, K = p.classes.length;
    if (K === 2) {
      var P1 = p.pos, N0 = 1 - p.pos, c = m.cm, tp = c[P1][P1], fn = c[P1][N0], fp = c[N0][P1], tn = c[N0][N0];
      function cell(v, rowT, lab, ok) { return '<td class="' + (ok ? 'ml-ok2' : 'ml-bad2') + '"><b>' + v + '</b><small>' + lab + ' · ' + pct(rowT ? v / rowT : 0) + ' of row</small></td>'; }
      return '<table class="ml-cm"><thead><tr><th rowspan="2" colspan="2"></th><th colspan="2">PREDICTED</th></tr><tr><th>' + esc(p.classes[P1]) + '</th><th>' + esc(p.classes[N0]) + '</th></tr></thead><tbody>' +
        '<tr><th rowspan="2" class="vt">ACTUAL</th><th>' + esc(p.classes[P1]) + '</th>' + cell(tp, tp + fn, 'TP', true) + cell(fn, tp + fn, 'FN', false) + '</tr>' +
        '<tr><th>' + esc(p.classes[N0]) + '</th>' + cell(fp, fp + tn, 'FP', false) + cell(tn, fp + tn, 'TN', true) + '</tr></tbody></table>';
    }
    var h = '<div class="citw"><table class="ml-cm mk"><thead><tr><th>Actual ↓ · Predicted →</th>' + p.classes.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '<th>Recall</th></tr></thead><tbody>';
    m.cm.forEach(function (row, k) { var t = row.reduce(function (a, b) { return a + b; }, 0); h += '<tr><th>' + esc(p.classes[k]) + '</th>' + row.map(function (v, j) { return '<td class="' + (j === k ? 'ml-ok2' : v ? 'ml-bad2' : '') + '">' + v + '</td>'; }).join('') + '<td>' + pct(t ? row[k] / t : 0) + '</td></tr>'; });
    return h + '</tbody></table></div>';
  }
  function renderEval() {
    var box = $('evwork'), out = $('evout');
    if (!BUILT.length) { box.innerHTML = '<p class="muted">No model yet. Build one in <b>Build a model</b>, <b>All models</b> or <b>Ensemble learning</b>, then evaluate it here.</p>'; out.hidden = true; return; }
    if (EV >= BUILT.length || EV < 0) EV = BUILT.length - 1;
    var B = BUILT[EV], p = B.P;
    box.innerHTML = '<div class="ml-evh"><label class="ml-inl">Model <select id="evsel">' + BUILT.map(function (b, i) { return '<option value="' + i + '"' + (i === EV ? ' selected' : '') + '>' + esc(b.name) + ' → ' + esc(b.target) + '</option>'; }).join('') + '</select></label>' +
      (p.task === 'bin' ? '<label class="ml-inl ml-thr">Threshold <input id="evthr" type="range" min="0.05" max="0.95" step="0.05" value="' + B.thr + '"><b id="evthrv">' + B.thr.toFixed(2) + '</b><span class="muted">probability ≥ threshold → ' + esc(p.classes[p.pos]) + '</span></label>' : '') + '</div>';
    evalOut();
  }
  // ---------- evaluation dashboard (black + one green accent) ----------
  var DG = '#86BC25', DGD = '#26890D';
  function dk(k, tr, te, formula, v, vt, lowGood) {  // v, vt: Testing / Training on 0..1 for the bar
    var bar = v == null ? '' : '<div class="dl-bar"><i style="width:' + Math.max(0, Math.min(1, v)) * 100 + '%"></i>' + (vt == null ? '' : '<em style="left:' + Math.max(0, Math.min(1, vt)) * 100 + '%" title="Training"></em>') + '</div>';
    return '<div class="dl-k"><p>' + k + '</p><b' + (String(te).length > 8 ? ' class="sm"' : '') + '>' + te + '</b>' + bar + '<span>Training <b>' + tr + '</b></span><small>' + formula + '</small></div>';
  }
  function dcm(B, m, small) {
    var p = B.P; if (p.classes.length !== 2) return cmTable(B, m);
    var P1 = p.pos, N0 = 1 - p.pos, c = m.cm, tp = c[P1][P1], fn = c[P1][N0], fp = c[N0][P1], tn = c[N0][N0], A = esc(p.classes[P1]), Z = esc(p.classes[N0]);
    function cell(v, t, lab, name, ok, act) { var r = t ? v / t : 0; return '<div class="dl-c' + (ok ? ' ok' : '') + '" style="' + (ok ? '--a:' + (0.15 + 0.85 * r).toFixed(2) : '') + '"><span>' + lab + ' · ' + name + '</span><b>' + v.toLocaleString('en-US') + '</b><small>' + pct(r) + ' of actual ' + act + '</small></div>'; }
        return '<div class="dl-cm' + (small ? ' sm' : '') + '"><i></i><p class="ph">Predicted ' + A + '</p><p class="ph">Predicted ' + Z + '</p>' +
      '<p class="ah">Actual ' + A + '</p>' + cell(tp, tp + fn, 'TP', 'caught', true, A) + cell(fn, tp + fn, 'FN', 'missed', false, A) +
      '<p class="ah">Actual ' + Z + '</p>' + cell(fp, fp + tn, 'FP', 'false alarm', false, Z) + cell(tn, fp + tn, 'TN', 'correct', true, Z) + '</div>';
  }
  function droc(B, M) {  // the ROC curve plus the point of the current threshold on it
    var W = 460, H = 340, L = 46, T = 14, w = W - L - 16, h = H - T - 44;
    function x(v) { return (L + v * w).toFixed(1); } function y(v) { return (T + h - v * h).toFixed(1); }
    function path(pts) { return pts.map(function (q, i) { return (i ? 'L' : 'M') + x(q[0]) + ' ' + y(q[1]); }).join(''); }
    var g = '';
    for (var k = 0; k <= 5; k++) { var v = k / 5; g += '<line x1="' + L + '" x2="' + (L + w) + '" y1="' + y(v) + '" y2="' + y(v) + '" stroke="#EDEDED"/><text x="' + (L - 7) + '" y="' + (+y(v) + 4) + '" text-anchor="end">' + v.toFixed(1) + '</text><text x="' + x(v) + '" y="' + (T + h + 17) + '" text-anchor="middle">' + v.toFixed(1) + '</text>'; }
    var mk = '';
    if (B.P.task === 'bin') {
      var fx = 1 - M.test.Specificity, ty = M.test.Recall, ftx = 1 - M.train.Specificity, tty = M.train.Recall, lx = +x(fx) + 14, right = fx > 0.55;
      mk = '<line x1="' + x(fx) + '" y1="' + y(ty) + '" x2="' + x(fx) + '" y2="' + y(0) + '" stroke="#000" stroke-dasharray="3 3"/><line x1="' + x(0) + '" y1="' + y(ty) + '" x2="' + x(fx) + '" y2="' + y(ty) + '" stroke="#000" stroke-dasharray="3 3"/>' +
        '<circle cx="' + x(ftx) + '" cy="' + y(tty) + '" r="5" fill="#fff" stroke="#8C8C8C" stroke-width="2"/>' +
        '<circle cx="' + x(fx) + '" cy="' + y(ty) + '" r="8" fill="' + DG + '" stroke="#000" stroke-width="2"/>' +
        '<g class="dl-tag" transform="translate(' + (right ? +x(fx) - 212 : lx) + ' ' + Math.min(Math.max(+y(ty) + 14, T + 6), T + h - 58) + ')"><rect width="198" height="52" fill="#000"/><text x="10" y="20" fill="#fff" font-weight="700">threshold ' + B.thr.toFixed(2) + '</text><text x="10" y="40" fill="' + DG + '">Recall ' + pct(ty) + ' · FPR ' + pct(fx) + '</text></g>';
    }
    return '<svg class="dl-roc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="ROC curve with the current threshold">' + g +
      '<line x1="' + x(0) + '" y1="' + y(0) + '" x2="' + x(1) + '" y2="' + y(1) + '" stroke="#BDBDBD" stroke-dasharray="5 4"/>' +
      '<path d="' + path(B.M.train.roc) + '" fill="none" stroke="#8C8C8C" stroke-width="2" stroke-dasharray="6 3"/><path d="' + path(B.M.test.roc) + '" fill="none" stroke="' + DGD + '" stroke-width="3"/>' + mk +
      '<text x="' + (L + w / 2) + '" y="' + (H - 6) + '" text-anchor="middle" class="ax">False positive rate (1 − Specificity)</text><text transform="translate(12 ' + (T + h / 2) + ') rotate(-90)" text-anchor="middle" class="ax">True positive rate (Recall)</text></svg>' +
      '<p class="dl-leg"><span><i style="background:' + DGD + '"></i>Testing · AUC ' + f2(B.M.test.AUC) + '</span><span><i style="background:#8C8C8C"></i>Training · AUC ' + f2(B.M.train.AUC) + '</span><span><i style="background:#BDBDBD"></i>random · AUC 0.5</span>' + (B.P.task === 'bin' ? '<span><i class="dot"></i>current threshold</span>' : '') + '</p>';
  }
  function evalOut() {
    var out = $('evout'), B = BUILT[EV], p = B.P;
    var M = p.task === 'bin' ? ML.metrics(p, B.pr, B.thr) : B.M, tr = M.train, te = M.test, h;
    var gap = p.task === 'reg' ? tr.R2 - te.R2 : tr.AUC - te.AUC, over = gap > (p.task === 'reg' ? 0.1 : 0.05);
    var head = p.task === 'reg' ? ['R² Testing', f2(te.R2), 'RMSE ' + f2(te.RMSE, 1)] : ['ROC AUC Testing', f2(te.AUC), 'Accuracy ' + pct(te.Accuracy) + ' · Recall ' + pct(te.Recall)];
    h = '<div class="dl"><div class="dl-hd"><div><p class="dl-ey">Model performance<i></i></p><h3>' + esc(B.name) + '</h3><p class="dl-sub">Target <b>' + esc(B.target) + '</b> · ' + (p.task === 'reg' ? 'regression' : p.task === 'bin' ? 'binary classification · threshold <b>' + B.thr.toFixed(2) + '</b>' : 'multi-class classification') + ' · large numbers = Testing</p></div>' +
      '<div class="dl-hk"><p>' + head[0] + '</p><b>' + head[1] + '</b><span>' + head[2] + '</span></div><div class="dl-hk"><p>Training vs Testing</p><b class="' + (over ? 'warn' : '') + '">' + (over ? 'Overfit' : 'Stable') + '</b><span>gap ' + f2(gap) + (p.task === 'reg' ? ' in R²' : ' in AUC') + '</span></div></div>';
    if (p.task === 'reg') {
      var r2 = function (v) { return Math.max(0, v); };
      h += '<div class="dl-ks">' + dk('MAE', f2(tr.MAE, Math.abs(tr.MAE) < 10 ? 3 : 1), f2(te.MAE, Math.abs(te.MAE) < 10 ? 3 : 1), 'mean |actual − predicted|') + dk('MSE', Math.round(tr.MSE).toLocaleString('en-US'), Math.round(te.MSE).toLocaleString('en-US'), 'mean (actual − predicted)²') + dk('RMSE', f2(tr.RMSE, Math.abs(tr.RMSE) < 10 ? 3 : 1), f2(te.RMSE, Math.abs(te.RMSE) < 10 ? 3 : 1), '√MSE · target units') + dk('R²', f2(tr.R2), f2(te.R2), '1 − SSE / SST', r2(te.R2), r2(tr.R2)) + dk('MAPE', f2(tr.MAPE, 1) + '%', f2(te.MAPE, 1) + '%', 'mean |error / actual|') + '</div>';
      h += '<div class="dl-g2"><section class="dl-p"><p class="dl-pt">Actual vs predicted · Testing</p>' + scatter(B).replace(/#188CE5/g, DGD).replace(/#C0283E/g, '#000').replace('ml-roc', 'dl-roc').replace('ml-leg', 'dl-leg') + '</section><section class="dl-p"><p class="dl-pt">Key insights</p><ol class="dl-ins">' +
        '<li><b>' + f2(te.MAE, 1) + '</b><span>average distance between prediction and actual ' + esc(B.target) + ' (MAE).</span></li>' +
        '<li><b>' + f2(te.RMSE, 1) + '</b><span>RMSE weighs big errors more, so RMSE ≥ MAE; a big gap means a few large errors.</span></li>' +
        '<li><b>' + pct(te.R2) + '</b><span>of the variation of ' + esc(B.target) + ' is explained on the Testing rows (R²).</span></li>' +
        '<li><b>' + (over ? 'Overfit' : 'Stable') + '</b><span>' + (over ? 'Training R² (' + f2(tr.R2) + ') is much higher than Testing: the model memorises the training rows.' : 'Training and Testing are close: no strong overfitting.') + '</span></li></ol></section></div>';
    } else {
      var bin = p.task === 'bin';
      h += '<div class="dl-ks">' + dk('Accuracy', pct(tr.Accuracy), pct(te.Accuracy), '(TP + TN) / all', te.Accuracy, tr.Accuracy) + dk('Precision', pct(tr.Precision), pct(te.Precision), bin ? 'TP / (TP + FP)' : 'mean over classes', te.Precision, tr.Precision) + dk('Recall', pct(tr.Recall), pct(te.Recall), bin ? 'TP / (TP + FN)' : 'mean over classes', te.Recall, tr.Recall) + dk('F1 score', pct(tr.F1), pct(te.F1), '2·P·R / (P + R)', te.F1, tr.F1) +
        (bin ? dk('Specificity', pct(tr.Specificity), pct(te.Specificity), 'TN / (TN + FP)', te.Specificity, tr.Specificity) : '') + dk('ROC AUC', f2(tr.AUC), f2(te.AUC), 'area under ROC', te.AUC, tr.AUC) + dk('Gini', f2(tr.Gini), f2(te.Gini), '2 · AUC − 1', te.Gini, tr.Gini) + '</div>';
      h += '<div class="dl-g2"><section class="dl-p"><p class="dl-pt">Confusion matrix · Testing</p>' + dcm(B, te) + '<p class="dl-pt" style="margin-top:22px">Confusion matrix · Training</p>' + dcm(B, tr, true) + '</section>' +
        '<section class="dl-p"><p class="dl-pt">ROC curve' + (p.task === 'multi' ? ' · ' + esc(p.classes[0]) + ' vs the rest' : ' · the dot is the current threshold') + '</p>' + droc(B, M) + '</section></div>';
      if (bin) {
        var P1 = esc(p.classes[p.pos]);
        h += '<section class="dl-p dl-pi"><p class="dl-pt">Key insights</p><ol class="dl-ins row">' +
          '<li><b>' + pct(te.Precision) + '</b><span>of the rows called <i>' + P1 + '</i> really are ' + P1 + ' (Precision).</span></li>' +
          '<li><b>' + pct(te.Recall) + '</b><span>of all real ' + P1 + ' rows are found (Recall). Lower the threshold → the dot moves up-right: more Recall, more false alarms.</span></li>' +
          '<li><b>' + f2(te.AUC) + '</b><span>AUC: chance that a random ' + P1 + ' row scores higher than a random other row (0.5 = guessing). The whole curve does not depend on the threshold.</span></li>' +
          (te.Accuracy > 0.8 && te.Recall < 0.4 ? '<li><b>Watch</b><span>Accuracy is high but Recall is low: with few ' + P1 + ' rows, “always No” is already accurate. Judge by Recall, F1, AUC.</span></li>' : '') + '</ol></section>';
      }
    }
    out.innerHTML = h + '</div>'; out.hidden = false;
  }

  // ---------- tools: open one at a time ----------
  var TOOLS = { mbbtn: ['mbpanel', 'mbout'], ensbtn: ['enspanel', 'ensout'], evbtn: ['evpanel', 'evout'] };
  // Build a model shows four steps: 1 Prepare data · 2 Target, features, partition · 3 Compare all models · 4 Choose an algorithm
  var MBX = ['mbh1', 'appanel', 'mbh2', 'mbh3', 'allpanel', 'mbh4'];
  function openTool(id) {
    Object.keys(TOOLS).forEach(function (k) { var on = k === id && $(TOOLS[k][0]).hidden; $(k).setAttribute('aria-expanded', on ? 'true' : 'false'); $(TOOLS[k][0]).hidden = !on; if (!on) $(TOOLS[k][1]).hidden = true; });
    var any = !$(TOOLS[id][0]).hidden; $('s3setup').hidden = !any || id === 'evbtn';
    var mb = !$('mbpanel').hidden; MBX.forEach(function (k) { if ($(k)) $(k).hidden = !mb; }); if (!mb) $('allout').hidden = true;
    if (!any) return;
    if (id !== 'evbtn') renderSetup();
    refreshTools();
    if (id === 'mbbtn' && ALL && ALL.target === S.target) renderRank();
    setTimeout(function () { ($(id === 'evbtn' ? 'evpanel' : id === 'mbbtn' ? 'mbh1' : 's3setup')).scrollIntoView({ behavior: 'smooth', block: id === 'mbbtn' ? 'start' : 'nearest' }); }, 30);
  }
  function refreshTools() {
    if (!$('mbpanel').hidden) renderBuild();
    if (!$('allpanel').hidden) renderAll();
    if (!$('enspanel').hidden) renderEns();
    if (!$('evpanel').hidden) renderEval();
  }
  function setName() { var s = site(); if (!s || !$('s3dsname')) return; $('s3dsname').textContent = s.dsName() + (s.sample() ? ' (sample)' : ''); }

  function handOver(file) {
    if (!file) return; var inp = $('upfile');
    try { var dt = new DataTransfer(); dt.items.add(file); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); }
    catch (e) { $('s3msg').textContent = 'Could not read this file here. Upload it in Session 1 › Data.'; }
  }
  function mount() {
    if (!$('sess3') || !$('mbbtn') || !window.ML) return;
    var wait = setInterval(function () {
      if (!site() || !site().table) return; clearInterval(wait);
      site().onData(function () { ver++; P = null; setName(); if (!$('s3setup').hidden) { renderSetup(); if (!busy) refreshTools(); } });
      setName();
    }, 100);
    $('s3file').addEventListener('change', function () { handOver(this.files && this.files[0]); this.value = ''; });
    var drop = $('s3drop');
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('drag'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('drag'); }); });
    drop.addEventListener('drop', function (e) { handOver(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });
    $('s3sample').addEventListener('click', function () { $('b-sample').click(); $('s3msg').textContent = 'Using the HR sample data.'; });
    Object.keys(TOOLS).forEach(function (k) { $(k).addEventListener('click', function () { openTool(k); }); });
    var setup = $('s3setup');
    setup.addEventListener('change', onSetup);
    setup.addEventListener('input', function (e) { if (e.target.id === 's3fsearch') { var q = e.target.value.toLowerCase(); $('s3flist').querySelectorAll('label').forEach(function (l) { l.hidden = q && l.textContent.toLowerCase().indexOf(q) < 0; }); } else if (e.target.id === 's3train') onSetup(e); });
    setup.addEventListener('click', function (e) { var b = e.target.closest('[data-fs]'); if (!b) return; var all = b.getAttribute('data-fs') === 'all'; $('s3flist').querySelectorAll('label:not([hidden]) input').forEach(function (c) { c.checked = all; S.feats[c.value] = all; }); countF(); });
    var sess = $('sess3');
    sess.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-algo]')) && !b.disabled) { S.algo = b.getAttribute('data-algo'); renderBuild(); return; }
      if ((b = e.target.closest('[data-reset]'))) { var id = b.getAttribute('data-reset') === 'p' && !$('enspanel').hidden ? S.ens : S.algo; S.prm[id] = ML.defaults(id); refreshTools(); return; }
      if (e.target.closest('#mbgo')) return predictSingle();
      if (e.target.closest('#allgo')) return buildAll();
      if (e.target.closest('#ensgo')) return predictEns();
      if ((b = e.target.closest('[data-rank]'))) { S.rankBy = b.getAttribute('data-rank'); renderAll(); renderRank(); return; }
      if ((b = e.target.closest('[data-on]'))) { S.rankOn = b.getAttribute('data-on'); renderAll(); renderRank(); return; }
      if ((b = e.target.closest('[data-ens]')) && !b.disabled) { S.ens = b.getAttribute('data-ens'); renderEns(); return; }
      if ((b = e.target.closest('[data-ml]'))) {
        var a = b.getAttribute('data-ml');
        if (a === 'open') { var f = $('b-full'); if (f) f.click(); }
        if (a === 'eval') { EV = +b.getAttribute('data-k'); openEval(); }
        if (a === 'addpred') { var B = ALL.list[+b.getAttribute('data-i')]; if (BUILT.indexOf(B) < 0) BUILT.push(B); addColumns(B); b.textContent = '✓ Added'; }
        if (a === 'tree') TreeView.open(BUILT[+b.getAttribute('data-k')]);
        if (a === 'treeall') TreeView.open(ALL.list[+b.getAttribute('data-i')]);
        if (a === 'evall') { var B2 = ALL.list[+b.getAttribute('data-i')]; if (BUILT.indexOf(B2) < 0) BUILT.push(B2); EV = BUILT.indexOf(B2); openEval(); }
      }
    });
    sess.addEventListener('change', function (e) {
      var t = e.target, k;
      if ((k = t.getAttribute('data-p'))) { var id = !$('enspanel').hidden ? S.ens : S.algo, st = S.prm[id] || (S.prm[id] = ML.defaults(id)); st[k] = t.tagName === 'SELECT' ? t.value : +t.value; }
      if ((k = t.getAttribute('data-eo'))) { S.ensOpt[k] = t.tagName === 'SELECT' ? t.value : +t.value; if (k === 'base') { /* keep */ } }
      if ((k = t.getAttribute('data-em'))) S.ensOpt.models[k] = t.checked;
      if ((k = t.getAttribute('data-all'))) S.allSel[k] = t.checked;
      if (t.id === 'evsel') { EV = +t.value; renderEval(); }
    });
    sess.addEventListener('input', function (e) { if (e.target.id === 'evthr') { var B = BUILT[EV]; B.thr = +e.target.value; $('evthrv').textContent = B.thr.toFixed(2); evalOut(); } });
    // the Data steps bar lives in the session that is showing
    var bar = $('stepsbar'), slot2 = bar && bar.parentNode, slot3 = $('stepslot3');
    function place() { if (!bar || !slot3) return; if (!sess.hidden) slot3.appendChild(bar); else if (bar.parentNode !== slot2 && slot2) slot2.insertBefore(bar, $('cipanel')); }
    new MutationObserver(place).observe(sess, { attributes: true, attributeFilter: ['hidden'] }); place();
  }
  function openEval() { if ($('evpanel').hidden) openTool('evbtn'); else renderEval(); setTimeout(function () { $('evpanel').scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 40); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
