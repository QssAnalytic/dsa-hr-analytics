/* Session 3 · Prepare data automatically.
   One button runs five stages in order on the current data; each stage that changes the data adds its own Data step
   (so Undo / Back to step works as for the manual tools):
     1 Feature generation  – new columns from known patterns (ratios, sums, date parts); never uses the target
     2 Data quality        – duplicate rows, constant / ID / target-leak / redundant columns, missing values (median / mode),
                             outliers (IQR capping)
     3 Scaling             – Standardization (z-score) of every numerical feature (not the target, not 0/1 columns), in place
     4 Encoding            – 2 categories → 0/1 · up to 15 → one-hot · more → label encoding (not the target)
     5 Feature report      – every feature ranked by its link with the target (no change to the data)
   Each stage button turns green with a ticked box when done; at the end "Data prepared" and a Preparation report that lists
   every task and what it changed. A stage can also be run on its own by clicking it. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function site() { return window.HRSite; }
  function miss(v) { return v == null || /^\s*$|^(na|nan|null|none|n\/a)$/i.test(String(v).trim()); }
  function num(v) { if (miss(v)) return NaN; var n = Number(String(v).trim()); return isFinite(n) ? n : NaN; }
  function r4(x) { return Math.round(x * 10000) / 10000; }
  function quant(s, p) { var i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo] + (s[hi] - s[lo]) * (i - lo); }
  function fmt(x) { return Math.abs(x) >= 1000 ? Math.round(x).toLocaleString('en-US') : String(Math.round(x * 100) / 100); }
  function later(f, ms) { setTimeout(f, ms || 30); }

  var STAGES = [
    { id: 'gen', name: 'Feature generation', sub: 'new columns: ratios, sums, date parts' },
    { id: 'dq', name: 'Data quality', sub: 'duplicates · missing values · outliers' },
    { id: 'scale', name: 'Scaling', sub: 'Standardization (z-score)' },
    { id: 'enc', name: 'Encoding', sub: '0/1 · one-hot · label' },
    { id: 'rep', name: 'Feature report', sub: 'features ranked by link with the target' }
  ];
  var st = {}, rep = {}, target = null, running = false, mine = false, dataName = '', orig = null, prepFor = null, note = '';
  function reset() { st = {}; rep = {}; }

  // ---------- table helpers ----------
  function T() { var t = site().table(); return { head: t.head.slice(), rows: t.rows.map(function (r) { return r.slice(); }), name: t.name }; }
  function info(t) { return ML.colInfo(t.head, t.rows); }
  function col(t, name) { var j = t.head.indexOf(name); return j < 0 ? null : t.rows.map(function (r) { return r[j]; }); }
  function commit(t, meta) {
    var base = t.name.replace(/\.(csv|xlsx|tsv|txt)$/i, '').replace(/_(clean|prepared)$/, '');
    mine = true; try { site().replace([t.head].concat(t.rows), base + '_prepared.csv', meta); } finally { mine = false; }
  }
  function addCol(t, name, vals) { t.head.push(name); t.rows.forEach(function (r, i) { r.push(vals[i]); }); }
  function dropCols(t, names) {
    var js = names.map(function (n) { return t.head.indexOf(n); }).filter(function (j) { return j >= 0; });
    if (!js.length) return; var keep = t.head.map(function (h, j) { return js.indexOf(j) < 0; });
    t.head = t.head.filter(function (h, j) { return keep[j]; }); t.rows = t.rows.map(function (r) { return r.filter(function (v, j) { return keep[j]; }); });
  }
  function dt(v) { var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(v == null ? '' : v).trim()); return m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3])) : null; }

  // ---------- 1 · feature generation ----------
  function stGen() {
    var t = T(), out = [], py = [], has = function (n) { return t.head.indexOf(n) >= 0 && n !== target; };
    function ratio(name, a, b, plus, why) {
      if (!has(a) || !has(b) || has(name)) return;
      var A = col(t, a), B = col(t, b);
      addCol(t, name, A.map(function (x, i) { var p = num(x), q = num(B[i]) + (plus || 0); return isNaN(p) || isNaN(q) ? '' : q === 0 ? 0 : r4(p / q); }));
      out.push({ name: name, how: a + ' / ' + (plus ? '(' + b + ' + ' + plus + ')' : b), why: why });
      py.push("df['" + name + "'] = (df['" + a + "'] / " + (plus ? "(df['" + b + "'] + " + plus + ")" : "df['" + b + "'].replace(0, np.nan)") + ").fillna(0).round(4)");
    }
    ratio('TenureRatio', 'YearsAtCompany', 'TotalWorkingYears', 0, 'share of the career spent in this company');
    ratio('RoleTenureRatio', 'YearsInCurrentRole', 'YearsAtCompany', 0, 'share of company years in the current role');
    ratio('YearsPerCompany', 'TotalWorkingYears', 'NumCompaniesWorked', 1, 'how long a person usually stays in a job');
    ratio('PromotionGapRatio', 'YearsSinceLastPromotion', 'YearsAtCompany', 0, 'how long without a promotion, relative to tenure');
    ratio('IncomePerLevel', 'MonthlyIncome', 'JobLevel', 0, 'pay relative to the job level');
    if (has('Age') && has('TotalWorkingYears') && !has('AgeStartedWork')) {
      var A = col(t, 'Age'), W = col(t, 'TotalWorkingYears');
      addCol(t, 'AgeStartedWork', A.map(function (x, i) { var p = num(x), q = num(W[i]); return isNaN(p) || isNaN(q) ? '' : p - q; }));
      out.push({ name: 'AgeStartedWork', how: 'Age − TotalWorkingYears', why: 'age at the first job' });
      py.push("df['AgeStartedWork'] = df['Age'] - df['TotalWorkingYears']");
    }
    var sat = t.head.filter(function (h) { return /satisfaction$/i.test(h) && h !== target; });
    if (sat.length >= 2 && !has('TotalSatisfaction')) {
      var cs = sat.map(function (s) { return col(t, s); });
      addCol(t, 'TotalSatisfaction', t.rows.map(function (r, i) { var s = 0, ok = true; cs.forEach(function (c) { var v = num(c[i]); if (isNaN(v)) ok = false; else s += v; }); return ok ? s : ''; }));
      out.push({ name: 'TotalSatisfaction', how: sat.join(' + '), why: 'one overall satisfaction score' });
      py.push("df['TotalSatisfaction'] = df[" + JSON.stringify(sat) + "].sum(axis=1)");
    }
    info(t).forEach(function (c) { // date columns → year and month
      if (c.numeric || c.name === target) return; var v = col(t, c.name), d = v.map(dt), ok = d.filter(Boolean).length;
      if (ok < 0.9 * c.nn || !ok) return;
      addCol(t, c.name + '_year', d.map(function (x) { return x ? x.getUTCFullYear() : ''; }));
      addCol(t, c.name + '_month', d.map(function (x) { return x ? x.getUTCMonth() + 1 : ''; }));
      out.push({ name: c.name + '_year, ' + c.name + '_month', how: 'date parts of ' + c.name, why: 'models cannot read dates' });
      py.push("d = pd.to_datetime(df['" + c.name + "']); df['" + c.name + "_year'] = d.dt.year; df['" + c.name + "_month'] = d.dt.month");
    });
    rep.gen = { items: out };
    if (out.length) commit(t, { tool: 'Feature generation', label: 'Auto · Feature generation (+' + out.length + ')', features: out.map(function (o) { return o.name; }), py: py });
    return out.length ? '+' + out.length + ' new column' + (out.length > 1 ? 's' : '') : 'no known patterns: nothing added';
  }

  // ---------- 2 · data quality ----------
  function stDQ() {
    var t = T(), R = { dups: 0, dropped: [], miss: [], out: [] }, py = [];
    // duplicate rows
    var seen = {}, before = t.rows.length;
    t.rows = t.rows.filter(function (r) { var k = JSON.stringify(r); if (seen[k]) return false; seen[k] = 1; return true; });
    R.dups = before - t.rows.length; if (R.dups) py.push('df = df.drop_duplicates()');
    // constant, ID, target-leak and redundant columns
    var I = info(t), L = target ? ML.leaks(t.head, t.rows, target) : {}, drop = [];
    I.forEach(function (c) {
      if (c.name === target) return;
      if (c.constant) drop.push({ name: c.name, why: 'constant (one value only)' });
      else if (c.id) drop.push({ name: c.name, why: 'identifier (a different value in every row)' });
      else if (L[c.name] && !/model output/.test(L[c.name])) drop.push({ name: c.name, why: 'gives the target away (' + L[c.name] + ')' });
    });
    var gone = {}; drop.forEach(function (d) { gone[d.name] = 1; });
    var nums = I.filter(function (c) { return c.numeric && !c.constant && !gone[c.name] && c.name !== target; }).map(function (c) { return { name: c.name, v: col(t, c.name).map(num) }; });
    for (var a = 0; a < nums.length; a++) for (var b = a + 1; b < nums.length; b++) {
      if (gone[nums[b].name] || gone[nums[a].name]) continue;
      var r = corr(nums[a].v, nums[b].v); if (Math.abs(r) >= 0.999) { gone[nums[b].name] = 1; drop.push({ name: nums[b].name, why: 'copy of ' + nums[a].name + ' (r = ' + r.toFixed(3) + ')' }); }
    }
    dropCols(t, drop.map(function (d) { return d.name; })); R.dropped = drop;
    if (drop.length) py.push('df = df.drop(columns=' + JSON.stringify(drop.map(function (d) { return d.name; })) + ')');
    // missing values: median (numerical) / mode (categorical), never the target
    info(t).forEach(function (c) {
      if (c.name === target) return; var m = t.rows.filter(function (r) { return miss(r[c.j]); }).length; if (!m) return;
      var fill;
      if (c.numeric) { var s = t.rows.map(function (r) { return num(r[c.j]); }).filter(function (x) { return !isNaN(x); }).sort(function (x, y) { return x - y; }); fill = r4(quant(s, 0.5)); py.push("df['" + c.name + "'] = df['" + c.name + "'].fillna(df['" + c.name + "'].median())"); }
      else { var f = {}; t.rows.forEach(function (r) { if (!miss(r[c.j])) { var k = String(r[c.j]).trim(); f[k] = (f[k] || 0) + 1; } }); fill = Object.keys(f).sort(function (x, y) { return f[y] - f[x]; })[0]; py.push("df['" + c.name + "'] = df['" + c.name + "'].fillna(df['" + c.name + "'].mode()[0])"); }
      t.rows.forEach(function (r) { if (miss(r[c.j])) r[c.j] = fill; });
      R.miss.push({ name: c.name, n: m, how: (c.numeric ? 'median ' : 'mode ') + (c.numeric ? fmt(fill) : fill) });
    });
    // outliers: IQR capping for numerical features with more than 10 values
    info(t).forEach(function (c) {
      if (c.name === target || !c.numeric || c.k <= 10) return;
      var v = t.rows.map(function (r) { return num(r[c.j]); }), s = v.filter(function (x) { return !isNaN(x); }).sort(function (x, y) { return x - y; });
      var q1 = quant(s, 0.25), q3 = quant(s, 0.75), iqr = q3 - q1, lo = q1 - 1.5 * iqr, hi = q3 + 1.5 * iqr, n = 0;
      if (!(iqr > 0)) return;
      t.rows.forEach(function (r, i) { var x = v[i]; if (isNaN(x)) return; if (x < lo) { r[c.j] = r4(lo); n++; } else if (x > hi) { r[c.j] = r4(hi); n++; } });
      if (n) { R.out.push({ name: c.name, n: n, how: 'capped to ' + fmt(lo) + ' … ' + fmt(hi) }); py.push("q1, q3 = df['" + c.name + "'].quantile([.25, .75]); iqr = q3 - q1; df['" + c.name + "'] = df['" + c.name + "'].clip(q1 - 1.5 * iqr, q3 + 1.5 * iqr)"); }
    });
    rep.dq = R;
    var changed = R.dups || R.dropped.length || R.miss.length || R.out.length;
    if (changed) commit(t, { tool: 'Data quality', label: 'Auto · Data quality (' + [R.dups ? R.dups + ' duplicates' : '', R.dropped.length ? R.dropped.length + ' columns removed' : '', R.miss.length ? R.miss.length + ' imputed' : '', R.out.length ? R.out.length + ' capped' : ''].filter(Boolean).join(', ') + ')', features: R.miss.map(function (x) { return x.name; }).concat(R.out.map(function (x) { return x.name; })), py: py });
    return changed ? [R.dups ? R.dups + ' dup. rows' : '', R.dropped.length ? R.dropped.length + ' cols removed' : '', R.miss.length ? R.miss.length + ' imputed' : '', R.out.length ? R.out.length + ' capped' : ''].filter(Boolean).join(' · ') : 'no problems found';
  }
  function corr(x, y) {
    var n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
    for (var i = 0; i < x.length; i++) { var a = x[i], b = y[i]; if (isNaN(a) || isNaN(b)) continue; n++; sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b; }
    var d = Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy)); return d > 0 ? (n * sxy - sx * sy) / d : 0;
  }

  // ---------- 3 · scaling ----------
  function stScale() {
    var t = T(), out = [], py = [];
    info(t).forEach(function (c) {
      if (c.name === target || !c.numeric || c.k <= 2) return;
      var v = t.rows.map(function (r) { return num(r[c.j]); }), ok = v.filter(function (x) { return !isNaN(x); });
      var m = ok.reduce(function (s, x) { return s + x; }, 0) / ok.length, sd = Math.sqrt(ok.reduce(function (s, x) { return s + (x - m) * (x - m); }, 0) / (ok.length - 1));
      if (!(sd > 0)) return;
      t.rows.forEach(function (r, i) { if (!isNaN(v[i])) r[c.j] = r4((v[i] - m) / sd); });
      out.push({ name: c.name, how: 'mean ' + fmt(m) + ', std ' + fmt(sd) });
    });
    if (out.length) py.push('cols = ' + JSON.stringify(out.map(function (o) { return o.name; })), 'df[cols] = (df[cols] - df[cols].mean()) / df[cols].std()');
    rep.scale = { items: out };
    if (out.length) commit(t, { tool: 'Scaling', label: 'Auto · Scaling · z-score (' + out.length + ' features)', features: out.map(function (o) { return o.name; }), py: py });
    return out.length ? out.length + ' features → z-score' : 'no numerical features to scale';
  }

  // ---------- 4 · encoding ----------
  function stEnc() {
    var t = T(), out = [], py = [], drop = [];
    info(t).forEach(function (c) {
      if (c.name === target || c.numeric || c.constant) return;
      var v = col(t, c.name).map(function (x) { return miss(x) ? '' : String(x).trim(); }), L = Object.keys(v.reduce(function (o, x) { if (x !== '') o[x] = 1; return o; }, {})).sort();
      if (L.length === 2) {
        t.rows.forEach(function (r, i) { r[c.j] = v[i] === '' ? '' : L.indexOf(v[i]); });
        out.push({ name: c.name, how: '0/1: ' + L[0] + ' = 0, ' + L[1] + ' = 1', m: 'binary' }); py.push("df['" + c.name + "'] = (df['" + c.name + "'] == '" + L[1] + "').astype(int)");
      } else if (L.length <= 15) {
        L.forEach(function (lv) { addCol(t, c.name + '_' + lv.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, ''), v.map(function (x) { return x === '' ? '' : x === lv ? 1 : 0; })); });
        drop.push(c.name); out.push({ name: c.name, how: 'one-hot → ' + L.length + ' columns', m: 'onehot' }); py.push("df = pd.get_dummies(df, columns=['" + c.name + "'], dtype=int)");
      } else {
        t.rows.forEach(function (r, i) { r[c.j] = v[i] === '' ? '' : L.indexOf(v[i]); });
        out.push({ name: c.name, how: 'label 0 … ' + (L.length - 1) + ' (' + L.length + ' categories)', m: 'label' }); py.push("df['" + c.name + "'] = df['" + c.name + "'].astype('category').cat.codes");
      }
    });
    dropCols(t, drop);
    rep.enc = { items: out };
    if (out.length) commit(t, { tool: 'Encoding', label: 'Auto · Encoding (' + out.length + ' features)', features: out.map(function (o) { return o.name; }), py: py });
    return out.length ? out.length + ' categorical features encoded' : 'no categorical features';
  }

  // ---------- 5 · feature report ----------
  function stRep() {
    var t = T(), I = info(t), tc = I.filter(function (c) { return c.name === target; })[0];
    if (!tc) { rep.rep = { items: [] }; return 'choose a target first'; }
    var task = ML.targetTask(tc), y = col(t, target), yv, classes = null;
    if (task === 'reg') yv = y.map(num);
    else {
      var L = Object.keys(y.reduce(function (o, x) { if (!miss(x)) o[String(x).trim()] = 1; return o; }, {})).sort();
      if (task === 'bin') { var pos = L.indexOf('Yes') >= 0 ? 'Yes' : L[L.length - 1]; yv = y.map(function (x) { return miss(x) ? NaN : String(x).trim() === pos ? 1 : 0; }); }
      else { classes = L; yv = y.map(function (x) { return miss(x) ? NaN : L.indexOf(String(x).trim()); }); }
    }
    var items = [];
    I.forEach(function (c) {
      if (c.name === target || !c.numeric || c.constant) return;
      var x = col(t, c.name).map(num), s;
      if (classes) s = eta(x, yv, classes.length); else s = Math.abs(corr(x, yv));
      items.push({ name: c.name, s: s });
    });
    items.sort(function (a, b) { return b.s - a.s; });
    rep.rep = { items: items, task: task, measure: classes ? 'η (correlation ratio)' : task === 'reg' ? '|r| with ' + target : '|r| with ' + target + ' = Yes' };
    var strong = items.filter(function (i) { return i.s >= 0.1; }).length;
    return items.length ? strong + ' of ' + items.length + ' features linked (≥ 0.10)' : 'no numerical features';
  }
  function eta(x, g, k) {
    var n = 0, s = 0, gs = [], gn = []; for (var q = 0; q < k; q++) { gs.push(0); gn.push(0); }
    for (var i = 0; i < x.length; i++) { if (isNaN(x[i]) || isNaN(g[i])) continue; n++; s += x[i]; gs[g[i]] += x[i]; gn[g[i]]++; }
    var m = s / n, ssb = 0, sst = 0; for (q = 0; q < k; q++) if (gn[q]) ssb += gn[q] * Math.pow(gs[q] / gn[q] - m, 2);
    for (i = 0; i < x.length; i++) if (!isNaN(x[i]) && !isNaN(g[i])) sst += Math.pow(x[i] - m, 2);
    return sst > 0 ? Math.sqrt(ssb / sst) : 0;
  }

  var RUN = { gen: stGen, dq: stDQ, scale: stScale, enc: stEnc, rep: stRep };

  // ---------- UI ----------
  function targets() { var t = site().table(); return ML.colInfo(t.head, t.rows).filter(function (c) { return !c.constant && !c.id; }).map(function (c) { return c.name; }); }
  function pickTarget() {
    var L = targets(), s3 = tsel();
    if (s3 && L.indexOf(s3.value) >= 0) return (target = s3.value);
    if (target && L.indexOf(target) >= 0) return target;
    return (target = L.indexOf('Attrition') >= 0 ? 'Attrition' : L[L.length - 1]);
  }
  function newTarget(v) {
    var was = prepFor; target = v; reset();
    if (orig && was && was !== v) { restore('target changed to ' + v); note = 'The data was prepared for target ' + was + ', so ' + v + ' may have been scaled or used to make new features. The data went back to the version before preparation: prepare it again for ' + v + '.'; prepFor = null; }
  }
  function render() {
    var box = $('apwork'); if (!box || !site()) return;
    pickTarget();
    var all = STAGES.every(function (s) { return st[s.id] && st[s.id].done; }), t = site().table();
    var h = '<div class="ap-top"><label class="ap-tg"><span>TARGET <small>(left untouched)</small></span><select id="aptarget"' + (running ? ' disabled' : '') + '>' +
      targets().map(function (n) { return '<option' + (n === target ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></label>' +
      '<button id="apgo" type="button" class="btn ap-go"' + (running ? ' disabled' : '') + '>' + (running ? 'Preparing…' : all ? '↻ Prepare again' : '⚡ Prepare data automatically') + '</button></div>';
    h += '<div class="ap-stages">' + STAGES.map(function (s, i) {
      var x = st[s.id] || {}, cls = x.done ? 'done' : x.run ? 'run' : '';
      return '<button type="button" class="ap-st ' + cls + '" data-ap="' + s.id + '"' + (running ? ' disabled' : '') + ' aria-pressed="' + (x.done ? 'true' : 'false') + '">' +
        '<span class="ap-ck" aria-hidden="true">' + (x.done ? '✓' : x.run ? '' : i + 1) + '</span><b>' + esc(s.name) + '</b><small>' + esc(x.msg || s.sub) + '</small></button>';
    }).join('<span class="ap-arr" aria-hidden="true">›</span>') + '</div>';
    if (all) h += '<div class="ap-done"><p><span class="ap-ok">✓</span><b>Data prepared</b> · ' + t.rows.length.toLocaleString('en-US') + ' rows × ' + t.head.length + ' columns · target <b>' + esc(target) + '</b> · every change is a step in Data steps above</p>' +
      '<span class="ap-db"><button id="aprep" type="button" class="btn">Preparation report</button><button id="apopen" type="button" class="btn ap-open">Open prepared data</button></span></div>';
    else h += (note ? '<p class="ap-note">' + esc(note) + '</p>' : '') + '<p class="muted ap-hint">Click <b>Prepare data automatically</b> to run all five stages, or click one stage to run only that one. Each change is added to Data steps, so you can undo it.</p>';
    box.innerHTML = h;
  }
  function snapT() { var t = site().table(); return { head: t.head.slice(), rows: t.rows.map(function (r) { return r.slice(); }), name: t.name }; }
  // the data before preparation: preparing for another target starts again from it (a scaled target or a feature made from it would leak)
  function restore(why) {
    if (!orig) return; var o = orig;
    mine = true; try { site().replace([o.head].concat(o.rows.map(function (r) { return r.slice(); })), o.name, { tool: 'Restore', label: 'Auto · back to the data before preparation (' + why + ')' }); } finally { mine = false; }
  }
  function runStage(id, cb) {
    if (!orig) { orig = snapT(); }
    prepFor = target; note = '';
    st[id] = { run: true }; render();
    later(function () {
      var msg; try { msg = RUN[id](); st[id] = { done: true, msg: msg }; } catch (e) { st[id] = { msg: 'error: ' + e.message }; }
      render(); if (cb) later(cb, 350);
    }, 400);
  }
  function runAll() {
    if (running) return; if (orig && Object.keys(st).length) restore('prepare again'); reset(); running = true; var i = 0;
    (function next() { if (i >= STAGES.length) { running = false; render(); return; } runStage(STAGES[i++].id, next); })();
  }

  // ---------- report ----------
  function report() {
    var h = '', s;
    function sec(i, title, msg, body) { var d = st[STAGES[i].id] && st[STAGES[i].id].done; return '<div class="ap-rs"><h4><span class="ap-ck' + (d ? ' ok' : '') + '">' + (d ? '✓' : i + 1) + '</span>' + esc(title) + ' <small>' + esc(msg || '') + '</small></h4>' + body + '</div>'; }
    function list(arr, f) { return arr.length ? '<ul>' + arr.map(f).join('') + '</ul>' : '<p class="muted">Nothing to change.</p>'; }
    s = rep.gen || { items: [] };
    h += sec(0, 'Feature generation', (st.gen || {}).msg, list(s.items, function (o) { return '<li><b>' + esc(o.name) + '</b> = ' + esc(o.how) + ' <span class="muted">· ' + esc(o.why) + '</span></li>'; }));
    s = rep.dq || { dups: 0, dropped: [], miss: [], out: [] };
    h += sec(1, 'Data quality', (st.dq || {}).msg,
      '<p><b>Duplicate rows removed:</b> ' + s.dups + '</p>' +
      '<p><b>Columns removed:</b></p>' + list(s.dropped, function (o) { return '<li><b>' + esc(o.name) + '</b> · ' + esc(o.why) + '</li>'; }) +
      '<p><b>Missing values imputed:</b></p>' + list(s.miss, function (o) { return '<li><b>' + esc(o.name) + '</b> · ' + o.n + ' values → ' + esc(o.how) + '</li>'; }) +
      '<p><b>Outliers (IQR capping):</b></p>' + list(s.out, function (o) { return '<li><b>' + esc(o.name) + '</b> · ' + o.n + ' values ' + esc(o.how) + '</li>'; }));
    s = rep.scale || { items: [] };
    h += sec(2, 'Scaling · Standardization (x − mean) / std', (st.scale || {}).msg, list(s.items, function (o) { return '<li><b>' + esc(o.name) + '</b> · ' + esc(o.how) + '</li>'; }));
    s = rep.enc || { items: [] };
    h += sec(3, 'Encoding', (st.enc || {}).msg, list(s.items, function (o) { return '<li><b>' + esc(o.name) + '</b> · ' + esc(o.how) + '</li>'; }));
    s = rep.rep || { items: [] };
    var mx = s.items.length ? s.items[0].s || 1 : 1;
    h += sec(4, 'Feature report · target ' + (target || ''), (st.rep || {}).msg, s.items.length ? '<p class="muted">Measure: ' + esc(s.measure) + '. Strong features first; below 0.10 the link is weak.</p><div class="ap-bars">' +
      s.items.map(function (o) { return '<div class="ap-bar"><span>' + esc(o.name) + '</span><i style="width:' + Math.max(2, o.s / mx * 100).toFixed(0) + '%" class="' + (o.s >= 0.1 ? '' : 'weak') + '"></i><b>' + o.s.toFixed(3) + '</b></div>'; }).join('') + '</div>' +
      '' : '<p class="muted">No report yet.</p>');
    var M = $('apmodal'); if (!M) { M = document.createElement('div'); M.id = 'apmodal'; M.className = 'st-modal'; document.body.appendChild(M); }
    M.innerHTML = '<div class="st-box ap-box" role="dialog" aria-modal="true" aria-labelledby="aptitle"><div class="ap-rh"><h3 id="aptitle">Preparation report</h3><span><button type="button" class="btn" data-pdf>⬇ Download PDF</button><button type="button" class="btn ap-open" data-add>+ Add to report</button></span></div><p id="apmsg" class="muted" role="status"></p><p class="muted">' + esc(site().table().name) + ' · ' + site().table().rows.length.toLocaleString('en-US') + ' rows × ' + site().table().head.length + ' columns</p>' + h +
      '<div class="st-mb"><button type="button" class="btn" data-x>Close</button></div></div>';
    M.hidden = false; M.querySelector('[data-x]').focus({ preventScroll: true }); M.querySelector('.ap-box').scrollTop = 0;
    M.onclick = function (e) {
      if (e.target.closest('[data-pdf]')) return downloadPdf();
      if (e.target.closest('[data-add]')) return addToReport(e.target.closest('[data-add]'));
      if (e.target === M || e.target.closest('[data-x]')) M.hidden = true; };
    M.onkeydown = function (e) { if (e.key === 'Escape') M.hidden = true; };
  }

  // ---------- report as data: PDF and the site's Report ----------
  function sections() {
    var out = [], s;
    s = rep.gen || { items: [] };
    out.push({ t: '1 · Feature generation', m: (st.gen || {}).msg, rows: s.items.map(function (o) { return [o.name, o.how, o.why]; }), head: ['New column', 'Formula', 'Why'] });
    s = rep.dq || { dups: 0, dropped: [], miss: [], out: [] };
    out.push({ t: '2 · Data quality', m: (st.dq || {}).msg, head: ['Task', 'Column', 'What changed'],
      rows: [['Duplicate rows', '—', s.dups + ' removed']].concat(s.dropped.map(function (o) { return ['Column removed', o.name, o.why]; }), s.miss.map(function (o) { return ['Missing values', o.name, o.n + ' → ' + o.how]; }), s.out.map(function (o) { return ['Outliers (IQR)', o.name, o.n + ' ' + o.how]; })) });
    s = rep.scale || { items: [] };
    out.push({ t: '3 · Scaling · z-score', m: (st.scale || {}).msg, head: ['Feature', 'Mean and std'], rows: s.items.map(function (o) { return [o.name, o.how]; }) });
    s = rep.enc || { items: [] };
    out.push({ t: '4 · Encoding', m: (st.enc || {}).msg, head: ['Feature', 'Encoding'], rows: s.items.map(function (o) { return [o.name, o.how]; }) });
    s = rep.rep || { items: [] };
    out.push({ t: '5 · Feature report · target ' + (target || ''), m: ((st.rep || {}).msg || '') + (s.measure ? ' · ' + s.measure : ''), head: ['#', 'Feature', 'Link'], rows: s.items.map(function (o, i) { return [String(i + 1), o.name, o.s.toFixed(3)]; }) });
    return out;
  }
  function downloadPdf() {
    var PZ = window.HRPdfZip, msg = $('apmsg'); if (!PZ || !PZ.PDF) { msg.textContent = 'PDF is not available here.'; return; }
    var P = new PZ.PDF(595, 842), G = '#747480', INK = '#2E2E38', t = site().table(), y = 0;
    function np() { P.page(); P.rect(0, 0, 595, 6, '#FFE600'); P.text(48, 820, 'Data Science Academy · Preparation report · ' + t.name, 8, { color: G }); y = 54; }
    np(); P.text(48, y, 'Preparation report', 22, { bold: true }); y += 22; P.text(48, y, t.name + ' · ' + t.rows.length + ' rows × ' + t.head.length + ' columns · target ' + (target || ''), 10, { color: G }); y += 24;
    sections().forEach(function (sec) {
      if (y > 720) np(); P.text(48, y, sec.t, 13, { bold: true }); y += 15; if (sec.m) { P.text(48, y, sec.m, 9, { color: G, maxw: 499 }); y += 14; }
      var rows = sec.rows.length ? sec.rows : [['Nothing to change'].concat(sec.head.slice(1).map(function () { return ''; }))], cw = 499 / sec.head.length, rh = 13;
      if (y > 780) np(); P.rect(48, y, 499, rh, INK); sec.head.forEach(function (h, j) { P.text(52 + j * cw, y + 9, h, 7.5, { color: '#FFFFFF', bold: true, maxw: cw - 6 }); }); y += rh;
      rows.forEach(function (r, i) { if (y > 790) { np(); } if (i % 2) P.rect(48, y, 499, rh, '#F4F4F8'); r.forEach(function (v, j) { P.text(52 + j * cw, y + 9, String(v), 7.5, { maxw: cw - 6 }); }); y += rh; });
      y += 16; });
    var bytes = P.output(), u = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })), a = document.createElement('a');
    a.href = u; a.download = t.name.replace(/\.(csv|xlsx|tsv|txt)$/i, '') + '_preparation_report.pdf'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    msg.textContent = 'Downloaded ' + a.download;
  }
  function addToReport(b) {
    var R = window.HRReport, msg = $('apmsg'); if (!R || !R.add) { msg.textContent = 'The report is not available here.'; return; }
    var secs = sections(), rows = [];
    secs.slice(0, 4).forEach(function (sec) { sec.rows.forEach(function (r) { rows.push([sec.t.replace(/^\d · /, ''), r[0], r.slice(1).join(' · ')]); }); });
    var fr = (rep.rep || { items: [] }).items;
    R.add({ kind: 'prep', title: 'Automatic data preparation', sub: site().table().name + ' · target ' + (target || ''), table: { head: ['Stage', 'Column', 'What changed'], rows: rows },
      svg: fr.length ? barSvg(fr.slice(0, 20)) : null, note: secs.map(function (s) { return s.t + ': ' + (s.m || ''); }).join(' · ') });
    b.textContent = '✓ Added to report'; msg.textContent = 'Added to the report (top menu › Report).';
  }
  function barSvg(arr) {
    var W = 520, rh = 22, H = arr.length * rh + 20, L = 170, mx = arr[0].s || 1, NS = 'http://www.w3.org/2000/svg';
    var s = "<svg xmlns='" + NS + "' viewBox='0 0 " + W + ' ' + H + "' width='" + W + "' height='" + H + "'>";
    arr.forEach(function (o, i) { var y = 10 + i * rh, w = (W - L - 70) * o.s / mx;
      s += "<text x='" + (L - 8) + "' y='" + (y + 14) + "' text-anchor='end' font-size='12' font-family='Helvetica, Arial, sans-serif' fill='#2E2E38'>" + esc(o.name.length > 24 ? o.name.slice(0, 23) + '…' : o.name) + '</text>';
      s += "<rect x='" + L + "' y='" + (y + 3) + "' width='" + Math.max(2, w).toFixed(1) + "' height='15' rx='2' fill='" + (o.s >= 0.1 ? '#188CE5' : '#C4C4CD') + "'/>";
      s += "<text x='" + (L + w + 6).toFixed(1) + "' y='" + (y + 14) + "' font-size='11' font-family='Helvetica, Arial, sans-serif' fill='#2E2E38'>" + o.s.toFixed(3) + '</text>'; });
    return s + '</svg>';
  }

  function css() {
    var s = document.createElement('style');
    s.textContent = '.ap-panel{display:block}.ap-panel[hidden]{display:none}.ap-top{display:flex;gap:18px;align-items:flex-end;flex-wrap:wrap;margin-bottom:16px}.ap-tg{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;letter-spacing:.06em;color:var(--g)}.ap-tg small{font-weight:400;letter-spacing:0}' +
      '.ap-tg select{font-size:16px;padding:8px 10px;border:2px solid var(--ink);background:#fff;min-width:240px}.ap-go{font-size:16px;padding:12px 22px}' +
      '.ap-stages{display:flex;align-items:stretch;gap:6px;flex-wrap:wrap}.ap-arr{align-self:center;color:var(--lg);font-size:22px}' +
      '.ap-st{flex:1;min-width:150px;display:flex;flex-direction:column;align-items:flex-start;gap:4px;text-align:left;padding:14px 14px;background:#fff;border:2px solid #DCDCE3;cursor:pointer;font:inherit;color:var(--ink);transition:background .25s,border-color .25s}' +
      '.ap-st:hover:not(:disabled){border-color:var(--ink)}.ap-st b{font-size:15px}.ap-st small{font-size:12px;color:var(--g);line-height:1.35}' +
      '.ap-ck{display:inline-flex;width:24px;height:24px;align-items:center;justify-content:center;border:2px solid #B9B9C4;border-radius:5px;font-size:13px;font-weight:700;color:var(--g);background:#fff;flex:0 0 24px}' +
      '.ap-st.run{border-color:var(--blue)}.ap-st.run .ap-ck{border-color:var(--blue);border-top-color:transparent;border-radius:50%;animation:apspin .8s linear infinite}@keyframes apspin{to{transform:rotate(360deg)}}' +
      '.ap-st.done{background:#E3F4EC;border-color:#1F9D57}.ap-st.done .ap-ck,.ap-ck.ok{background:#1F9D57;border-color:#1F9D57;color:#fff}.ap-st.done small{color:#17663B}' +
      '.ap-done{display:flex;justify-content:space-between;align-items:center;gap:14px;flex-wrap:wrap;margin-top:16px;padding:14px 18px;background:#E3F4EC;border-left:6px solid #1F9D57}.ap-done p{margin:0}.ap-done .ap-db{display:flex;gap:10px}.ap-open{background:#fff;color:var(--ink);border:2px solid var(--ink)}' +
      '.ap-ok{display:inline-flex;width:22px;height:22px;border-radius:50%;background:#1F9D57;color:#fff;align-items:center;justify-content:center;font-size:13px;margin-right:8px}.ap-hint{margin:12px 0 0}' +
      '.ap-box{max-width:760px;max-height:86vh;overflow:auto}.ap-rh{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.ap-rh h3{margin:0}.ap-rh span{display:flex;gap:8px}.ap-rs{border-top:1px solid #E6E6EC;padding:12px 0}.ap-rs h4{display:flex;align-items:center;gap:10px;margin:0 0 8px;font-size:16px}.ap-rs h4 small{font-weight:400;color:var(--g)}' +
      '.ap-rs ul{margin:4px 0 8px 18px;padding:0;font-size:14px}.ap-rs p{margin:6px 0;font-size:14px}.ap-bars{display:flex;flex-direction:column;gap:5px}' +
      '.ap-bar{display:grid;grid-template-columns:190px 1fr 56px;align-items:center;gap:10px;font-size:13px}.ap-bar span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.ap-bar i{display:block;height:12px;background:var(--blue)}.ap-bar i.weak{background:var(--lg)}.ap-bar b{text-align:right}' +
      '.ap-note{margin:14px 0 0;padding:12px 16px;background:#FFF8D6;border-left:6px solid var(--ink);font-size:14px}' +
      '@media screen and (max-width:900px){.ap-arr{display:none}.ap-st{min-width:45%}}';
    document.head.appendChild(s);
  }

  // the target select of the session showing (Session 3 or 4: the panel moves with the session)
  function tsel() { var m = document.querySelector('#sess4:not([hidden])'); return m ? $('x4s3target') : $('s3target'); }
  function mount() {
    if (!$('appanel')) return;
    var wait = setInterval(function () {
      if (!site() || !site().table || !window.ML) return; clearInterval(wait); css();
      dataName = site().table().name;
      site().onData(function () { if (mine) return; reset(); target = null; orig = null; prepFor = null; note = ''; if (!$('appanel').hidden) render(); });
    }, 100);
    // shown as step 1 of Build a model: draw whenever the panel opens
    new MutationObserver(function () { if (!$('appanel').hidden) render(); }).observe($('appanel'), { attributes: true, attributeFilter: ['hidden'] });
    // the target is shared with step 2 (Target, features and partition)
    document.addEventListener('change', function (e) { if ((e.target.id === 's3target' || e.target.id === 'x4s3target') && e.target.value !== target) { newTarget(e.target.value); if (!$('appanel').hidden) render(); } });
    $('appanel').addEventListener('click', function (e) {
      var b;
      if (e.target.closest('#apgo')) return runAll();
      if (e.target.closest('#aprep')) return report();
      if (e.target.closest('#apopen')) { var f = $('b-full'); if (f) f.click(); return; }
      if ((b = e.target.closest('[data-ap]')) && !running) runStage(b.getAttribute('data-ap'));
    });
    $('appanel').addEventListener('change', function (e) {
      if (e.target.id !== 'aptarget') return; newTarget(e.target.value);
      var s3 = tsel(); if (s3 && s3.value !== target) { s3.value = target; s3.dispatchEvent(new Event('change', { bubbles: true })); }
      render(); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
