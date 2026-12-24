/* Session 3 · Machine learning in the Statistics Lab.
   One shared setup (target, features, Training / Testing partition) and four tools, one open at a time:
   Build a model (one algorithm → Predict adds the prediction columns to the data), All models (every algorithm for the
   target, ranked by the metric you choose), Ensemble learning (Bagging, Random Forest, Boosting, Voting) and
   Evaluate (MAE, MSE, RMSE, R², MAPE · Accuracy, Precision, Recall, F1, confusion matrix, ROC, AUC, Gini).
   The models themselves are in ml.js. */
(function () {
  'use strict';
  // one page per session: Session 3 (ids as written) and Session 4 (the same tools, ids with the prefix "x4", plus
  // hyperparameter tuning and deployment). I(id) gives the id on this page; data-wide elements keep theirs.
  var GLOBAL = { 'b-full': 1, upfile: 1, 'b-sample': 1, stepsbar: 1, cipanel: 1, appanel: 1, apwork: 1 };
  function page(cfg) {
  function I(id) { return GLOBAL[id] ? id : id === 'sess3' ? cfg.sess : cfg.pre + id; }
  function $(id) { return document.getElementById(I(id)); }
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
    var h = '<div class="dpcol"><div class="dph"><p class="dpk">TARGET</p></div><select id="' + I('s3target') + '\" class="dgsel" aria-label="Target">' +
      cs.map(function (c) { return '<option' + (c.name === S.target ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select>';
    if (task === 'reg') h += cfg.s4 ? '' : '<p class="ml-task"><b>Numerical target</b> · ' + tc.k + ' different values → <b>Regression models</b></p>';
    else {
      var L = levels(S.target); if (task === 'bin' && (S.pos == null || L.indexOf(S.pos) < 0)) S.pos = L.indexOf('Yes') >= 0 ? 'Yes' : L[L.length - 1];
      if (!cfg.s4) h += '<p class="ml-task"><b>Categorical target</b> · ' + L.length + ' classes (' + esc(L.slice(0, 6).join(', ')) + (L.length > 6 ? ' …' : '') + ') → <b>Classification models</b></p>';
      if (task === 'bin') h += '<label class="ml-inl">Positive class <select id="' + I('s3pos') + '\">' + L.map(function (v) { return '<option' + (v === S.pos ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('') + '</select></label>' + (cfg.s4 ? '' : '<p class="muted ml-hint">The class you want to find (e.g. Attrition = Yes). Precision, Recall, ROC and the probability column use it.</p>');
    }
    h += '<div class="dph" style="margin-top:16px"><p class="dpk">PARTITION</p></div><div class="ml-part"><label>Training <input id="' + I('s3train') + '\" type="number" min="50" max="95" step="5" value="' + S.train + '"> %</label><span>Testing <b id="' + I('s3test') + '\">' + (100 - S.train) + '</b> %</span><label>Seed <input id="' + I('s3seed') + '\" type="number" min="0" step="1" value="' + S.seed + '"></label></div>' +
      (cfg.s4 ? '' : '<p class="muted ml-hint">Models learn on the Training rows and are checked on the Testing rows they never saw (SPSS: Partition node). The same seed gives the same split.</p>') + '</div>';
    var fs = cs.filter(function (c) { return c.name !== S.target; });
    h += '<div class="dpcol"><div class="dph"><p class="dpk">FEATURES (INPUTS)</p><div class="dpa"><button type="button" class="lnk" data-fs="all">Select all</button><button type="button" class="lnk" data-fs="none">Clear</button></div></div>' +
      '<input id="' + I('s3fsearch') + '\" type="search" class="dps" placeholder="Search features…" aria-label="Search features"><div id="' + I('s3flist') + '\" class="chks">' +
      fs.map(function (c) { var lk = S.leaks[c.name]; return '<label' + (lk ? ' class="ml-leak" title="Left out: ' + esc(lk) + '"' : '') + '><input type="checkbox" value="' + esc(c.name) + '"' + (S.feats[c.name] ? ' checked' : '') + '><span>' + esc(c.name) + '</span>' + (c.numeric ? '' : '<em>cat</em>') + (lk ? '<em class="lk">leaks target</em>' : '') + '</label>'; }).join('') + '</div>';
    var nl = Object.keys(S.leaks).length;
    h += '<p class="muted ml-hint"' + (cfg.s4 ? ' hidden' : '') + ' id="' + I('s3fcount') + '\">' + chosenFeats().length + ' of ' + fs.length + ' features' + (nl ? ' · <b>' + nl + ' left out</b>: model outputs or columns that give the target away (' + esc(Object.keys(S.leaks).slice(0, 4).join(', ')) + (nl > 4 ? ' …' : '') + ')' : '') + '. ID columns and columns with one value are not listed.</p></div>';
    box.innerHTML = h;
  }
  function onSetup(e) {
    var t = e.target;
    if (t.id === I('s3target')) { S.target = t.value; S.featsFor = null; S.pos = null; S.algo = null; renderSetup(); refreshTools(); return; }
    if (t.id === I('s3pos')) { S.pos = t.value; return; }
    if (t.id === I('s3train')) { S.train = Math.max(50, Math.min(95, +t.value || 70)); $('s3test').textContent = 100 - S.train; return; }
    if (t.id === I('s3seed')) { S.seed = Math.max(0, Math.round(+t.value || 0)); return; }
    if (t.type === 'checkbox' && t.closest('#' + I('s3flist'))) { S.feats[t.value] = t.checked; countF(); }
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
      return '<label><span>' + esc(q.label) + (cfg.s4 && PDESC[q.k] ? '<small class="pdesc">' + esc(PDESC[q.k]) + '</small>' : '') + '</span>' + inp + '</label>';
    }).join('') + '<button type="button" class="lnk" data-reset="' + prefix + '">Default values</button></div>';
  }
  function renderBuild() {
    var task = taskOf(), A = ML.algosFor(task);
    if (!S.algo || !A.some(function (a) { return a.id === S.algo; })) S.algo = task === 'reg' ? 'linreg' : 'logit';
    var h = '<div class="ml-two">' + algoList('cls', task) + algoList('reg', task) + '</div>';
    if (!cfg.s4) h += '<div class="ml-opt"><p class="dpk">OPTIONS · ' + esc(ML.algo(S.algo).name.toUpperCase()) + '</p>' + paramForm(S.algo, S.prm, 'p') + '</div>';
    if (cfg.s4) {
      h += '<div id="' + I('tnwrap') + '">' + tuneUI(S.algo) + '</div>';
      h += '<div class="dpfoot"><p id="' + I('mbmsg') + '" class="err" role="alert"></p><div class="tn-bar" id="' + I('tnbar') + '" hidden><i></i></div><span style="margin-left:auto"></span><button id="' + I('mbgo') + '" type="button" class="btn">' + runLabel() + '</button></div>';
    } else h += '<div class="dpfoot"><p id="' + I('mbmsg') + '\" class="err" role="alert"></p><button id="' + I('mbgo') + '\" type="button" class="btn" style="margin-left:auto">Predict →</button></div>';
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
    var pr = ML.scoreAll(p, m), M = ML.metrics(p, pr), T = table();
    return { P: p, m: m, pr: pr, M: M, ms: Math.round(performance.now() - t0), spec: spec, name: spec.name, short: spec.short, target: S.target, thr: 0.5,
      snap: { head: T.head.slice(), rows: T.rows, name: T.name }, setup: { train: S.train, seed: S.seed, pos: S.pos }, at: Date.now() };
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
    h += '<div class="dup-act"><button type="button" class="btn" data-ml="open">Open data with predictions ↗</button>' + (cfg.s4 ? '' : '<button type="button" class="btn ghostb" data-ml="eval" data-k="' + BUILT.indexOf(B) + '">Evaluate this model →</button>') + '' + (window.TreeView && TreeView.has(B) ? '<button type="button" class="btn ghostb" data-ml="tree" data-k="' + BUILT.indexOf(B) + '">🌳 Tree</button>' : '') + '</div>';
    if (cfg.s4 && B.cv) h = h.replace('<div class="dup-act">', '<p class="tf-cv">Cross-validation on Training (' + B.cv.k + ' folds): <b>' + B.cv.label + ' ' + fmtP(B.cv.mean) + ' ± ' + fmtP(B.cv.sd) + '</b> · folds: ' + B.cv.scores.map(fmtP).join(', ') + '</p><div class="dup-act">');
    if (cfg.s4) h = h.replace('<div class="dup-act">', '<div class="dup-act"><button type="button" class="btn ghostb" data-ml="deploy" data-k="' + BUILT.indexOf(B) + '">' + (DEP.indexOf(B) >= 0 ? '✓ In deployment' : '＋ Add to deployment') + '</button>') + (B.tunedFrom ? '<div class="dl dl-in">' + impact(B) + '</div>' : '');
    h += importance(B.m.imp);
    var o = $(outId); o.innerHTML = h; o.hidden = false; setTimeout(function () { o.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
  }
  function predictSingle() {
    var msg = $('mbmsg'), err = check(); msg.textContent = err; if (err || busy) return;
    var a = ML.algo(S.algo), prm = Object.assign({}, S.prm[S.algo] || ML.defaults(S.algo));
    busy = true; $('mbgo').textContent = 'Building ' + a.name + '…'; $('mbgo').disabled = true;
    later(function () {
      try {
        var B = run({ kind: 'single', id: a.id, prm: prm, name: a.name, short: a.short }), def = ML.defaults(a.id);
        // Session 4: options changed by hand → the default model too, so Evaluate can show what the change did
        if (cfg.s4 && Object.keys(prm).some(function (k) { return String(prm[k]) !== String(def[k]); })) {
          var B0 = run({ kind: 'single', id: a.id, prm: def, name: a.name + ' · default', short: a.short + 'def' }); B.tunedFrom = B0; B.name = a.name + ' · tuned by hand'; B.short = a.short + 'hand'; BUILT.push(B0);
        }
        if (cfg.s4) B.cv = cvCheck(B);
        BUILT.push(B); addColumns(B); result(B, 'mbout');
      }
      catch (e) { msg.textContent = 'Could not build the model: ' + e.message; }
      busy = false; var g = $('mbgo'); if (g) { g.textContent = cfg.s4 ? runLabel() : 'Predict →'; g.disabled = false; }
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
    h += '<div class="dpfoot"><p id="' + I('allmsg') + '\" class="err" role="alert"></p><button id="' + I('allgo') + '\" type="button" class="btn" style="margin-left:auto">Build all models →</button></div>';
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
      ok.map(function (B, i) { var k = BUILT.indexOf(B); return '<tr class="' + (i === 0 ? 'best' : '') + '"><td>' + (i + 1) + '</td><td><b>' + esc(B.name) + '</b>' + (i === 0 ? ' <span class="ml-badge">best</span>' : '') + '</td>' + show.map(function (key) { return '<td class="' + (key === rk[0] ? 'sel' : '') + '">' + fmt(key, metricVal(B, key, S.rankOn)) + '</td>'; }).join('') + '<td class="muted">' + fmt(rk[0], metricVal(B, rk[0], S.rankOn === 'test' ? 'train' : 'test')) + '</td><td class="muted">' + (B.ms < 1000 ? B.ms + ' ms' : (B.ms / 1000).toFixed(1) + ' s') + '</td><td class="ml-rowb"><button type="button" class="lnk" data-ml="addpred" data-i="' + ALL.list.indexOf(B) + '">Add predictions</button><button type="button" class="lnk" data-ml="evall" data-i="' + ALL.list.indexOf(B) + '">Evaluate</button>' + (window.TreeView && TreeView.has(B) ? '<button type="button" class="lnk" data-ml="treeall" data-i="' + ALL.list.indexOf(B) + '">Tree</button>' : '') + (cfg.s4 ? '<button type="button" class="lnk" data-ml="depall" data-i="' + ALL.list.indexOf(B) + '">' + (DEP.indexOf(B) >= 0 ? '✓ Deployed' : 'Deploy') + '</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>';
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
    ['voting', 'Voting', 'different models vote (classes) or are averaged (numbers)']
  ];
  // Session 4 shows three families only: Bagging, Boosting (gradient boosting, any target) and Voting
  var ENS4 = [ENS[0], ['gb', 'Boosting', 'models in sequence · each one corrects the errors of the ones before'], ENS[4]];
  function renderEns() {
    var task = taskOf(), reg = task === 'reg', A = ML.algosFor(task), o = S.ensOpt;
    if (cfg.s4 && (S.ens === 'rf' || S.ens === 'ada')) S.ens = 'bagging';
    if (reg && S.ens === 'ada') S.ens = 'bagging';
    if (S.ens === 'stacking') S.ens = 'voting';
    if (!o.base || !A.some(function (a) { return a.id === o.base; })) o.base = 'tree';
    if (!o.models || o.modelsFor !== task) { o.models = reg ? { linreg: 1, rf: 1, gb: 1 } : { logit: 1, rf: 1, gb: 1 }; o.modelsFor = task; }
    var h = '<div class="ml-two"><div><p class="dpk">ENSEMBLE METHOD</p><div class="pr-methods ml-algos">' + (cfg.s4 ? ENS4 : ENS).map(function (e) { var dis = reg && e[0] === 'ada'; return '<button type="button" data-ens="' + e[0] + '" class="' + (S.ens === e[0] ? 'on' : '') + '"' + (dis ? ' disabled title="AdaBoost here is for classification"' : '') + '><b>' + e[1] + '</b><span>' + e[2] + '</span></button>'; }).join('') + '</div></div><div class="ml-opt">' + (cfg.s4 ? '<button type="button" class="btn ghostb c4-optb" data-ensopt aria-expanded="' + !!S.ensShow + '">Options ' + (S.ensShow ? '▴' : '▾') + '</button><div' + (S.ensShow ? '' : ' hidden') + '>' : '') + '<p class="dpk">OPTIONS · ' + (cfg.s4 ? ENS4 : ENS).filter(function (e) { return e[0] === S.ens; })[0][1].toUpperCase() + '</p>';
    if (S.ens === 'bagging') h += '<div class="ml-prm"><label><span>Base model</span><select data-eo="base">' + A.filter(function (a) { return a.id !== 'rf' && a.id !== 'gb' && a.id !== 'ada'; }).map(function (a) { return '<option value="' + a.id + '"' + (o.base === a.id ? ' selected' : '') + '>' + esc(a.name) + '</option>'; }).join('') + '</select></label><label><span>Number of models</span><input type="number" data-eo="n" min="2" max="100" step="1" value="' + (o.n || 10) + '"></label><label><span>Sample size (% of Training)</span><input type="number" data-eo="sample" min="20" max="100" step="5" value="' + (o.sample || 100) + '"></label></div><p class="muted ml-hint">Each model sees a different bootstrap sample (rows drawn with replacement). Averaging them lowers the variance: best with unstable models like deep trees.</p>';
    else if (S.ens === 'voting' || S.ens === 'stacking') {
      h += '<p class="ml-sub">Base models (choose 2 or more)</p><div class="chks ml-allc">' + A.filter(function (a) { return S.ens !== 'stacking' || a.id !== 'knn' || true; }).map(function (a) { return '<label><input type="checkbox" data-em="' + a.id + '"' + (o.models[a.id] ? ' checked' : '') + '><span>' + esc(a.name) + '</span></label>'; }).join('') + '</div>';
      if (S.ens === 'voting') h += reg ? '<p class="muted ml-hint">Numerical target: the prediction is the average of the models.</p>' : '<div class="ml-prm"><label><span>Voting</span><select data-eo="voting"><option value="soft"' + (o.voting !== 'hard' ? ' selected' : '') + '>soft · average the probabilities</option><option value="hard"' + (o.voting === 'hard' ? ' selected' : '') + '>hard · majority of the classes</option></select></label></div>';
      else h += '<div class="ml-prm"><label><span>Meta model</span><select disabled><option>' + (reg ? 'Linear Regression' : 'Logistic Regression') + '</option></select></label><label><span>Folds (cross-validation)</span><input type="number" data-eo="folds" min="2" max="10" step="1" value="' + (o.folds || 5) + '"></label></div><p class="muted ml-hint">The base models predict each Training row while it is held out (k folds); the meta model learns from those predictions how much to trust each model.</p>';
    } else if (cfg.s4 && S.ens === 'gb') {
      var bb = o.bbase || 'gb';
      h += '<div class="ml-prm"><label><span>Algorithm</span><select data-eo="bbase"><option value="gb"' + (bb === 'gb' ? ' selected' : '') + '>Decision trees · gradient boosting</option>' + A.filter(function (a) { return a.id !== 'rf' && a.id !== 'gb' && a.id !== 'ada'; }).map(function (a) { return '<option value="' + a.id + '"' + (bb === a.id ? ' selected' : '') + '>' + esc(a.name) + ' · AdaBoost</option>'; }).join('') + '</select></label>' + (bb === 'gb' ? '</div>' + paramForm('gb', S.prm, 'p') : '<label><span>Number of models</span><input type="number" data-eo="bn" min="2" max="50" step="1" value="' + (o.bn || 10) + '"></label></div>');
    } else h += paramForm(S.ens, S.prm, 'p') + '<p class="muted ml-hint">' + (S.ens === 'rf' ? 'Features per split: sqrt = √(number of inputs), the usual choice for classification; 1/3 for regression.' : S.ens === 'gb' ? 'A lower learning rate with more trees usually generalises better; depth 2–4 is typical.' : 'Depth 1 = decision stumps, the classic AdaBoost weak learner.') + '</p>';
    if (cfg.s4) h = h.replace(/<p class="muted ml-hint">[\s\S]*?<\/p>/g, '') + '</div>';
    h += '</div></div><div class="dpfoot"><p id="' + I('ensmsg') + '\" class="err" role="alert"></p><button id="' + I('ensgo') + '\" type="button" class="btn" style="margin-left:auto">Predict →</button></div>';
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
    } else if (cfg.s4 && t === 'gb' && o.bbase && o.bbase !== 'gb' && ML.algosFor(taskOf()).some(function (a) { return a.id === o.bbase; })) { spec.type = 'boost'; spec.base = o.bbase; spec.n = +o.bn || 10; spec.params = S.prm[o.bbase]; spec.name = 'Boosting (' + spec.n + ' × ' + ML.algo(o.bbase).name + ')'; spec.short = 'Boost'; }
    else { spec.params = Object.assign({}, S.prm[t] || ML.defaults(t)); spec.name = cfg.s4 && t === 'gb' ? 'Boosting (gradient boosted trees)' : nm; spec.short = ML.algo(t).short; }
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
    box.innerHTML = '<div class="ml-evh"><label class="ml-inl">Model <select id="' + I('evsel') + '\">' + BUILT.map(function (b, i) { return '<option value="' + i + '"' + (i === EV ? ' selected' : '') + '>' + esc(b.name) + ' → ' + esc(b.target) + '</option>'; }).join('') + '</select></label>' +
      (p.task === 'bin' ? '<label class="ml-inl ml-thr">Threshold <input id="' + I('evthr') + '\" type="range" min="0.05" max="0.95" step="0.05" value="' + B.thr + '"><b id="' + I('evthrv') + '\">' + B.thr.toFixed(2) + '</b><span class="muted">probability ≥ threshold → ' + esc(p.classes[p.pos]) + '</span></label>' : '') + '</div>';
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
    if (cfg.s4 && B.tunedFrom) h += impact(B);
    out.innerHTML = h + '</div>'; out.hidden = false;
  }

  // ---------- Session 4: hyperparameter tuning (by hand · Grid Search · Randomized Search) ----------
  // what each option does, shown next to it on the Session 4 page
  var PDESC = {
    varSmoothing: 'small amount added to every variance (number features) · bigger = smoother, safer',
    lapAlpha: 'Laplace smoothing for category features · stops unseen values getting probability 0',
    fitPrior: 'True = class shares learned from the data · False = all classes equally likely at the start',
    maxDepth: 'how many questions in a row a tree may ask · deeper = more detail, more overfitting',
    minLeaf: 'smallest group a leaf may hold · bigger = smoother model, less overfitting',
    nTrees: 'how many trees are combined · more = more stable, slower',
    maxFeatures: 'features each split may look at · fewer = more different trees',
    lr: 'size of each correction step · smaller needs more trees, usually generalises better',
    subsample: 'share of the rows each tree sees · below 1 adds randomness against overfitting',
    colsample: 'share of the features each tree sees',
    lambda: 'L2 penalty on leaf values · bigger = more cautious leaves',
    gamma: 'minimum gain a split must bring · bigger = fewer splits',
    maxLeaves: 'leaves per tree (LightGBM grows the best leaf first)',
    C: 'inverse of the penalty · small C = simpler model, large C = follows the Training rows closely',
    k: 'neighbours that vote · small k = noisy, large k = smooth',
    weights: 'uniform: every neighbour 1 vote · distance: closer neighbours count more',
    epochs: 'passes over the Training rows',
    hidden: 'neurons in the hidden layer · more = more flexible',
    l2: 'penalty on the weights against overfitting',
    alphaSplit: 'p-value a split must beat · smaller = fewer, stronger splits',
    alphaMerge: 'p-value above which categories are merged into one branch',
    alpha: 'penalty strength · bigger = simpler model'
  };
  // values Grid Search tries; Randomized Search draws from the range [smallest, largest] of the same list
  var SPACE = {
    nb: { varSmoothing: '1e-9, 1e-6, 1e-3, 0.1', lapAlpha: '0.1, 0.5, 1, 2', fitPrior: 'True, False' },
    tree: { maxDepth: '3, 5, 8, 12', minLeaf: '1, 5, 20, 50' },
    chaid: { maxDepth: '2, 3, 5, 8', alphaSplit: '0.01, 0.05, 0.1', alphaMerge: '0.01, 0.05, 0.1' },
    logit: { C: '0.01, 0.1, 1, 10, 100' },
    rf: { nTrees: '50, 100, 200', maxDepth: '4, 8, 12, 20', minLeaf: '1, 2, 5, 10', maxFeatures: 'sqrt, log2, 1/3, all' },
    gb: { nTrees: '50, 100, 200', lr: '0.03, 0.1, 0.3', maxDepth: '2, 3, 4', subsample: '0.7, 1' },
    xgb: { nTrees: '50, 100, 200', lr: '0.05, 0.1, 0.3', maxDepth: '3, 4, 6', lambda: '0, 1, 5', gamma: '0, 0.1', subsample: '0.8, 1', colsample: '0.8, 1' },
    lgbm: { nTrees: '50, 100, 200', lr: '0.05, 0.1, 0.3', maxLeaves: '15, 31, 63', minLeaf: '10, 20, 40', lambda: '0, 1', colsample: '0.8, 1' },
    cat: { nTrees: '100, 300', lr: '0.05, 0.1, 0.3', maxDepth: '4, 6, 8', lambda: '1, 3, 10' },
    mlp: { hidden: '8, 16, 32, 64', epochs: '50, 100, 200', lr: '0.001, 0.003, 0.01', l2: '0, 0.0001, 0.001' },
    ada: { nTrees: '25, 50, 100, 200', lr: '0.1, 0.5, 1', maxDepth: '1, 2, 3' },
    knn: { k: '3, 5, 7, 11, 15, 25', weights: 'uniform, distance' },
    svm: { C: '0.01, 0.1, 1, 10', epochs: '20, 40' }
  };
  var TUNE_ON = { nb: ['varSmoothing', 'fitPrior'], tree: ['maxDepth', 'minLeaf'], chaid: ['maxDepth', 'alphaSplit'], logit: ['C'], rf: ['maxDepth', 'minLeaf'], gb: ['lr', 'maxDepth'], xgb: ['lr', 'maxDepth'], lgbm: ['lr', 'maxLeaves'], cat: ['lr', 'maxDepth'], mlp: ['hidden', 'lr'], ada: ['nTrees', 'lr'], knn: ['k', 'weights'], svm: ['C'] };
  var LOGP = { C: 1, lr: 1, alpha: 1, l2: 1, alphaSplit: 1, alphaMerge: 1 };
  var TMET = { reg: [['RMSE', 'RMSE', false], ['MAE', 'MAE', false], ['R2', 'R²', true]], cls: [['AUC', 'AUC', true], ['Accuracy', 'Accuracy', true], ['F1', 'F1 score', true], ['Recall', 'Recall', true]] };
  function tuneState(id) {
    S.tune = S.tune || {}; var t = S.tune[id];
    if (!t) { t = S.tune[id] = { on: {}, vals: {} }; var sp = SPACE[id] || {}; (ML.algo(id).params || []).forEach(function (q) { t.vals[q.k] = parseVals(q, sp[q.k] || String(q.def)); t.on[q.k] = (TUNE_ON[id] || []).indexOf(q.k) >= 0; }); }
    return t;
  }
  function tmet() { var L = TMET[taskOf() === 'reg' ? 'reg' : 'cls']; if (!S.tmetric || !L.some(function (m) { return m[0] === S.tmetric; })) S.tmetric = L[0][0]; return L; }
  function parseVals(q, txt) {
    var parts = String(txt).split(/[,;]+/).map(function (s) { return s.trim(); }).filter(Boolean), out = [];
    parts.forEach(function (v) { if (q.opts) { if (q.opts.indexOf(v) >= 0 && out.indexOf(v) < 0) out.push(v); } else { var x = +v; if (isFinite(x)) { x = Math.min(q.max, Math.max(q.min, x)); if (out.indexOf(x) < 0) out.push(x); } } });
    return out;
  }
  function space(id) { var t = tuneState(id); return ML.algo(id).params.filter(function (q) { return t.on[q.k]; }).map(function (q) { return { k: q.k, q: q, vals: Array.isArray(t.vals[q.k]) ? t.vals[q.k].slice() : parseVals(q, t.vals[q.k]) }; }).filter(function (s) { return s.vals.length; }); }
  function gridOf(sp) { var out = [{}]; sp.forEach(function (s) { var n = []; out.forEach(function (o) { s.vals.forEach(function (v) { var c = Object.assign({}, o); c[s.k] = v; n.push(c); }); }); out = n; }); return out; }
  function randOf(sp, n, seed) {
    var r = ML.rng(seed + 101), out = [], seen = {}, tries = 0;
    while (out.length < n && tries++ < n * 30) {
      var c = {};
      sp.forEach(function (s) {
        if (s.q.opts) { c[s.k] = s.vals[Math.floor(r() * s.vals.length)]; return; }
        var lo = Math.min.apply(null, s.vals), hi = Math.max.apply(null, s.vals), v;
        if (lo === hi) v = lo; else if (LOGP[s.k] && lo > 0) v = Math.exp(Math.log(lo) + r() * (Math.log(hi) - Math.log(lo))); else v = lo + r() * (hi - lo);
        v = s.q.step >= 1 ? Math.round(v) : +v.toPrecision(3); c[s.k] = v;
      });
      var key = JSON.stringify(c); if (!seen[key]) { seen[key] = 1; out.push(c); }
    }
    return out;
  }
  function foldsOf(p, k) { var r = ML.rng(p.seed + 11), a = p.tr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(r() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } var F = []; for (var f = 0; f < k; f++) F.push(a.filter(function (x, q) { return q % k === f; })); return F; }
  function foldScore(p, id, prm, F, f, metric) {
    var val = F[f], trn = []; F.forEach(function (x, g) { if (g !== f) trn = trn.concat(x); });
    var m = ML.fit(p, id, prm, trn, p.seed + f), pr = { pred: new Array(p.n), proba: p.task === 'reg' ? null : new Array(p.n) };
    val.forEach(function (i) { var v = m.score(i); if (p.task === 'reg') pr.pred[i] = v; else { pr.proba[i] = v; var b = 0; for (var c = 1; c < v.length; c++) if (v[c] > v[b]) b = c; pr.pred[i] = b; } });
    var M = p.task === 'reg' ? ML.regMetrics(p.y, pr.pred, val) : ML.clsMetrics(p, pr, val);
    return M[metric];
  }
  function fmtP(v) { return typeof v === 'number' ? (Math.abs(v) >= 100 || v === Math.round(v) ? String(Math.round(v * 1000) / 1000) : String(+v.toPrecision(3))) : String(v); }
  // ---------- Session 4: tuning panel (method buttons · numbered options as filters) ----------
  var OPTV = {
    maxDepth: 'int', minLeaf: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200],
    nTrees: [5, 10, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000],
    lr: [0.0001, 0.0003, 0.0005, 0.001, 0.002, 0.003, 0.005, 0.01, 0.02, 0.03, 0.05, 0.075, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.75, 1, 1.5, 2],
    subsample: [0.3, 0.4, 0.5, 0.6, 0.7, 0.75, 0.8, 0.85, 0.9, 0.95, 1], colsample: [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1],
    lambda: [0, 0.1, 0.5, 1, 2, 3, 5, 10, 20, 50, 100], gamma: [0, 0.01, 0.02, 0.05, 0.1, 0.2, 0.3, 0.5, 1],
    maxLeaves: [2, 4, 8, 15, 16, 31, 32, 63, 64, 127, 255], C: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10, 50, 100, 500, 1000],
    k: 'k', epochs: [5, 10, 20, 30, 40, 50, 60, 80, 100, 120, 150, 200, 300, 500], hidden: [2, 4, 8, 16, 32, 64, 128, 256],
    l2: [0, 0.00001, 0.0001, 0.001, 0.01, 0.1], alphaSplit: [0.001, 0.005, 0.01, 0.02, 0.03, 0.05, 0.075, 0.1, 0.15, 0.2, 0.3, 0.4, 0.5],
    varSmoothing: [1e-12, 1e-11, 1e-10, 1e-9, 1e-8, 1e-7, 1e-6, 1e-5, 1e-4, 1e-3, 1e-2, 0.1], lapAlpha: [0, 0.01, 0.1, 0.5, 1, 2, 5, 10],
    alphaMerge: [0.001, 0.005, 0.01, 0.02, 0.05, 0.1, 0.15, 0.2, 0.3, 0.5], alpha: [0.0001, 0.001, 0.01, 0.1, 0.5, 1, 5, 10, 50, 100, 1000]
  };
  function optList(q) {
    if (q.opts) return q.opts.slice();
    var o = OPTV[q.k], L = [];
    if (o === 'int' || (!o && q.step >= 1 && q.max - q.min <= 30)) { for (var i = Math.ceil(q.min); i <= q.max; i++) L.push(i); }
    else if (o === 'k') { for (var j = Math.max(1, q.min); j <= Math.min(30, q.max); j++) L.push(j); [35, 40, 45, 50, 60, 75, 100].forEach(function (v) { if (v <= q.max) L.push(v); }); }
    else if (o) L = o.filter(function (v) { return v >= q.min && v <= q.max; });
    else { var a = q.min, b = q.max; for (var t = 0; t <= 10; t++) L.push(+(a + (b - a) * t / 10).toPrecision(3)); }
    if (L.indexOf(q.def) < 0) L.push(q.def);
    return L.sort(function (x, y) { return x - y; });
  }
  function tfEsc(v) { return esc(String(v)); }
  function tfFilter(fid, opts, sel, def, single, add) {
    var open = S.tfOpen === fid;
    var chips = sel.length ? sel.map(function (v) { return '<span class="tf-chip' + (String(v) === String(def) ? ' def' : '') + '">' + tfEsc(fmtP(v)) + (single ? '' : '<i data-tf-rm="' + fid + '" data-v="' + tfEsc(v) + '" title="Remove">×</i>') + '</span>'; }).join('') : '<span class="tf-ph">Choose values…</span>';
    var list = opts.map(function (v) { var on = sel.some(function (x) { return String(x) === String(v); }); return '<label class="tf-opt"><input type="' + (single ? 'radio' : 'checkbox') + '" name="' + I('tf') + fid + '" data-tf="' + fid + '" value="' + tfEsc(v) + '"' + (on ? ' checked' : '') + '>' + (String(v) === String(def) ? '<b><u>' + tfEsc(fmtP(v)) + '</u></b>' : tfEsc(fmtP(v))) + '</label>'; }).join('');
    return '<div class="tf' + (open ? ' open' : '') + '"><button type="button" class="tf-btn" data-tf-open="' + fid + '">' + chips + '</button><div class="tf-drop">' +
      '<div class="tf-top"><span>' + (single ? 'one value' : sel.length + ' selected') + ' · <b><u>underlined</u></b> = default</span>' + (single ? '' : '<span><a data-tf-all="' + fid + '">All</a> · <a data-tf-none="' + fid + '">None</a> · <a data-tf-def="' + fid + '">Default</a></span>') + '</div>' +
      '<div class="tf-opts">' + list + '</div>' + (add ? '<div class="tf-add"><input data-tf-in="' + fid + '" placeholder="Type your own value"><button type="button" data-tf-add="' + fid + '">Add</button></div><p class="tf-err" data-tf-err="' + fid + '"></p>' : '') + '</div></div>';
  }
  function tfRow(no, name, code, desc, use, ctrl, hint, off) {
    return '<div class="tf-row' + (off ? ' off' : '') + '"><span class="tf-n">' + no + '</span><div><b>' + esc(name) + '</b>' + (code ? '<code>' + esc(code) + '</code>' : '') + '<small>' + esc(desc) + '</small></div><div>' + use + '</div><div>' + ctrl + '<small class="tf-hint">' + hint + '</small></div></div>';
  }
  // search / check settings are not hyperparameters of the model: plain labelled fields, no number, no row
  function tfRowS(no, name, code, desc, use, ctrl) { return '<div class="tf-si"><p>' + esc(name) + (code ? ' <code>' + esc(code) + '</code>' : '') + '</p>' + ctrl + '</div>'; }
  var SKN = { varSmoothing: 'var_smoothing', lapAlpha: 'alpha', fitPrior: 'fit_prior', maxDepth: 'max_depth', minLeaf: 'min_samples_leaf', nTrees: 'n_estimators', maxFeatures: 'max_features', lr: 'learning_rate', subsample: 'subsample', colsample: 'colsample_bytree', lambda: 'lambda', gamma: 'gamma', maxLeaves: 'num_leaves', C: 'C', k: 'n_neighbors', weights: 'weights', epochs: 'max_iter', hidden: 'hidden_layer_sizes', l2: 'alpha (L2)', alphaSplit: 'alpha split', alphaMerge: 'alpha merge', alpha: 'alpha' };
  function tmode() { return S.tmode || 'hand'; }
  function tuneUI(id) {
    var a = ML.algo(id), m = tmode(), t = tuneState(id), v = S.prm[id] || (S.prm[id] = ML.defaults(id)), L = tmet();
    if (!S.tmetric) S.tmetric = L[0][0];
    var MB = [['hand', 'By hand', 'you set one value per option · one model'], ['grid', 'Grid Search', 'every combination of the ticked values'], ['rand', 'Randomized Search', 'random combinations between the ticked values']];
    var h = '<div class="ml-tune"><p class="dpk">METHOD</p><div class="tf-mbar">' + MB.map(function (x) { return '<button type="button" class="' + (m === x[0] ? 'on' : '') + '" data-tmeth="' + x[0] + '"><b>' + x[1] + '</b><span>' + x[2] + '</span></button>'; }).join('') + '</div>';
    h += '<p class="dpk">' + MB.filter(function (x) { return x[0] === m; })[0][1].toUpperCase() + ' · ' + esc(a.name.toUpperCase()) + ' · ' + a.params.length + ' OPTION' + (a.params.length === 1 ? '' : 'S') + '</p>';
    if (!a.params.length) h += '<p class="muted ml-hint">' + esc(a.name) + ' has no options to set' + (m === 'hand' ? '.' : ' or search: choose By hand, or a model with options (Decision Tree, Random Forest, Gradient Boosting, KNN …).') + '</p>';
    else {
      h += '<div class="tf-head"><span>#</span><span>Hyperparameter</span><span>Use</span><span>' + (m === 'hand' ? 'Value' : 'Values to try') + '</span></div>';
      h += a.params.map(function (q, i) {
        var opts = optList(q).concat((t.extra && t.extra[q.k]) || []).filter(function (x, j, A) { return A.map(String).indexOf(String(x)) === j; }); if (!q.opts) opts.sort(function (x, y) { return x - y; });
        var fx = m === 'hand' || !t.on[q.k], use = m === 'hand' ? '' : '<span class="tf-mode"><button type="button" data-tf-mode="' + q.k + '|1" class="' + (t.on[q.k] ? 'on' : '') + '">Search</button><button type="button" data-tf-mode="' + q.k + '|0" class="' + (!t.on[q.k] ? 'on' : '') + '">Fixed</button></span>';
        var ctrl = fx ? tfFilter('p:' + q.k, opts, [v[q.k]], q.def, true, true) : tfFilter('p:' + q.k, opts, t.vals[q.k] || [], q.def, false, true);
        var hint = '<span class="tf-def">Default <b>' + esc(fmtP(q.def)) + '</b></span> · ' + (fx ? (m === 'hand' ? 'one value · or type your own' + (String(v[q.k]) !== String(q.def) ? ' · <b>changed</b>' : '') : 'one value · used in every try') : (t.vals[q.k] || []).length + ' value' + ((t.vals[q.k] || []).length === 1 ? '' : 's') + (q.opts ? '' : ' · allowed ' + fmtP(q.min) + ' to ' + fmtP(q.max)));
        return tfRow(i + 1, q.label, SKN[q.k] || q.k, PDESC[q.k] || '', use, ctrl, hint, m !== 'hand' && !t.on[q.k]);
      }).join('');
    }
    var n = a.params.length, o = 0, k = S.folds || 3, it = S.iter || 10;
    h += '<p class="tf-sub">' + (m === 'hand' ? 'Check settings · not model hyperparameters' : 'Search settings · not model hyperparameters') + '</p><div class="tf-set">';
    if (m === 'rand') { o = 1; h += tfRowS(n + 1, 'Randomized tries', 'n_iter', 'how many random combinations are tried', '', tfFilter('iter', [5, 10, 20, 30, 50, 100].concat(S.iterX || []).filter(function (x, j, A) { return A.indexOf(x) === j; }).sort(function (x, y) { return x - y; }), [it], 10, true, true), '<span class="tf-def">Default <b>10</b></span> · one value · or type your own (2 to 100)'); }
    h += tfRowS(n + 1 + o, 'Score', 'scoring', m === 'hand' ? 'the metric reported for your model on every fold' : 'the metric used to choose the best combination', '', tfFilter('metric', L.map(function (x) { return x[1]; }), [L.filter(function (x) { return x[0] === S.tmetric; })[0][1]], L[0][1], true, false), '<span class="tf-def">Default <b>' + L[0][1] + '</b></span> · ' + L.map(function (x) { return x[1] + (x[2] ? ' ↑' : ' ↓'); }).join(' · ') + ' (↑ higher is better, ↓ lower is better)');
    h += tfRowS(n + 2 + o, 'Folds', 'cv (k)', m === 'hand' ? 'Training rows are split into k parts; your model is checked k times (mean ± spread)' : 'Training rows are split into k parts; each try is checked k times', '', tfFilter('folds', [3, 5, 10].concat(S.foldsX || []).filter(function (x, j, A) { return A.indexOf(x) === j; }).sort(function (x, y) { return x - y; }), [k], 3, true, true), '<span class="tf-def">Default <b>3</b></span> · one value · or type your own (2 to 10)');
    h += '</div><p class="tf-sum" id="' + I('tncount') + '">' + tuneSum(id) + '</p></div>';
    return h;
  }
  function tuneSum(id) {
    var a = ML.algo(id), m = tmode(), k = S.folds || 3, met = tmet().filter(function (x) { return x[0] === S.tmetric; })[0] || tmet()[0], v = S.prm[id] || ML.defaults(id);
    if (m === 'hand') return 'By hand: one model' + (a.params.length ? ' with ' + a.params.map(function (q) { return (SKN[q.k] || q.k) + ' = <b>' + esc(fmtP(v[q.k])) + '</b>'; }).join(' · ') : '') + '. Checked with <b>' + k + '-fold</b> cross-validation on Training, reported as <b>' + met[1] + '</b> (mean ± spread); Testing is evaluated as usual.' + (a.params.length ? ' <a class="lnk" data-reset="p">Default values</a>' : '');
    var sp = space(id), t = tuneState(id), fixed = a.params.some(function (q) { return !t.on[q.k]; });
    if (!sp.length) return 'Set at least one option to <b>Search</b> and tick its values.';
    if (m === 'grid') { var nG = gridOf(sp).length; return 'Grid Search: ' + sp.map(function (s) { return '<b>' + s.vals.length + '</b> ' + (SKN[s.k] || s.k); }).join(' × ') + ' = <b>' + nG + '</b> combinations × ' + k + ' folds = <b>' + nG * k + ' fits</b>. Best by <b>' + met[1] + '</b>.' + (nG * k > 400 ? ' <span class="err">At most 400 fits: tick fewer values.</span>' : '') + (fixed ? '<br>Fixed options keep their one value in every try.' : ''); }
    var it = S.iter || 10; return 'Randomized Search: <b>' + it + '</b> random combinations × ' + k + ' folds = <b>' + it * k + ' fits</b>, drawn between the smallest and largest ticked value of each option. Best by <b>' + met[1] + '</b>.' + (it * k > 400 ? ' <span class="err">At most 400 fits: fewer tries or folds.</span>' : '') + (fixed ? '<br>Fixed options keep their one value in every try.' : '');
  }
  function runLabel() { return tmode() === 'grid' ? 'Run Grid Search →' : tmode() === 'rand' ? 'Run Randomized Search →' : 'Build model →'; }
  function tuneCount() { var e = $('tncount'); if (e) e.innerHTML = tuneSum(S.algo); }
  function rerenderTune() { var w = $('tnwrap'); if (w) { w.innerHTML = tuneUI(S.algo); var g = $('mbgo'); if (g && !busy) g.textContent = runLabel(); } }
  function tfParse(fid, raw) {
    if (fid === 'folds') return /^\d+$/.test(raw) && +raw >= 2 && +raw <= 10 ? { v: +raw } : { e: 'Folds: a whole number from 2 to 10.' };
    if (fid === 'iter') return /^\d+$/.test(raw) && +raw >= 2 && +raw <= 100 ? { v: +raw } : { e: 'Tries: a whole number from 2 to 100.' };
    var q = ML.algo(S.algo).params.filter(function (x) { return 'p:' + x.k === fid; })[0]; if (!q) return { e: '' };
    if (q.opts) return q.opts.indexOf(raw) >= 0 ? { v: raw } : { e: 'Allowed: ' + q.opts.join(', ') };
    var x = Number(raw); if (raw === '' || !isFinite(x) || x < q.min || x > q.max) return { e: 'Type a number from ' + fmtP(q.min) + ' to ' + fmtP(q.max) + '.' };
    if (q.step >= 1 && x !== Math.round(x)) return { e: 'Type a whole number.' };
    return { v: x };
  }
  function tfSet(fid, val, on) { // on: undefined = single value; true/false = tick/untick
    var t = tuneState(S.algo);
    if (fid === 'folds') { S.folds = +val; return; } if (fid === 'iter') { S.iter = +val; return; }
    if (fid === 'metric') { var L = tmet().filter(function (x) { return x[1] === val; })[0]; if (L) S.tmetric = L[0]; return; }
    var k = fid.slice(2), q = ML.algo(S.algo).params.filter(function (x) { return x.k === k; })[0], v = q.opts ? String(val) : +val;
    if (on === undefined) { (S.prm[S.algo] || (S.prm[S.algo] = ML.defaults(S.algo)))[k] = v; return; }
    var A = (t.vals[k] || []).filter(function (x) { return String(x) !== String(v); }); if (on) A.push(v); if (!q.opts) A.sort(function (x, y) { return x - y; }); t.vals[k] = A;
  }
  function tfClick(e) {
    var b = e.target.closest('[data-tmeth],[data-tf-open],[data-tf-mode],[data-tf-rm],[data-tf-all],[data-tf-none],[data-tf-def],[data-tf-add]');
    if (!b) { if (S.tfOpen && !e.target.closest('.tf')) { S.tfOpen = null; rerenderTune(); } return false; }
    var d = b.dataset, t = tuneState(S.algo), q;
    if (d.tmeth) { S.tmode = d.tmeth; S.tfOpen = null; rerenderTune(); return true; }
    if (d.tfRm) { var kk = d.tfRm.slice(2); q = ML.algo(S.algo).params.filter(function (x) { return x.k === kk; })[0]; tfSet(d.tfRm, q.opts ? d.v : +d.v, false); rerenderTune(); return true; }
    if (d.tfOpen) { S.tfOpen = S.tfOpen === d.tfOpen ? null : d.tfOpen; rerenderTune(); return true; }
    if (d.tfMode) { var p = d.tfMode.split('|'); t.on[p[0]] = p[1] === '1'; rerenderTune(); return true; }
    var fid = d.tfAll || d.tfNone || d.tfDef;
    if (fid) { var k2 = fid.slice(2); q = ML.algo(S.algo).params.filter(function (x) { return x.k === k2; })[0]; t.vals[k2] = d.tfAll ? optList(q).concat((t.extra && t.extra[k2]) || []) : d.tfNone ? [] : parseVals(q, (SPACE[S.algo] || {})[k2] || String(q.def)); rerenderTune(); return true; }
    if (d.tfAdd) {
      var inp = document.querySelector('#' + I('tnwrap') + ' [data-tf-in="' + d.tfAdd + '"]'), r = tfParse(d.tfAdd, inp ? inp.value.trim() : '');
      if (r.e !== undefined) { var er = document.querySelector('#' + I('tnwrap') + ' [data-tf-err="' + d.tfAdd + '"]'); if (er) er.textContent = r.e; return true; }
      if (d.tfAdd === 'folds') { S.foldsX = (S.foldsX || []).concat([r.v]); S.folds = r.v; S.tfOpen = null; }
      else if (d.tfAdd === 'iter') { S.iterX = (S.iterX || []).concat([r.v]); S.iter = r.v; S.tfOpen = null; }
      else { var k3 = d.tfAdd.slice(2); t.extra = t.extra || {}; t.extra[k3] = (t.extra[k3] || []).concat([r.v]); if (tmode() !== 'hand' && t.on[k3]) tfSet(d.tfAdd, r.v, true); else { tfSet(d.tfAdd, r.v); S.tfOpen = null; } }
      rerenderTune(); return true;
    }
    return false;
  }
  function tfChange(e) {
    var el = e.target, fid = el.getAttribute('data-tf'); if (!fid) return false;
    if (el.type === 'radio') { tfSet(fid, el.value); S.tfOpen = null; } else tfSet(fid, el.value, el.checked);
    rerenderTune(); return true;
  }
  function cvCheck(B) { // By hand: k-fold cross-validation of the one model on the Training rows
    var p = prep(), k = Math.max(2, Math.min(10, S.folds || 3)), F = foldsOf(p, k), met = S.tmetric || tmet()[0][0], sc = [];
    for (var f = 0; f < k; f++) { try { var v = foldScore(p, B.spec ? B.spec.id : S.algo, Object.assign({}, S.prm[S.algo] || ML.defaults(S.algo)), F, f, met); if (!isNaN(v)) sc.push(v); } catch (e) {} }
    if (!sc.length) return null;
    var mean = sc.reduce(function (x, y) { return x + y; }, 0) / sc.length, sd = sc.length > 1 ? Math.sqrt(sc.reduce(function (x, y) { return x + (y - mean) * (y - mean); }, 0) / (sc.length - 1)) : 0;
    return { metric: met, label: (tmet().filter(function (x) { return x[0] === met; })[0] || [met, met])[1], mean: mean, sd: sd, k: k, scores: sc };
  }
  function search(kind) {
    var msg = $('mbmsg'), err = check(); msg.textContent = err; if (err || busy) return;
    var id = S.algo, a = ML.algo(id), sp = space(id);
    if (!sp.length) { msg.textContent = 'Set at least one option to Search and tick its values.'; return; }
    var k = Math.max(2, Math.min(10, S.folds || 3)), metric = S.tmetric, hi = tmet().filter(function (m) { return m[0] === metric; })[0][2];
    var base = Object.assign(ML.defaults(id), S.prm[id] || {});
    var C = kind === 'grid' ? gridOf(sp) : randOf(sp, Math.max(2, Math.min(100, S.iter || 10)), S.seed);
    if (kind === 'rand' && C.length * k > 400) { msg.textContent = C.length + ' tries × ' + k + ' folds = ' + C.length * k + ' fits: at most 400 (fewer tries or folds).'; return; }
    if (kind === 'grid' && C.length * k > 400) { msg.textContent = 'The grid has ' + C.length + ' combinations (' + C.length * k + ' fits): untick a hyperparameter or give fewer values (at most 400 fits).'; return; }
    var p = prep(), F = foldsOf(p, k), res = C.map(function (c) { return { prm: c, sc: [] }; }), total = C.length * k, done = 0, t0 = performance.now();
    busy = true; var btns = [$('mbgo')]; btns.forEach(function (b) { if (b) b.disabled = true; });
    var g = $('mbgo'), bar = $('tnbar');
    if (bar) { bar.hidden = false; bar.firstChild.style.width = '0%'; }
    (function step() {
      if (done >= total) return finish();
      var ci = Math.floor(done / k), f = done % k;
      g.textContent = (kind === 'grid' ? 'Grid' : 'Randomized') + ' Search · fit ' + (done + 1) + ' / ' + total + '…';
      later(function () {
        try { res[ci].sc.push(foldScore(p, id, Object.assign({}, base, res[ci].prm), F, f, metric)); }
        catch (e) { res[ci].err = e.message; }
        done++; if (bar) bar.firstChild.style.width = (100 * done / total).toFixed(1) + '%'; step();
      });
    })();
    function finish() {
      res.forEach(function (r) { var s = r.sc.filter(function (v) { return !isNaN(v); }); r.mean = s.length ? s.reduce(function (x, y) { return x + y; }, 0) / s.length : NaN; r.sd = s.length > 1 ? Math.sqrt(s.reduce(function (x, y) { return x + (y - r.mean) * (y - r.mean); }, 0) / (s.length - 1)) : 0; });
      var ok = res.filter(function (r) { return !isNaN(r.mean); }).sort(function (x, y) { return hi ? y.mean - x.mean : x.mean - y.mean; });
      if (!ok.length) { msg.textContent = 'The search could not score any combination.'; return done2(); }
      var best = ok[0], secs = (performance.now() - t0) / 1000;
      g.textContent = 'Building the default and the tuned model…';
      later(function () {
        try {
          var B0 = run({ kind: 'single', id: id, prm: ML.defaults(id), name: a.name + ' · default', short: a.short + 'def' });
          var B1 = run({ kind: 'single', id: id, prm: Object.assign({}, base, best.prm), name: a.name + ' · tuned (' + (kind === 'grid' ? 'Grid' : 'Randomized') + ')', short: a.short + (kind === 'grid' ? 'grid' : 'rand') });
          B1.tunedFrom = B0; B1.search = { kind: kind, metric: metric, hi: hi, k: k, sp: sp, rows: ok, all: res, best: best, secs: secs, fits: total, base: base };
          BUILT.push(B0); BUILT.push(B1); addColumns(B1); tuneResult(B1);
        } catch (e) { msg.textContent = 'Could not build the tuned model: ' + e.message; }
        done2();
      });
    }
    function done2() { busy = false; var g2 = $('mbgo'); if (g2) { g2.disabled = false; g2.textContent = runLabel(); } if (bar) bar.hidden = true; }
  }
  // heat map (grid) or scatter (randomized) of the cross-validation score over the first two searched options
  function searchViz(R) {
    var sp = R.sp, rows = R.all.filter(function (r) { return !isNaN(r.mean); }), vals = rows.map(function (r) { return r.mean; }), lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), d = hi - lo || 1;
    function shade(v) { var t = (v - lo) / d; if (!R.hi) t = 1 - t; return 'rgba(38,137,13,' + (0.08 + 0.85 * t).toFixed(2) + ')'; }
    function ink(v) { var t = (v - lo) / d; if (!R.hi) t = 1 - t; return t > 0.55 ? '#fff' : '#000'; }
    var fm = function (v) { return R.metric === 'RMSE' || R.metric === 'MAE' ? f2(v, Math.abs(v) < 10 ? 3 : 1) : f2(v); };
    if (sp.length === 1) {
      var s = sp[0], pts = rows.map(function (r) { return [r.prm[s.k], r.mean, r]; }), cat = !!s.q.opts;
      var xs = cat ? s.vals : pts.map(function (q) { return q[0]; }), W = 520, H = 260, L = 56, T = 16, w = W - L - 18, h = H - T - 44;
      var xl = cat ? 0 : Math.min.apply(null, xs), xh = cat ? s.vals.length - 1 : Math.max.apply(null, xs), lg = !cat && LOGP[s.k] && xl > 0;
      function X(v) { if (cat) return L + (s.vals.length > 1 ? s.vals.indexOf(v) / (s.vals.length - 1) : 0.5) * w; var a = lg ? Math.log(v) : v, b = lg ? Math.log(xl) : xl, c = lg ? Math.log(xh) : xh; return L + (c === b ? 0.5 : (a - b) / (c - b)) * w; }
      function Y(v) { return T + h - (v - lo) / d * h; }
      pts.sort(function (a, b) { return X(a[0]) - X(b[0]); });
      var g = ''; for (var q = 0; q <= 4; q++) { var v = lo + d * q / 4; g += '<line x1="' + L + '" x2="' + (L + w) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" stroke="#EDEDED"/><text x="' + (L - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end">' + fm(v) + '</text>'; }
      (cat ? s.vals : pts.map(function (p) { return p[0]; })).forEach(function (v) { g += '<text x="' + X(v) + '" y="' + (T + h + 16) + '" text-anchor="middle">' + esc(fmtP(v)) + '</text>'; });
      var line = R.kind === 'grid' && !cat ? '<path d="' + pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }).join('') + '" fill="none" stroke="#000" stroke-width="2"/>' : '';
      return '<svg class="dl-roc" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Cross-validation score by ' + esc(s.q.label) + '">' + g + line + pts.map(function (p) { var b = p[2] === R.best; return '<circle cx="' + X(p[0]).toFixed(1) + '" cy="' + Y(p[1]).toFixed(1) + '" r="' + (b ? 8 : 5) + '" fill="' + (b ? '#86BC25' : '#fff') + '" stroke="#000" stroke-width="2"/>'; }).join('') +
        '<text x="' + (L + w / 2) + '" y="' + (H - 4) + '" text-anchor="middle" class="ax">' + esc(s.q.label) + (lg ? ' (log scale)' : '') + '</text><text transform="translate(12 ' + (T + h / 2) + ') rotate(-90)" text-anchor="middle" class="ax">CV ' + esc(R.metric === 'R2' ? 'R²' : R.metric) + '</text></svg>';
    }
    var a = sp[0], b = sp[1];
    if (R.kind === 'grid') {
      // cells: a down, b across; with more options the cell keeps the best score over them
      var cell = {}; rows.forEach(function (r) { var key = r.prm[a.k] + '|' + r.prm[b.k], c = cell[key]; if (!c || (R.hi ? r.mean > c.mean : r.mean < c.mean)) cell[key] = r; });
      return '<div class="tn-hm"><table><thead><tr><th>' + esc(a.q.label) + ' ↓ · ' + esc(b.q.label) + ' →</th>' + b.vals.map(function (v) { return '<th>' + esc(fmtP(v)) + '</th>'; }).join('') + '</tr></thead><tbody>' +
        a.vals.map(function (va) { return '<tr><th>' + esc(fmtP(va)) + '</th>' + b.vals.map(function (vb) { var r = cell[va + '|' + vb]; if (!r) return '<td>–</td>'; return '<td class="' + (r === R.best ? 'best' : '') + '" style="background:' + shade(r.mean) + ';color:' + ink(r.mean) + '">' + fm(r.mean) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' +
        '<p class="muted ml-hint">Every cell was tried (' + (sp.length > 2 ? 'cell = best over the other ' + (sp.length - 2) + ' option' + (sp.length > 3 ? 's' : '') + ', ' : '') + 'darker = better ' + esc(R.metric === 'R2' ? 'R²' : R.metric) + '). The outlined cell is the best combination.</p></div>';
    }
    // randomized: points drawn anywhere in the ranges
    var W2 = 520, H2 = 320, L2 = 60, T2 = 16, w2 = W2 - L2 - 20, h2 = H2 - T2 - 46;
    function ax(s) { var cat = !!s.q.opts, lo2 = cat ? 0 : Math.min.apply(null, s.vals), hi2 = cat ? s.vals.length - 1 : Math.max.apply(null, s.vals), lg = !cat && LOGP[s.k] && lo2 > 0;
      return { cat: cat, lg: lg, f: function (v) { if (cat) return s.vals.length > 1 ? s.vals.indexOf(v) / (s.vals.length - 1) : 0.5; var x = lg ? Math.log(v) : v, l = lg ? Math.log(lo2) : lo2, u = lg ? Math.log(hi2) : hi2; return u === l ? 0.5 : (x - l) / (u - l); }, lo: lo2, hi: hi2 }; }
    var A = ax(a), Bx = ax(b), gg = '';
    // the grid that Grid Search would have tried, for comparison
    a.vals.forEach(function (va) { b.vals.forEach(function (vb) { gg += '<rect x="' + (L2 + Bx.f(vb) * w2 - 3) + '" y="' + (T2 + h2 - A.f(va) * h2 - 3) + '" width="6" height="6" fill="none" stroke="#BDBDBD"/>'; }); });
    var tk = function (s, A1, horiz) { var o = ''; (A1.cat ? s.vals : [A1.lo, A1.lg ? Math.sqrt(A1.lo * A1.hi) : (A1.lo + A1.hi) / 2, A1.hi]).forEach(function (v) { var t = A1.f(v); o += horiz ? '<text x="' + (L2 + t * w2) + '" y="' + (T2 + h2 + 16) + '" text-anchor="middle">' + esc(fmtP(v)) + '</text>' : '<text x="' + (L2 - 6) + '" y="' + (T2 + h2 - t * h2 + 4) + '" text-anchor="end">' + esc(fmtP(v)) + '</text>'; }); return o; };
    return '<svg class="dl-roc" viewBox="0 0 ' + W2 + ' ' + H2 + '" role="img" aria-label="Randomized search points">' + '<rect x="' + L2 + '" y="' + T2 + '" width="' + w2 + '" height="' + h2 + '" fill="none" stroke="#EDEDED"/>' + gg + tk(b, Bx, true) + tk(a, A, false) +
      rows.map(function (r) { var x = L2 + Bx.f(r.prm[b.k]) * w2, y = T2 + h2 - A.f(r.prm[a.k]) * h2, be = r === R.best; return '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (be ? 9 : 6) + '" fill="' + shade(r.mean) + '" stroke="#000" stroke-width="' + (be ? 3 : 1) + '"><title>' + esc(a.q.label + ' ' + fmtP(r.prm[a.k]) + ' · ' + b.q.label + ' ' + fmtP(r.prm[b.k]) + ' → ' + fm(r.mean)) + '</title></circle>'; }).join('') +
      '<text x="' + (L2 + w2 / 2) + '" y="' + (H2 - 4) + '" text-anchor="middle" class="ax">' + esc(b.q.label) + (Bx.lg ? ' (log)' : '') + '</text><text transform="translate(12 ' + (T2 + h2 / 2) + ') rotate(-90)" text-anchor="middle" class="ax">' + esc(a.q.label) + (A.lg ? ' (log)' : '') + '</text></svg>' +
      '<p class="dl-leg"><span><i style="background:rgba(38,137,13,.85)"></i>tried at random · darker = better</span><span><i style="background:#fff;border:1px solid #BDBDBD"></i>the points Grid Search would try</span><span><i class="dot"></i>best</span></p>';
  }
  // Default vs tuned: the same metrics, Testing and Training, with the change
  function impact(B) {
    var B0 = B.tunedFrom; if (!B0) return '';
    var p = B.P, reg = p.task === 'reg', thr = B.thr, M1 = reg ? B.M : ML.metrics(p, B.pr, p.task === 'bin' ? thr : null), M0 = reg ? B0.M : ML.metrics(B0.P, B0.pr, p.task === 'bin' ? thr : null);
    var keys = reg ? [['RMSE', 'RMSE', false], ['MAE', 'MAE', false], ['R2', 'R²', true], ['MAPE', 'MAPE %', false]] : [['AUC', 'ROC AUC', true], ['Accuracy', 'Accuracy', true], ['Precision', 'Precision', true], ['Recall', 'Recall', true], ['F1', 'F1 score', true], ['Gini', 'Gini', true]];
    var fm = function (k, v) { return reg ? (k === 'R2' ? f2(v) : k === 'MAPE' ? f2(v, 1) + '%' : f2(v, Math.abs(v) < 10 ? 3 : 1)) : (k === 'AUC' || k === 'Gini' ? f2(v) : pct(v)); };
    var fd = function (k, d) { var s = d > 0 ? '+' : d < 0 ? '−' : '±'; d = Math.abs(d); return s + (reg ? (k === 'R2' ? f2(d) : k === 'MAPE' ? f2(d, 1) + ' pt' : f2(d, d < 10 ? 3 : 1)) : (k === 'AUC' || k === 'Gini' ? f2(d) : (100 * d).toFixed(1) + ' pt')); };
    var gap = function (M) { return reg ? M.train.R2 - M.test.R2 : M.train.AUC - M.test.AUC; };
    var main = keys[reg ? 0 : 0], d0 = M1.test[main[0]] - M0.test[main[0]], better = main[2] ? d0 > 0 : d0 < 0;
    var prm0 = B0.spec.prm, prm1 = B.spec.prm, chg = Object.keys(prm1).filter(function (k) { return String(prm1[k]) !== String(prm0[k]); });
    var mx = 0; keys.forEach(function (k) { mx = Math.max(mx, Math.abs(M0.test[k[0]]) || 0, Math.abs(M1.test[k[0]]) || 0); }); mx = mx || 1;
    var h = '<section class="dl-p tn-imp"><p class="dl-pt">Hyperparameter tuning impact · default options → ' + esc(B.search ? (B.search.kind === 'grid' ? 'Grid Search' : 'Randomized Search') : 'options set by hand') + '</p>' +
      '<div class="tn-ih"><div class="dl-hk"><p>' + main[1] + ' Testing</p><b>' + fm(main[0], M0.test[main[0]]) + ' → ' + fm(main[0], M1.test[main[0]]) + '</b><span class="' + (better ? 'up' : 'down') + '">' + fd(main[0], d0) + ' · ' + (better ? 'better' : Math.abs(d0) < 1e-9 ? 'no change' : 'worse') + '</span></div>' +
      '<div class="dl-hk"><p>Overfitting gap (' + (reg ? 'R²' : 'AUC') + ' Training − Testing)</p><b>' + f2(gap(M0)) + ' → ' + f2(gap(M1)) + '</b><span>' + (gap(M1) < gap(M0) - 0.005 ? 'smaller: generalises better' : gap(M1) > gap(M0) + 0.005 ? 'larger: fits the Training rows more' : 'about the same') + '</span></div>' +
      '<div class="dl-hk"><p>Options changed</p><b>' + chg.length + '</b><span>' + (chg.length ? chg.map(function (k) { var q = ML.algo(B.spec.id).params.filter(function (x) { return x.k === k; })[0]; return esc((q ? q.label : k) + ': ' + fmtP(prm0[k]) + ' → ' + fmtP(prm1[k])); }).join(' · ') : 'the defaults were already best: ' + ML.algo(B.spec.id).params.map(function (q) { return esc(q.label + ' ' + fmtP(prm0[q.k])); }).join(' · ')) + '</span></div></div>' +
      '<div class="dl-g2"><div><table class="citbl tn-t"><thead><tr><th>Metric</th><th>Default · Testing</th><th>Tuned · Testing</th><th>Change</th><th>Default · Training</th><th>Tuned · Training</th></tr></thead><tbody>' +
      keys.map(function (k) { var a0 = M0.test[k[0]], a1 = M1.test[k[0]], d = a1 - a0, up = k[2] ? d > 1e-9 : d < -1e-9, dn = k[2] ? d < -1e-9 : d > 1e-9; return '<tr><td><b>' + k[1] + '</b></td><td>' + fm(k[0], a0) + '</td><td><b>' + fm(k[0], a1) + '</b></td><td class="' + (up ? 'up' : dn ? 'down' : '') + '">' + fd(k[0], d) + '</td><td class="muted">' + fm(k[0], M0.train[k[0]]) + '</td><td class="muted">' + fm(k[0], M1.train[k[0]]) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="tn-bars">' + keys.filter(function (k) { return k[0] !== 'MAPE'; }).map(function (k) { var a0 = M0.test[k[0]], a1 = M1.test[k[0]], m2 = Math.max(Math.abs(a0), Math.abs(a1)) || 1; return '<div class="tn-b"><p>' + k[1] + '</p><div><i class="d" style="width:' + (100 * Math.abs(a0) / m2).toFixed(1) + '%"></i><em>' + fm(k[0], a0) + '</em></div><div><i class="t" style="width:' + (100 * Math.abs(a1) / m2).toFixed(1) + '%"></i><em>' + fm(k[0], a1) + '</em></div></div>'; }).join('') +
      '<p class="dl-leg"><span><i style="background:#BDBDBD"></i>default · Testing</span><span><i style="background:#26890D"></i>tuned · Testing</span></p></div></div></section>';
    return h;
  }
  function tuneResult(B) {
    var R = B.search, a = ML.algo(B.spec.id), mlab = R.metric === 'R2' ? 'R²' : R.metric;
    var fm = function (v) { return R.metric === 'RMSE' || R.metric === 'MAE' ? f2(v, Math.abs(v) < 10 ? 3 : 1) : f2(v); };
    var h = '<p class="cik">' + (R.kind === 'grid' ? 'GRID SEARCH' : 'RANDOMIZED SEARCH') + ' · ' + esc(a.name.toUpperCase()) + ' · ' + R.all.length + ' combinations × ' + R.k + ' folds = ' + R.fits + ' fits · ' + R.secs.toFixed(1) + ' s</p>';
    h += '<div class="dl"><div class="dl-hd"><div><p class="dl-ey">Best options<i></i></p><h3>' + R.sp.map(function (s) { var dv = s.q.def, same = String(dv) === String(R.best.prm[s.k]); return esc(s.q.label) + ' = <b>' + esc(fmtP(R.best.prm[s.k])) + '</b> <small class="tf-defb">(default ' + esc(fmtP(dv)) + (same ? ', unchanged' : '') + ')</small>'; }).join(' · ') + '</h3><p class="dl-sub">Cross-validated ' + mlab + ' on the Training rows: <b>' + fm(R.best.mean) + '</b> ± ' + fm(R.best.sd) + ' · ' + (R.hi ? 'higher' : 'lower') + ' is better · then refitted on all Training rows and checked on Testing</p></div></div>' +
      '<div class="dl-g2"><section class="dl-p"><p class="dl-pt">' + (R.kind === 'grid' ? 'Grid Search · every combination of the values' : 'Randomized Search · random combinations inside the ranges') + '</p>' + searchViz(R) + '</section>' +
      '<section class="dl-p"><p class="dl-pt">Top combinations · CV ' + mlab + '</p><div class="citw"><table class="citbl tn-top"><thead><tr><th>#</th>' + R.sp.map(function (s) { return '<th>' + esc(s.q.label) + '</th>'; }).join('') + '<th>CV ' + mlab + '</th><th>± sd</th></tr></thead><tbody>' +
      R.rows.slice(0, 10).map(function (r, i) { return '<tr class="' + (i === 0 ? 'best' : '') + '"><td>' + (i + 1) + '</td>' + R.sp.map(function (s) { return '<td>' + esc(fmtP(r.prm[s.k])) + '</td>'; }).join('') + '<td><b>' + fm(r.mean) + '</b></td><td class="muted">' + fm(r.sd) + '</td></tr>'; }).join('') + '</tbody></table></div></section></div>' + impact(B) + '</div>';
    var k = BUILT.indexOf(B);
    h += '<div class="dup-act">' + (cfg.s4 ? '' : '<button type="button" class="btn" data-ml="eval" data-k="' + k + '">Evaluate the tuned model →</button>') + '<button type="button" class="btn ghostb" data-ml="deploy" data-k="' + k + '">' + (DEP.indexOf(B) >= 0 ? '✓ In deployment' : '＋ Add to deployment') + '</button>' + (window.TreeView && TreeView.has(B) ? '<button type="button" class="btn ghostb" data-ml="tree" data-k="' + k + '">🌳 Tree</button>' : '') + '<button type="button" class="btn ghostb" data-ml="open">Open data with predictions ↗</button></div>';
    var o = $('mbout'); o.innerHTML = h; o.hidden = false; setTimeout(function () { o.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30);
  }

  // ---------- Session 4: deployment list ----------
  var DEP = [], depCbs = [];
  function addDeploy(B, btn) { if (DEP.indexOf(B) < 0) { DEP.push(B); depCbs.forEach(function (f) { try { f(); } catch (e) {} }); } if (btn) btn.textContent = '✓ In deployment'; }
  // predictions for new rows (arrays in the column order of the data the model was built on; the target may be empty):
  // the rows are added to that data, which is prepared and fitted again with the same settings, so the Training rows,
  // the encoding and the model are the same as when it was built
  function predictNew(B, newRows) {
    var sn = B.snap, rows = sn.rows.concat(newRows), j = sn.head.indexOf(B.target);
    rows = rows.map(function (r, q) { if (q < sn.rows.length) return r; var o = r.slice(); while (o.length < sn.head.length) o.push(''); if (j >= 0) o[j] = ''; return o; });
    var P2 = ML.prep(sn.head, rows, B.target, B.P.feats, { train: B.setup.train / 100, seed: B.setup.seed, positive: B.setup.pos });
    var m = B.spec.kind === 'single' ? ML.fit(P2, B.spec.id, B.spec.prm) : ML.fitEnsemble(P2, B.spec);
    return newRows.map(function (r, q) {
      var i = sn.rows.length + q, v = m.score(i);
      if (P2.task === 'reg') return { pred: v };
      var b = 0; for (var c = 1; c < v.length; c++) if (v[c] > v[b]) b = c;
      if (P2.task === 'bin') { var pp = v[P2.pos]; return { pred: pp >= (B.thr || 0.5) ? P2.classes[P2.pos] : P2.classes[1 - P2.pos], prob: pp, probOf: P2.classes[P2.pos] }; }
      return { pred: P2.classes[b], prob: v[b], probOf: 'predicted class' };
    });
  }

  // ---------- tools: open one at a time ----------
  var TOOLS = { mbbtn: ['mbpanel', 'mbout'], ensbtn: ['enspanel', 'ensout'], evbtn: ['evpanel', 'evout'] };
  // Session 4 also has Cluster analysis, Association rules (c4.js) and Deployment (dep4.js): one tool open at a time
  if (cfg.s4) { TOOLS.clbtn = ['clpanel', 'clout']; TOOLS.arbtn = ['arpanel', 'arout']; TOOLS.dpbtn = ['dppanel', 'dpout']; }
  var NOSETUP = { evbtn: 1, clbtn: 1, arbtn: 1, dpbtn: 1 };
  // Build a model shows four steps: 1 Prepare data · 2 Target, features, partition · 3 Compare all models · 4 Choose an algorithm
  var MBX = ['mbh1', 'appanel', 'mbh2', 'mbh3', 'allpanel', 'mbh4'];
  if (cfg.s4) MBX = ['mbh2', 'mbh4']; // Session 4 starts at tuning: no Prepare data, no Compare all models
  function openTool(id) {
    if (cfg.onOpen) cfg.onOpen(id);
    Object.keys(TOOLS).forEach(function (k) { var on = k === id && $(TOOLS[k][0]).hidden; $(k).setAttribute('aria-expanded', on ? 'true' : 'false'); $(TOOLS[k][0]).hidden = !on; if (!on) $(TOOLS[k][1]).hidden = true; });
    var any = !$(TOOLS[id][0]).hidden; $('s3setup').hidden = !any || !!NOSETUP[id];
    var ap = document.getElementById('appanel'), h1 = $('mbh1'); if (ap && h1 && h1.nextElementSibling !== ap) h1.parentNode.insertBefore(ap, h1.nextSibling);
    var mb = !$('mbpanel').hidden; MBX.forEach(function (k) { if ($(k)) $(k).hidden = !mb; }); if (!mb) $('allout').hidden = true;
    if (!any) return;
    if (NOSETUP[id] && id !== 'evbtn') { setTimeout(function () { $(TOOLS[id][0]).scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); return; }
    if (id !== 'evbtn') renderSetup();
    refreshTools();
    if (id === 'mbbtn' && ALL && ALL.target === S.target) renderRank();
    setTimeout(function () { ($(id === 'evbtn' ? 'evpanel' : id === 'mbbtn' ? (cfg.s4 ? 'mbh2' : 'mbh1') : 's3setup')).scrollIntoView({ behavior: 'smooth', block: id === 'mbbtn' ? 'start' : 'nearest' }); }, 30);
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
    setup.addEventListener('input', function (e) { if (e.target.id === I('s3fsearch')) { var q = e.target.value.toLowerCase(); $('s3flist').querySelectorAll('label').forEach(function (l) { l.hidden = q && l.textContent.toLowerCase().indexOf(q) < 0; }); } else if (e.target.id === I('s3train')) onSetup(e); });
    setup.addEventListener('click', function (e) { var b = e.target.closest('[data-fs]'); if (!b) return; var all = b.getAttribute('data-fs') === 'all'; $('s3flist').querySelectorAll('label:not([hidden]) input').forEach(function (c) { c.checked = all; S.feats[c.value] = all; }); countF(); });
    var sess = $('sess3');
    sess.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-algo]')) && !b.disabled) { S.algo = b.getAttribute('data-algo'); renderBuild(); return; }
      if ((b = e.target.closest('[data-reset]'))) { var id = b.getAttribute('data-reset') === 'p' && !$('enspanel').hidden ? S.ens : S.algo; S.prm[id] = ML.defaults(id); refreshTools(); return; }
      if (cfg.s4 && e.target.closest('#' + I('tnwrap')) && !e.target.closest('[data-reset]') && tfClick(e)) return;
      if (cfg.s4 && S.tfOpen && !e.target.closest('#' + I('tnwrap'))) { S.tfOpen = null; rerenderTune(); }
      if (e.target.closest('#' + I('mbgo'))) return !cfg.s4 || tmode() === 'hand' ? predictSingle() : search(tmode());
      if (e.target.closest('#' + I('allgo'))) return buildAll();
      if (e.target.closest('#' + I('ensgo'))) return predictEns();
      if ((b = e.target.closest('[data-rank]'))) { S.rankBy = b.getAttribute('data-rank'); renderAll(); renderRank(); return; }
      if ((b = e.target.closest('[data-on]'))) { S.rankOn = b.getAttribute('data-on'); renderAll(); renderRank(); return; }
      if (e.target.closest('[data-ensopt]')) { S.ensShow = !S.ensShow; renderEns(); return; }
      if ((b = e.target.closest('[data-ens]')) && !b.disabled) { S.ens = b.getAttribute('data-ens'); renderEns(); return; }
      if ((b = e.target.closest('[data-ml]'))) {
        var a = b.getAttribute('data-ml');
        if (a === 'open') { var f = $('b-full'); if (f) f.click(); }
        if (a === 'deploy') addDeploy(BUILT[+b.getAttribute('data-k')], b);
        if (a === 'depall') { var Bd = ALL.list[+b.getAttribute('data-i')]; if (BUILT.indexOf(Bd) < 0) BUILT.push(Bd); addDeploy(Bd); b.textContent = '✓ Deployed'; }
        if (a === 'eval') { EV = +b.getAttribute('data-k'); openEval(); }
        if (a === 'addpred') { var B = ALL.list[+b.getAttribute('data-i')]; if (BUILT.indexOf(B) < 0) BUILT.push(B); addColumns(B); b.textContent = '✓ Added'; }
        if (a === 'tree') TreeView.open(BUILT[+b.getAttribute('data-k')]);
        if (a === 'treeall') TreeView.open(ALL.list[+b.getAttribute('data-i')]);
        if (a === 'evall') { var B2 = ALL.list[+b.getAttribute('data-i')]; if (BUILT.indexOf(B2) < 0) BUILT.push(B2); EV = BUILT.indexOf(B2); openEval(); }
      }
    });
    sess.addEventListener('change', function (e) {
      var t = e.target, k;
      if (cfg.s4 && tfChange(e)) return;
      if ((k = t.getAttribute('data-p'))) { var id = !$('enspanel').hidden ? S.ens : S.algo, st = S.prm[id] || (S.prm[id] = ML.defaults(id)); st[k] = t.tagName === 'SELECT' ? t.value : +t.value; }
      if ((k = t.getAttribute('data-eo'))) { S.ensOpt[k] = t.tagName === 'SELECT' ? t.value : +t.value; if (k === 'bbase') renderEns(); }
      if ((k = t.getAttribute('data-em'))) S.ensOpt.models[k] = t.checked;
      if ((k = t.getAttribute('data-all'))) S.allSel[k] = t.checked;
      if ((k = t.getAttribute('data-tn-on'))) { tuneState(S.algo).on[k] = t.checked; t.closest('tr').classList.toggle('on', t.checked); tuneCount(); }
      if ((k = t.getAttribute('data-tn-v'))) { tuneState(S.algo).vals[k] = t.value; tuneCount(); }
      if ((k = t.getAttribute('data-tn'))) { if (k === 'metric') S.tmetric = t.value; if (k === 'folds') S.folds = Math.max(2, Math.min(10, Math.round(+t.value) || 3)); if (k === 'iter') S.iter = Math.max(2, Math.min(60, Math.round(+t.value) || 10)); tuneCount(); }
      if (t.id === I('evsel')) { EV = +t.value; renderEval(); }
    });
    sess.addEventListener('input', function (e) { if (e.target.id === I('evthr')) { var B = BUILT[EV]; B.thr = +e.target.value; $('evthrv').textContent = B.thr.toFixed(2); evalOut(); } });
    // the Data steps bar lives in the session that is showing
    var bar = $('stepsbar'), cip = $('cipanel'), slot2 = cip && cip.parentNode, slot3 = $('stepslot3');
    function place() { if (!bar || !slot3) return; if (!sess.hidden) slot3.appendChild(bar); else if (bar.parentNode === slot3 && slot2) slot2.insertBefore(bar, cip); }
    new MutationObserver(place).observe(sess, { attributes: true, attributeFilter: ['hidden'] }); place();
  }
  if (cfg.s4) window[cfg.s5 ? 'HRDeploy5' : 'HRDeploy'] = { list: function () { return DEP.slice(); }, built: function () { return BUILT.slice(); }, add: function (B) { addDeploy(B); }, remove: function (B) { var i = DEP.indexOf(B); if (i >= 0) DEP.splice(i, 1); depCbs.forEach(function (f) { try { f(); } catch (e) {} }); },
    onChange: function (f) { depCbs.push(f); }, predict: predictNew, open: function () { openTool('dpbtn'); }, metrics: mainMetric };
  function openEval() { if ($('evpanel').hidden) openTool('evbtn'); else renderEval(); setTimeout(function () { $('evpanel').scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 40); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  return { close: function () { Object.keys(TOOLS).forEach(function (k) { if ($(k) && $(k).getAttribute('aria-expanded') === 'true') openTool(k); }); }, open: function (k) { if ($(k) && $(k).getAttribute('aria-expanded') !== 'true') openTool(k); }, built: function () { return BUILT.slice(); } };
  }
  page({ pre: '', sess: 'sess3' });
  if (document.getElementById('sess4')) page({ pre: 'x4', sess: 'sess4', s4: true });
  // Session 5: the same model tools for the CRISP-DM project (Modeling, Evaluation) and Deployment (dep4.js, prefix x5)
  if (document.getElementById('x5mbbtn')) window.HRPage5 = page({ pre: 'x5', sess: 'sess5', s4: true, s5: true, onOpen: function (id) { if (window.HRS5) HRS5.closeOwn(id); } });
})();
