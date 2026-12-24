/* Session 4 · Deployment. Models built on the Session 4 page are remembered; "＋ Add to deployment" puts one on the
   deployment list. Pick a model and a channel:
   Excel / CSV: every row with its prediction (and probability), plus scoring a new file;
   By hand: a prediction page with one input per feature (several cases at once: values separated by commas);
   SQL: an SQLite database in the browser (sql.js) with the data, the predictions and a new_cases table you can fill
   with INSERT and score. The model is the same one that was built: new rows are prepared with the Training settings. */
(function () {
  'use strict';
  function DEP(P, SESS, API) {
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function f2(x, d) { if (x == null || isNaN(x)) return '–'; d = d == null ? 3 : d; return Math.abs(x) >= 1000 ? x.toLocaleString('en-US', { maximumFractionDigits: 1 }) : (+x).toFixed(d); }
  function miss(v) { return v == null || String(v).trim() === '' || /^(nan|null|na|n\/a)$/i.test(String(v).trim()); }
  function num(v) { if (miss(v)) return NaN; var n = Number(String(v).trim()); return isFinite(n) ? n : NaN; }
  function later(f) { setTimeout(f, 30); }
  function api() { return window[API]; }
  var D = { sel: null, mode: null, SQL: null, db: null, dbFor: null, last: null };

  function download(name, data, type) {
    var blob = new Blob([data], { type: type });
    return (window.claude && window.claude.use ? window.claude.use('downloads') : Promise.resolve(null)).then(function (d) {
      if (d) return d.save({ filename: name, data: blob });
      var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    });
  }
  function csvOf(head, rows) { var q = function (v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }; return [head].concat(rows).map(function (r) { return r.map(q).join(','); }).join('\n'); }
  function base(B) { return (B.target + '_' + B.short).replace(/[^A-Za-z0-9_]+/g, '_'); }
  function task(B) { return B.P.task; }
  function predCols(B) { return task(B) === 'reg' ? ['$prediction'] : ['$prediction', task(B) === 'bin' ? '$probability_' + B.P.classes[B.P.pos] : '$probability']; }

  // every row of the data the model was built on, with partition, prediction and probability
  function allRows(B) {
    var p = B.P, sn = B.snap, trS = {}, teS = {}; p.tr.forEach(function (i) { trS[i] = 1; }); p.te.forEach(function (i) { teS[i] = 1; });
    var head = sn.head.concat(['$partition']).concat(predCols(B));
    var rows = sn.rows.map(function (r, i) {
      var o = r.slice(); while (o.length < sn.head.length) o.push('');
      o.push(trS[i] ? 'Training' : teS[i] ? 'Testing' : 'new');
      if (task(B) === 'reg') o.push(Math.round(B.pr.pred[i] * 100) / 100);
      else { var v = B.pr.proba[i], pp = task(B) === 'bin' ? v[p.pos] : Math.max.apply(null, v); o.push(task(B) === 'bin' ? (pp >= (B.thr || 0.5) ? p.classes[p.pos] : p.classes[1 - p.pos]) : p.classes[B.pr.pred[i]]); o.push(Math.round(pp * 10000) / 10000); }
      return o;
    });
    return { head: head, rows: rows };
  }
  // align rows of another table (by column name) to the model's data
  function align(B, head, rows) {
    var sn = B.snap, J = sn.head.map(function (h) { var j = head.indexOf(h); if (j < 0) j = head.map(function (x) { return String(x).toLowerCase().trim(); }).indexOf(String(h).toLowerCase()); return j; });
    var missing = B.P.feats.filter(function (f) { return J[sn.head.indexOf(f)] < 0; });
    return { rows: rows.map(function (r) { return J.map(function (j) { return j >= 0 ? r[j] : ''; }); }), missing: missing };
  }
  function predOut(B, res) { return task(B) === 'reg' ? [Math.round(res.pred * 100) / 100] : [res.pred, Math.round(res.prob * 10000) / 10000]; }

  // ---------- panel ----------
  function card(B, i, on) {
    var mm = api().metrics(B), p = B.P;
    return '<div class="dp-card' + (on ? ' on' : '') + '"><p class="dp-n">' + (i + 1) + '</p><h4>' + esc(B.name) + '</h4><p class="dp-t">Target <b>' + esc(B.target) + '</b> · ' + (p.task === 'reg' ? 'regression' : 'classification') + ' · ' + p.feats.length + ' features</p>' +
      '<div class="dp-m">' + mm.map(function (m) { return '<span><b>' + m[1] + '</b>' + m[0] + '</span>'; }).join('') + '</div><p class="dp-d">Built ' + new Date(B.at || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' · data ' + esc(B.snap.name) + ' · ' + B.snap.rows.length.toLocaleString('en-US') + ' rows</p>' +
      '<div class="dp-b"><button type="button" class="btn' + (on ? '' : ' ghostb') + '" data-dsel="' + i + '">' + (on ? '✓ Selected' : 'Select') + '</button><button type="button" class="lnk" data-drem="' + i + '">Remove</button></div></div>';
  }
  function render() {
    var box = $(P + 'dpwork'); if (!box || !api()) return;
    var L = api().list(), all = api().built().filter(function (B) { return L.indexOf(B) < 0; });
    if (D.sel && L.indexOf(D.sel) < 0) { D.sel = null; D.mode = null; }
    if (!D.sel && L.length) D.sel = L[L.length - 1];
    var h = '<p class="dpk">MODELS IN DEPLOYMENT · ' + L.length + '</p>';
    if (!L.length) h += '<p class="dp-empty">No model in deployment yet. Build a model in <b>Build &amp; tune a model</b> or <b>Ensemble learning</b>, then click <b>＋ Add to deployment</b>' + (all.length ? ', or add one of the models below.' : '.') + '</p>';
    else h += '<div class="dp-cards">' + L.map(function (B, i) { return card(B, i, B === D.sel); }).join('') + '</div>';
    if (all.length) h += '<details class="dp-more"' + (L.length ? '' : ' open') + '><summary>Models built in this session but not in deployment · ' + all.length + '</summary><table class="citbl"><tbody>' + all.map(function (B, i) { var mm = api().metrics(B); return '<tr><td><b>' + esc(B.name) + '</b></td><td>' + esc(B.target) + '</td><td>' + mm.map(function (m) { return m[0] + ' ' + m[1]; }).join(' · ') + '</td><td><button type="button" class="lnk" data-dadd="' + i + '">＋ Add to deployment</button></td></tr>'; }).join('') + '</tbody></table></details>';
    if (D.sel) {
      h += '<p class="dpk" style="margin-top:22px">DEPLOY “' + esc(D.sel.name.toUpperCase()) + '” TO</p><div class="dp-ch">' +
        [['excel', 'Excel', 'every row with its prediction · .xlsx · or score a new file'], ['csv', 'CSV', 'the same as a .csv file for any tool'], ['hand', 'By hand', 'a prediction page: type the features, get the prediction'], ['sql', 'SQL database', 'SQLite: tables, queries, score new rows with SQL']]
          .map(function (c) { return '<button type="button" data-dch="' + c[0] + '" class="' + (D.mode === c[0] ? 'on' : '') + '"><b>' + c[1] + '</b><span>' + c[2] + '</span></button>'; }).join('') + '</div>';
    }
    box.innerHTML = h;
    var n = $(P + 'dpcount'); if (n) { n.textContent = L.length; n.hidden = !L.length; }
  }
  function out(h) { var o = $(P + 'dpout'); o.innerHTML = h; o.hidden = false; setTimeout(function () { o.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 30); }
  function head(B, title, sub) { return '<div class="dl"><div class="dl-hd"><div><p class="dl-ey">Deployment · ' + esc(title) + '<i></i></p><h3>' + esc(B.name) + '</h3><p class="dl-sub">' + sub + '</p></div></div>'; }

  // ---------- Excel / CSV ----------
  function fileOut(kind) {
    var B = D.sel, A = allRows(B), pc = predCols(B), show = A.rows.slice(0, 8), jt = B.snap.head.indexOf(B.target), idc = B.snap.head[0];
    var h = head(B, kind === 'excel' ? 'Excel' : 'CSV', 'Target <b>' + esc(B.target) + '</b> · ' + A.rows.length.toLocaleString('en-US') + ' rows · ' + A.head.length + ' columns (the data + $partition + ' + pc.join(', ') + ')');
    h += '<section class="dl-p dl-pi"><p class="dl-pt">1 · Predictions for every row of the data</p><div class="citw"><table class="citbl"><thead><tr><th>' + esc(idc) + '</th><th>' + esc(B.target) + ' (actual)</th><th>$partition</th>' + pc.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      show.map(function (r) { var o = r.slice(-pc.length - 1); return '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[jt]) + '</td><td>' + esc(o[0]) + '</td>' + o.slice(1).map(function (v) { return '<td><b>' + esc(v) + '</b></td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="dup-act"><button type="button" class="btn" data-ddl="' + kind + '">⬇ Download ' + (kind === 'excel' ? 'Excel (.xlsx)' : 'CSV') + ' · ' + A.rows.length.toLocaleString('en-US') + ' rows</button></div><p class="muted ml-hint" id="' + P + 'dpdmsg" role="status"></p></section>';
    h += '<section class="dl-p dl-pi"><p class="dl-pt">2 · Score a new file (batch prediction)</p><p class="ml-read">Upload a CSV or Excel file with the same feature columns (' + esc(B.P.feats.slice(0, 8).join(', ')) + (B.P.feats.length > 8 ? ' …' : '') + '). The target column is not needed. You get the file back with the prediction' + (task(B) === 'reg' ? '' : ' and probability') + ' columns.</p>' +
      '<label class="upt dp-up"><b>⬆ Choose a file to score</b><span>.csv or .xlsx</span><input type="file" data-dscore="' + kind + '" accept=".csv,.xlsx,.tsv,.txt"></label><div id="' + P + 'dpscore"></div></section></div>';
    out(h);
  }
  function saveFile(kind, head, rows, name) {
    var msg = $(P + 'dpdmsg');
    var p = kind === 'excel' ? download(name + '.xlsx', window.HRPdfZip.xlsx(head, rows), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') : download(name + '.csv', '\ufeff' + csvOf(head, rows), 'text/csv;charset=utf-8');
    return p.then(function () { if (msg) msg.textContent = '✓ ' + name + (kind === 'excel' ? '.xlsx' : '.csv') + ' is ready (' + rows.length.toLocaleString('en-US') + ' rows).'; }).catch(function (e) { if (msg) msg.textContent = e && e.code === 'declined' ? 'Download cancelled.' : 'Download failed.'; });
  }
  function scoreFile(file, kind) {
    var B = D.sel, box = $(P + 'dpscore'); box.innerHTML = '<p class="muted">Reading ' + esc(file.name) + '…</p>';
    window.HRUpload.readFile(file).then(function (all) {
      all = all.filter(function (r) { return r.some(function (v) { return !miss(v); }); });
      var hd = all[0].map(String), rows = all.slice(1), al = align(B, hd, rows);
      if (al.missing.length === B.P.feats.length) throw new Error('None of the model’s features is in this file (' + B.P.feats.slice(0, 5).join(', ') + ' …).');
      box.innerHTML = '<p class="muted">Predicting ' + rows.length.toLocaleString('en-US') + ' rows…</p>';
      later(function () {
        try {
          var res = api().predict(B, al.rows), pc = predCols(B), outH = hd.concat(pc), outR = rows.map(function (r, i) { return r.concat(predOut(B, res[i])); });
          var h = (al.missing.length ? '<p class="err">Missing in the file (treated as empty, so the Training median / “(missing)” is used): ' + esc(al.missing.join(', ')) + '</p>' : '') +
            '<div class="citw"><table class="citbl"><thead><tr>' + outH.slice(0, 5).concat(pc).map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + outR.slice(0, 6).map(function (r) { return '<tr>' + r.slice(0, 5).concat(r.slice(-pc.length)).map(function (v, k) { return '<td>' + (k >= 5 ? '<b>' + esc(v) + '</b>' : esc(v)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
            '<div class="dup-act"><button type="button" class="btn" data-dsdl="' + kind + '">⬇ Download the scored file · ' + outR.length.toLocaleString('en-US') + ' rows</button></div>';
          D.scored = { head: outH, rows: outR, name: file.name.replace(/\.[^.]+$/, '') + '_scored_' + base(B) };
          box.innerHTML = h;
        } catch (e) { box.innerHTML = '<p class="err">' + esc(e.message) + '</p>'; }
      });
    }).catch(function (e) { box.innerHTML = '<p class="err">Could not read the file: ' + esc(e.message) + '</p>'; });
  }

  // ---------- By hand: prediction page ----------
  function featInfo(B) {
    var sn = B.snap;
    return B.P.feats.map(function (f) {
      var j = sn.head.indexOf(f), raw = B.P.raw.filter(function (r) { return r.name === f; })[0];
      if (raw && raw.type === 'num') { var v = B.P.tr.map(function (i) { return raw.vals[i]; }).filter(function (x) { return !isNaN(x); }).sort(function (a, b) { return a - b; }); return { name: f, num: true, lo: v[0], hi: v[v.length - 1], med: v[Math.floor(v.length / 2)], ints: v.every(function (x) { return x === Math.round(x); }) }; }
      var cnt = {}; B.P.tr.forEach(function (i) { var s = raw ? raw.vals[i] : String(sn.rows[i][j]); cnt[s] = (cnt[s] || 0) + 1; });
      var lv = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; }).filter(function (x) { return x !== '(missing)'; });
      return { name: f, num: false, levels: lv, mode: lv[0] };
    });
  }
  function handOut() {
    var B = D.sel, FI = featInfo(B);
    var h = head(B, 'Prediction page', 'Type the features of a case and press Predict. For several cases at once, separate the values with commas: a single value is used for every case.');
    h += '<section class="dl-p dl-pi dp-form"><div class="dp-fh"><p class="dl-pt">Features · ' + FI.length + '</p><div><button type="button" class="lnk" data-dfill="typ">Fill with a typical case</button><button type="button" class="lnk" data-dfill="ex">Fill with 3 example cases</button><button type="button" class="lnk" data-dfill="clr">Clear</button></div></div><div class="dp-grid">' +
      FI.map(function (f, q) { return '<label><span>' + esc(f.name) + '</span><input type="text" data-dfe="' + q + '" list="' + P + 'dl' + q + '" placeholder="' + (f.num ? 'e.g. ' + f2(f.med, f.ints ? 0 : 2) : 'e.g. ' + esc(f.mode)) + '"><small>' + (f.num ? 'number · ' + f2(f.lo, f.ints ? 0 : 2) + ' to ' + f2(f.hi, f.ints ? 0 : 2) : esc(f.levels.slice(0, 5).join(' / ')) + (f.levels.length > 5 ? ' …' : '')) + '</small>' + (f.num ? '' : '<datalist id="' + P + 'dl' + q + '">' + f.levels.map(function (l) { return '<option value="' + esc(l) + '">'; }).join('') + '</datalist>') + '</label>'; }).join('') +
      '</div><div class="dpfoot"><p id="' + P + 'dpfmsg" class="err" role="alert"></p><button type="button" class="btn" id="' + P + 'dppred" style="margin-left:auto">Predict →</button></div></section><div id="' + P + 'dpres"></div></div>';
    out(h); D.FI = FI;
  }
  function fill(kind) {
    var FI = D.FI, B = D.sel; if (!FI) return;
    var ex = [], idx = B.P.te.slice(0, 3); if (idx.length < 3) idx = B.P.tr.slice(0, 3);
    FI.forEach(function (f, q) {
      var inp = document.querySelector('[data-dfe="' + q + '"]'); if (!inp) return;
      if (kind === 'clr') inp.value = '';
      else if (kind === 'typ') inp.value = f.num ? f2(f.med, f.ints ? 0 : 2).replace(/,/g, '') : f.mode;
      else { var j = B.snap.head.indexOf(f.name); inp.value = idx.map(function (i) { return String(B.snap.rows[i][j]).replace(/,/g, ' '); }).join(', '); }
    });
  }
  function predictHand() {
    var B = D.sel, FI = D.FI, msg = $(P + 'dpfmsg'); msg.textContent = '';
    var vals = FI.map(function (f, q) { var v = document.querySelector('[data-dfe="' + q + '"]').value; return v.trim() === '' ? [''] : v.split(',').map(function (x) { return x.trim(); }); });
    var n = Math.max.apply(null, vals.map(function (v) { return v.length; })), bad = [];
    vals.forEach(function (v, q) { if (v.length !== 1 && v.length !== n) bad.push(FI[q].name + ' has ' + v.length + ' values'); });
    if (bad.length) { msg.textContent = 'Give 1 or ' + n + ' values for every feature: ' + bad.join('; ') + '.'; return; }
    var warn = [];
    vals.forEach(function (v, q) { var f = FI[q]; v.forEach(function (x) { if (x === '') return; if (f.num && isNaN(num(x))) warn.push(f.name + ': “' + x + '” is not a number'); if (!f.num && f.levels.indexOf(x) < 0) warn.push(f.name + ': “' + x + '” was not seen in Training'); }); });
    var cases = []; for (var c = 0; c < n; c++) cases.push(FI.map(function (f, q) { return vals[q].length === 1 ? vals[q][0] : vals[q][c]; }));
    var sn = B.snap, rows = cases.map(function (cs) { var r = sn.head.map(function () { return ''; }); FI.forEach(function (f, q) { r[sn.head.indexOf(f.name)] = cs[q]; }); return r; });
    var go = $(P + 'dppred'); go.disabled = true; go.textContent = 'Predicting…';
    later(function () {
      try {
        var res = api().predict(B, rows), reg = task(B) === 'reg';
        var big = n === 1 ? '<div class="dp-big"><p>Predicted ' + esc(B.target) + '</p><b>' + (reg ? f2(res[0].pred, 2) : esc(res[0].pred)) + '</b>' + (reg ? '' : '<span>probability of ' + esc(res[0].probOf) + ': <b>' + (100 * res[0].prob).toFixed(1) + '%</b>' + (task(B) === 'bin' ? ' · threshold ' + (B.thr || 0.5).toFixed(2) : '') + '</span><div class="dp-pb"><i style="width:' + (100 * res[0].prob).toFixed(1) + '%"></i></div>') + '</div>' : '';
        var h = '<section class="dl-p dl-pi">' + big + '<p class="dl-pt">' + n + ' case' + (n > 1 ? 's' : '') + '</p><div class="citw"><table class="citbl"><thead><tr><th>Case</th><th>Prediction</th>' + (reg ? '' : '<th>Probability</th>') + FI.map(function (f) { return '<th>' + esc(f.name) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          cases.map(function (cs, i) { return '<tr><td>' + (i + 1) + '</td><td class="dp-pr"><b>' + (reg ? f2(res[i].pred, 2) : esc(res[i].pred)) + '</b></td>' + (reg ? '' : '<td class="dp-pr"><b>' + (100 * res[i].prob).toFixed(1) + '%</b></td>') + cs.map(function (v) { return '<td>' + esc(v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
          (warn.length ? '<p class="err">Check: ' + esc(warn.slice(0, 6).join(' · ')) + (warn.length > 6 ? ' …' : '') + '. Unknown categories and empty values are treated like a missing value.</p>' : '') + '</section>';
        $(P + 'dpres').innerHTML = h; $(P + 'dpres').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } catch (e) { msg.textContent = 'Could not predict: ' + e.message; }
      go.disabled = false; go.textContent = 'Predict →';
    });
  }

  // ---------- SQL (SQLite in the browser) ----------
  function sqlLib() {
    if (D.SQL) return Promise.resolve(D.SQL);
    return new Promise(function (ok, bad) {
      function init() { window.initSqlJs({ locateFile: function (f) { return f; } }).then(function (S) { D.SQL = S; ok(S); }).catch(bad); }
      if (window.initSqlJs) return init();
      var s = document.createElement('script'); s.src = 'sql-wasm.js'; s.onload = init; s.onerror = function () { bad(new Error('Could not load SQLite.')); }; document.head.appendChild(s);
    });
  }
  function qi(n) { return '"' + String(n).replace(/"/g, '""') + '"'; }
  function tname(B) { return 'model_' + base(B).toLowerCase(); }
  function buildDb(B) {
    var db = new D.SQL.Database(), sn = B.snap, A = allRows(B), feats = B.P.feats, numF = {};
    B.P.raw.forEach(function (r) { numF[r.name] = r.type === 'num'; });
    var ty = function (h) { return numF[h] || (h === B.target && task(B) === 'reg') ? 'REAL' : 'TEXT'; };
    db.run('CREATE TABLE data (row_id INTEGER PRIMARY KEY, ' + sn.head.map(function (h) { return qi(h) + ' ' + ty(h); }).join(', ') + ')');
    var ins = db.prepare('INSERT INTO data VALUES (' + ['?'].concat(sn.head.map(function () { return '?'; })).join(',') + ')');
    db.run('BEGIN'); sn.rows.forEach(function (r, i) { ins.run([i + 1].concat(sn.head.map(function (h, j) { var v = r[j]; if (miss(v)) return null; return ty(h) === 'REAL' ? num(v) : String(v); }))); }); db.run('COMMIT'); ins.free();
    var reg = task(B) === 'reg';
    db.run('CREATE TABLE predictions (row_id INTEGER PRIMARY KEY, partition TEXT, actual ' + (reg ? 'REAL' : 'TEXT') + ', prediction ' + (reg ? 'REAL' : 'TEXT') + (reg ? '' : ', probability REAL') + ')');
    var jt = sn.head.indexOf(B.target), ip = db.prepare('INSERT INTO predictions VALUES (?,?,?,?' + (reg ? '' : ',?') + ')'), L = A.head.length;
    db.run('BEGIN'); A.rows.forEach(function (r, i) { var o = r.slice(sn.head.length); var act = miss(r[jt]) ? null : reg ? num(r[jt]) : String(r[jt]); ip.run(reg ? [i + 1, o[0], act, o[1]] : [i + 1, o[0], act, o[1], o[2]]); }); db.run('COMMIT'); ip.free();
    db.run('CREATE TABLE new_cases (case_id INTEGER PRIMARY KEY AUTOINCREMENT, ' + feats.map(function (f) { return qi(f) + ' ' + ty(f); }).join(', ') + ')');
    db.run('CREATE TABLE model_info (key TEXT, value TEXT)');
    var mi = [['model', B.name], ['target', B.target], ['task', task(B)], ['features', feats.join(', ')], ['training_rows', String(B.P.tr.length)], ['testing_rows', String(B.P.te.length)]].concat(api().metrics(B).map(function (m) { return ['testing_' + m[0], m[1]]; }));
    mi.forEach(function (r) { db.run('INSERT INTO model_info VALUES (?,?)', r); });
    return db;
  }
  function typical(B) { return featInfo(B).map(function (f) { return f.num ? (f.ints ? Math.round(f.med) : +f2(f.med, 2)) : "'" + String(f.mode).replace(/'/g, "''") + "'"; }); }
  function sqlOut() {
    var B = D.sel;
    out(head(B, 'SQL database', 'Loading SQLite…') + '</div>');
    sqlLib().then(function () {
      if (D.dbFor !== B) { if (D.db) D.db.close(); D.db = buildDb(B); D.dbFor = B; }
      var feats = B.P.feats, ex = [
        ['Predictions', 'SELECT * FROM predictions LIMIT 10;'],
        ['Count by prediction', task(B) === 'reg' ? 'SELECT partition, COUNT(*) AS n, ROUND(AVG(prediction), 2) AS avg_prediction, ROUND(AVG(ABS(actual - prediction)), 2) AS MAE\nFROM predictions GROUP BY partition;' : 'SELECT partition, prediction, COUNT(*) AS n, ROUND(AVG(probability), 3) AS avg_probability\nFROM predictions GROUP BY partition, prediction;'],
        ['Join data + predictions', 'SELECT d.row_id, ' + feats.slice(0, 3).map(function (f) { return 'd.' + qi(f); }).join(', ') + ', p.actual, p.prediction' + (task(B) === 'reg' ? '' : ', p.probability') + '\nFROM data d JOIN predictions p ON p.row_id = d.row_id\nWHERE p.partition = \'Testing\'' + (task(B) === 'reg' ? '\nORDER BY ABS(p.actual - p.prediction) DESC' : '\nORDER BY p.probability DESC') + '\nLIMIT 10;'],
        ['Insert a new case', 'INSERT INTO new_cases (' + feats.map(qi).join(', ') + ')\nVALUES (' + typical(B).join(', ') + ');'],
        ['Scored new cases', 'SELECT case_id, prediction' + (task(B) === 'reg' ? '' : ', probability') + ', ' + feats.slice(0, 4).map(qi).join(', ') + ', scored_at\nFROM new_cases_scored;'],
        ['Model info', 'SELECT * FROM model_info;']
      ];
      D.ex = ex;
      var h = head(B, 'SQL database', 'SQLite database in your browser · <b>deployment_' + esc(base(B)) + '.db</b> · tables: data, predictions, new_cases, model_info');
      h += '<div class="dl-g2 dp-sql"><section class="dl-p"><p class="dl-pt">Tables</p><div id="' + P + 'dpschema">' + schema() + '</div><div class="dup-act"><button type="button" class="btn" data-dsql="score">Score new_cases →</button><button type="button" class="btn ghostb" data-dsql="dl">⬇ Download .db</button></div><p class="muted ml-hint">1 · INSERT rows into <code>new_cases</code> (or use the example). 2 · <b>Score new_cases</b> writes the predictions into <code>new_cases_scored</code>. 3 · Query it, or download the database and open it in DB Browser for SQLite, DBeaver, Python (sqlite3) or Power BI.</p></section>' +
        '<section class="dl-p"><p class="dl-pt">SQL</p><div class="dp-exs">' + ex.map(function (e, i) { return '<button type="button" class="lnk" data-dex="' + i + '">' + esc(e[0]) + '</button>'; }).join('') + '</div><textarea id="' + P + 'dpsql" class="dp-ta" spellcheck="false">' + esc(ex[0][1]) + '</textarea><div class="dpfoot"><p id="' + P + 'dpsmsg" class="err" role="alert"></p><button type="button" class="btn" data-dsql="run" style="margin-left:auto">Run SQL ▶</button></div><div id="' + P + 'dpsres"></div></section></div></div>';
      out(h); runSql();
    }).catch(function (e) { out(head(B, 'SQL database', '<span class="err">' + esc(e.message) + '</span>') + '</div>'); });
  }
  function schema() {
    var db = D.db, t = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY rowid")[0];
    return '<ul class="dp-tabs">' + (t ? t.values.map(function (r) { var nm = r[0], n = db.exec('SELECT COUNT(*) FROM ' + qi(nm))[0].values[0][0], cs = db.exec('PRAGMA table_info(' + qi(nm) + ')')[0]; return '<li><details><summary><b>' + esc(nm) + '</b><span>' + n.toLocaleString('en-US') + ' rows · ' + (cs ? cs.values.length : 0) + ' columns</span></summary><small>' + (cs ? cs.values.map(function (c) { return esc(c[1]) + ' <i>' + esc(c[2]) + '</i>'; }).join(', ') : '') + '</small></details></li>'; }).join('') : '') + '</ul>';
  }
  function grid(res) {
    if (!res || !res.length) return '<p class="muted">Done. No rows to show.</p>';
    var r = res[res.length - 1];
    return '<div class="citw"><table class="citbl"><thead><tr>' + r.columns.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + r.values.slice(0, 50).map(function (v) { return '<tr>' + v.map(function (x) { return '<td>' + (x == null ? '<span class="muted">NULL</span>' : esc(typeof x === 'number' && !Number.isInteger(x) ? Math.round(x * 10000) / 10000 : x)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' + (r.values.length > 50 ? '<p class="muted ml-hint">First 50 of ' + r.values.length + ' rows.</p>' : '');
  }
  function runSql() {
    var msg = $(P + 'dpsmsg'), q = $(P + 'dpsql').value; msg.textContent = '';
    try { var res = D.db.exec(q); $(P + 'dpsres').innerHTML = grid(res); var ch = D.db.getRowsModified(); if (!res.length && ch) $(P + 'dpsres').innerHTML = '<p class="ml-new">✓ ' + ch + ' row' + (ch > 1 ? 's' : '') + ' changed.</p>'; $(P + 'dpschema').innerHTML = schema(); }
    catch (e) { msg.textContent = e.message; }
  }
  function scoreSql() {
    var B = D.sel, db = D.db, msg = $(P + 'dpsmsg'); msg.textContent = '';
    var r = db.exec('SELECT * FROM new_cases ORDER BY case_id')[0];
    if (!r || !r.values.length) { msg.textContent = 'new_cases is empty: INSERT a row first (example: “Insert a new case”).'; return; }
    var sn = B.snap, rows = r.values.map(function (v) { var o = sn.head.map(function () { return ''; }); r.columns.forEach(function (c, k) { var j = sn.head.indexOf(c); if (j >= 0) o[j] = v[k] == null ? '' : String(v[k]); }); return o; });
    later(function () {
      try {
        var res = api().predict(B, rows), reg = task(B) === 'reg';
        db.run('DROP TABLE IF EXISTS new_cases_scored');
        db.run('CREATE TABLE new_cases_scored AS SELECT * FROM new_cases WHERE 0');
        db.run('ALTER TABLE new_cases_scored ADD COLUMN prediction ' + (reg ? 'REAL' : 'TEXT')); if (!reg) db.run('ALTER TABLE new_cases_scored ADD COLUMN probability REAL');
        db.run('ALTER TABLE new_cases_scored ADD COLUMN scored_at TEXT');
        var st = db.prepare('INSERT INTO new_cases_scored VALUES (' + r.columns.concat(reg ? ['p', 't'] : ['p', 'q', 't']).map(function () { return '?'; }).join(',') + ')'), now = new Date().toISOString().slice(0, 19).replace('T', ' ');
        r.values.forEach(function (v, i) { st.run(v.concat(reg ? [Math.round(res[i].pred * 100) / 100, now] : [res[i].pred, Math.round(res[i].prob * 10000) / 10000, now])); }); st.free();
        $(P + 'dpsql').value = D.ex[4][1]; runSql();
        $(P + 'dpsres').insertAdjacentHTML('afterbegin', '<p class="ml-new">✓ ' + r.values.length + ' new case' + (r.values.length > 1 ? 's' : '') + ' scored into <code>new_cases_scored</code>.</p>');
      } catch (e) { msg.textContent = 'Could not score: ' + e.message; }
    });
  }

  // ---------- events ----------
  function mount() {
    if (!$(P + 'dppanel')) return;
    var wait = setInterval(function () { if (!api()) return; clearInterval(wait); api().onChange(function () { render(); }); render(); }, 150);
    new MutationObserver(function () { if (!$(P + 'dppanel').hidden) render(); }).observe($(P + 'dppanel'), { attributes: true, attributeFilter: ['hidden'] });
    var sess = $(SESS);
    sess.addEventListener('click', function (e) {
      var b, L = api() ? api().list() : [];
      if ((b = e.target.closest('[data-dsel]'))) { D.sel = L[+b.getAttribute('data-dsel')]; D.mode = null; $(P + 'dpout').hidden = true; render(); return; }
      if ((b = e.target.closest('[data-drem]'))) { var B = L[+b.getAttribute('data-drem')]; if (B === D.sel) { D.sel = null; $(P + 'dpout').hidden = true; } api().remove(B); return; }
      if ((b = e.target.closest('[data-dadd]'))) { var all = api().built().filter(function (x) { return L.indexOf(x) < 0; }), B2 = all[+b.getAttribute('data-dadd')]; D.sel = B2; api().add(B2); return; }
      if ((b = e.target.closest('[data-dch]'))) { D.mode = b.getAttribute('data-dch'); render(); if (D.mode === 'excel' || D.mode === 'csv') fileOut(D.mode); else if (D.mode === 'hand') handOut(); else sqlOut(); return; }
      if ((b = e.target.closest('[data-ddl]'))) { var k = b.getAttribute('data-ddl'), A = allRows(D.sel); saveFile(k, A.head, A.rows, 'predictions_' + base(D.sel)); return; }
      if ((b = e.target.closest('[data-dsdl]'))) { if (D.scored) saveFile(b.getAttribute('data-dsdl'), D.scored.head, D.scored.rows, D.scored.name); return; }
      if ((b = e.target.closest('[data-dfill]'))) { fill(b.getAttribute('data-dfill')); return; }
      if (e.target.closest('#' + P + 'dppred')) return predictHand();
      if ((b = e.target.closest('[data-dex]'))) { $(P + 'dpsql').value = D.ex[+b.getAttribute('data-dex')][1]; runSql(); return; }
      if ((b = e.target.closest('[data-dsql]'))) { var a = b.getAttribute('data-dsql'); if (a === 'run') runSql(); if (a === 'score') scoreSql(); if (a === 'dl') download('deployment_' + base(D.sel) + '.db', D.db.export(), 'application/x-sqlite3'); return; }
    });
    sess.addEventListener('change', function (e) { var t = e.target; if (t.hasAttribute('data-dscore') && t.files && t.files[0]) { scoreFile(t.files[0], t.getAttribute('data-dscore')); t.value = ''; } });
    sess.addEventListener('keydown', function (e) { if (e.target.id === P + 'dpsql' && (e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runSql(); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  }
  DEP('x4', 'sess4', 'HRDeploy');
  DEP('x5', 'sess5', 'HRDeploy5');
})();
