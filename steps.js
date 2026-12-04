/* Data steps: one history for every change the Lab tools make to the data (Find duplicates, Data quality, Encoding & scaling).
   · Every "Complete …" adds a numbered step with the table size after it; Undo last step / Back to step N / Back to original
     restore the exact data of that step.
   · One Save data (CSV / Excel); the Excel file gets a second sheet "Steps". "Python code" shows the same steps in pandas.
   · Before a step, order warnings (e.g. scaling a feature that still has missing values) — warnings only, the user decides.
   · Data tabs: every new file (or the sample) opens in its own tab with its own steps, like browser tabs; + adds data,
     × closes a tab (asks first if it has unsaved steps); nothing is lost on a refresh or a closed
     box; every change is kept in this browser (IndexedDB) right away and comes back after a refresh, like Google Sheets. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function site() { return window.HRSite; }
  function miss(v) { return v == null || /^\s*$|^(na|nan|null|none|n\/a)$/i.test(String(v).trim()); }
  function num(v) { var n = Number(String(v).trim()); return miss(v) || !isFinite(n) ? NaN : n; }

  // one tab per data set: { base, steps, saved }; the active tab's fields are mirrored in base / steps / saved
  var restored = false, tabs = [], ai = -1, base = null, steps = [], saved = 0, inReplace = false, restoring = false, offer = null, bypass = false, origReplace = null, seq = 1;
  function pull() { var t = tabs[ai]; base = t ? t.base : null; steps = t ? t.steps : []; saved = t ? t.saved : 0; }
  function push() { var t = tabs[ai]; if (t) { t.base = base; t.steps = steps; t.saved = saved; } }

  // ---------- browser storage (IndexedDB): the working copy survives a closed tab ----------
  var DB = 'dsa-lab-steps', ST = 'work';
  function idb(cb) { try { var r = indexedDB.open(DB, 1); r.onupgradeneeded = function () { r.result.createObjectStore(ST); }; r.onsuccess = function () { cb(r.result); }; r.onerror = function () { cb(null); }; } catch (e) { cb(null); } }
  // every change is kept in this browser right away (like Google Sheets): a refresh brings back all tabs, steps and the current data
  var ready = false;
  function persist() { push(); if (!ready) return;
    idb(function (db) { if (!db) return; try { db.transaction(ST, 'readwrite').objectStore(ST).put({ tabs: tabs, ai: ai, at: Date.now() }, 'cur'); } catch (e) { /* storage full or off */ } }); }
  function readStore(cb) { idb(function (db) { if (!db) return cb(null); try { var q = db.transaction(ST).objectStore(ST).get('cur'); q.onsuccess = function () { cb(q.result || null); }; q.onerror = function () { cb(null); }; } catch (e) { cb(null); } }); }

  function snap(name) { var T = site().table(); return { head: T.head.slice(), rows: T.rows.map(function (r) { return r.slice(); }), name: name || T.name }; }
  function unsaved() { return steps.length - saved; }
  function cur() { return steps.length ? steps[steps.length - 1] : base; }
  function load(s) { restoring = true; try { origReplace([s.head].concat(s.rows), s.name); } finally { restoring = false; } }

  // ---------- record ----------
  function hook() {
    var S = site(); origReplace = S.replace;
    S.replace = function (rows, name, meta) {
      if (!base) base = snap();
      inReplace = true; try { origReplace(rows, name); } finally { inReplace = false; }
      meta = meta || {};
      steps.push({ tool: meta.tool || 'Change', label: meta.label || name, features: meta.features || [], py: meta.py || [], head: rows[0].slice(), rows: rows.slice(1).map(function (r) { return r.slice(); }), name: name, at: Date.now() });
      offer = null; push(); persist(); draw();
    };
    S.onData(function () {
      if (inReplace || restoring) return;
      var s = snap(); push();
      // the same file again in a tab that has no changes yet: reuse that tab; otherwise a new tab
      var same = tabs.map(function (x, i) { return i; }).filter(function (i) { return tabs[i].base.name === s.name && !tabs[i].steps.length; })[0];
      if (same != null) { ai = same; tabs[ai].base = s; } else { tabs.push({ id: seq++, base: s, steps: [], saved: 0 }); ai = tabs.length - 1; }
      pull(); persist(); draw();
    });
    tabs = [{ id: seq++, base: snap(), steps: [], saved: 0 }]; ai = 0; pull();
  }

  // ---------- order warnings ----------
  function did(tool, f) { return steps.some(function (s) { return s.tool === tool && s.features.indexOf(f) >= 0; }); }
  function derived(f) { var T = site().table(); return T.head.filter(function (h) { return h !== f && h.indexOf(f + '_') === 0; }); }
  function check(kind, names, plans, go) {
    var T = site().table(), w = [];
    names.forEach(function (n) {
      var j = T.head.indexOf(n); if (j < 0) return;
      var raw = T.rows.map(function (r) { return r[j]; }), m = raw.filter(miss).length;
      if ((kind === 'scale' || kind === 'encode') && m) w.push('<b>' + esc(n) + '</b> still has <b>' + m + '</b> missing values: the new column' + (kind === 'encode' && plans[n].m === 'onehot' ? 's' : '') + ' will be empty in those rows. Impute first in Data quality → Missing values.');
      if (kind === 'scale' && (plans[n].m === 'minmax' || plans[n].m === 'z') && !did('Outliers', n)) {
        var a = raw.map(num).filter(function (v) { return !isNaN(v); }).sort(function (x, y) { return x - y; });
        var q = function (p) { var i = (a.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return a[lo] + (a[hi] - a[lo]) * (i - lo); }, iqr = q(0.75) - q(0.25);
        var o = a.filter(function (v) { return v < q(0.25) - 1.5 * iqr || v > q(0.75) + 1.5 * iqr; }).length;
        if (o) w.push('<b>' + esc(n) + '</b> has <b>' + o + '</b> IQR outliers that were not treated: they stretch ' + (plans[n].m === 'minmax' ? 'the 0–1 range' : 'the mean and std') + ' of the scaled column. Treat outliers first, or use Robust scaling.');
      }
      if ((kind === 'impute' || kind === 'outliers') && derived(n).length) w.push('<b>' + esc(n) + '</b> already has derived columns (' + derived(n).map(esc).join(', ') + '): they were made from the old values and will not change. Encode or scale again afterwards.');
    });
    if (!w.length) return go();
    modal('Before you complete', '<ul class="st-w">' + w.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul><p class="muted">These are warnings only. You can continue, or cancel and change the order.</p>',
      [['Continue anyway', 'btn', go], ['Cancel', 'dqb ghost', null]]);
  }

  // ---------- save ----------
  function sheets() {
    if (!steps.length) return null;
    return [{ name: 'Steps', head: ['Step', 'Tool', 'What was done', 'Rows', 'Columns', 'Time'], rows: [[0, 'Original', base.name, base.rows.length, base.head.length, '']].concat(steps.map(function (s, i) { return [i + 1, s.tool, s.label, s.rows.length, s.head.length, new Date(s.at).toLocaleString()]; })) }];
  }
  function fileBase() { return cur().name.replace(/\.(csv|xlsx|tsv|txt)$/i, '').replace(/ \(sample\)$/, ''); }
  function download(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  function save(kind) {
    var c = cur(), name = fileBase();
    if (kind === 'csv') { var q = function (v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      download(new Blob(['﻿' + [c.head.map(q).join(',')].concat(c.rows.map(function (r) { return r.map(q).join(','); })).join('\r\n')], { type: 'text/csv;charset=utf-8' }), name + '.csv'); }
    else download(new Blob([window.HRPdfZip.xlsx(c.head, c.rows, sheets())], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), name + '.xlsx');
    markSaved();
  }
  function markSaved() { saved = steps.length; push(); persist(); draw(); }
  function python() {
    var src = base.name.replace(/ \(sample\)$/, '');
    var L = ['# Data steps from the Statistics Lab · ' + new Date().toLocaleDateString(), 'import pandas as pd', 'import numpy as np', '',
      'df = pd.read_' + (/\.xlsx$/i.test(src) ? 'excel' : 'csv') + '(' + JSON.stringify(src) + ')', 'print(df.shape)  # ' + base.rows.length + ' × ' + base.head.length];
    steps.forEach(function (s, i) { L.push('', '# Step ' + (i + 1) + ' · ' + s.label); s.py.forEach(function (x) { L.push(x); }); L.push('print(df.shape)  # Lab: ' + s.rows.length + ' × ' + s.head.length); });
    L.push('', 'df.to_csv(' + JSON.stringify(fileBase() + '.csv') + ', index=False)');
    return L.join('\n');
  }

  // ---------- back / undo ----------
  function backTo(k) {
    var go = function () { steps = steps.slice(0, k); if (saved > k) saved = k; push(); load(cur()); persist(); draw(); };
    if (k >= steps.length) return;
    modal(k ? 'Back to step ' + k + '?' : 'Back to the original data?', '<p>' + (steps.length - k === 1 ? 'Step ' + steps.length + ' will be removed' : 'Steps ' + (k + 1) + '–' + steps.length + ' will be removed') + ' and the data goes back to <b>' + esc(k ? steps[k - 1].label : base.name) + '</b> (' + (k ? steps[k - 1].rows.length : base.rows.length).toLocaleString('en-US') + ' × ' + (k ? steps[k - 1].head : base.head).length + ').</p>',
      [['Go back', 'btn', go], ['Cancel', 'dqb ghost', null]]);
  }

  // ---------- data tabs ----------
  function tabName(x) { return x.base.name.replace(/ \(sample\)$/, '').replace(/\.(csv|xlsx|tsv|txt)$/i, ''); }
  function switchTo(i) { if (i === ai || !tabs[i]) return; push(); ai = i; pull(); load(cur()); persist(); draw(); }
  function closeTab(i) {
    var x = tabs[i]; if (!x || tabs.length < 2) return;
    var go = function () { push(); tabs.splice(i, 1); if (ai > i || ai === tabs.length) ai = Math.max(0, ai - 1); else if (ai === i) ai = Math.min(i, tabs.length - 1); pull(); load(cur()); persist(); draw(); };
    var un = x.steps.length - x.saved;
    if (!un) return go();
    if (i !== ai) switchTo(i);
    modal('Close ' + tabName(x) + '?', '<p>This data has <b>' + un + '</b> unsaved ' + (un === 1 ? 'step' : 'steps') + '. Closing the tab removes them.</p>',
      [['Save CSV, then close', 'btn', function () { save('csv'); go(); }], ['Save Excel, then close', 'btn ghostb', function () { save('xlsx'); go(); }], ['Close without saving', 'dqb ghost', go], ['Cancel', 'dqb ghost', null]]);
  }
  function drawTabs() {
    var html = '<p class="dtk">DATA</p>' + tabs.map(function (x, i) { var un = x.steps.length - x.saved;
      return '<div class="dtab' + (i === ai ? ' on' : '') + '" role="tab" aria-selected="' + (i === ai) + '"><button type="button" class="dtn" data-st="tab" data-i="' + i + '" title="' + esc(x.base.name) + '">' + (un ? '<i class="dtu" title="unsaved steps"></i>' : '') + esc(tabName(x)) + '<em>' + x.base.rows.length.toLocaleString('en-US') + ' × ' + x.base.head.length + (x.steps.length ? ' · ' + x.steps.length + (x.steps.length === 1 ? ' step' : ' steps') : '') + '</em></button>' +
        (tabs.length > 1 ? '<button type="button" class="dtx" data-st="tabx" data-i="' + i + '" aria-label="Close ' + esc(tabName(x)) + '" title="Close">×</button>' : '') + '</div>'; }).join('') +
      '<button type="button" class="dtadd" data-st="tabadd" title="Open another data set in a new tab">+ Add data</button>';
    document.querySelectorAll('.datatabs').forEach(function (B) { B.innerHTML = html; });
  }

  // ---------- the bar ----------
  function draw() {
    drawTabs(); var B = $('stepsbar'); if (!B || !base) return; var m2 = $('s2msg'); if (m2 && /HR sample/.test(m2.textContent) && !/sample/i.test(base.name)) m2.textContent = '';
    var h = '';
    if (restored) h += '<p class="st-rest">↺ Restored from your last visit: your data tabs and steps are kept in this browser until you close them. <button type="button" class="lnk" data-st="fresh">Start fresh</button></p>';
    h += '<div class="st-head"><p class="dsk">DATA STEPS</p>' + (steps.length ? (unsaved() ? '<span class="st-un">● ' + unsaved() + ' unsaved ' + (unsaved() === 1 ? 'step' : 'steps') + '</span>' : '<span class="st-ok">✓ saved</span>') : '<span class="muted">No changes yet. Each Complete in Find duplicates, Data quality or Encoding &amp; scaling adds a step here.</span>') + '</div>';
    h += '<ol class="st-list"><li class="' + (steps.length ? '' : 'on') + '"><b>0</b><span>Original · ' + esc(base.name.replace(/ \(sample\)$/, '')) + '</span><em>' + base.rows.length.toLocaleString('en-US') + ' × ' + base.head.length + '</em>' + (steps.length ? '<button type="button" data-st="back" data-k="0" title="Back to the original data">↺</button>' : '') + '</li>' +
      steps.map(function (s, i) { var last = i === steps.length - 1; return '<li class="' + (last ? 'on' : '') + (i >= saved ? ' un' : '') + '"><b>' + (i + 1) + '</b><span>' + esc(s.label) + '</span><em>' + s.rows.length.toLocaleString('en-US') + ' × ' + s.head.length + '</em>' + (last ? '' : '<button type="button" data-st="back" data-k="' + (i + 1) + '" title="Back to this step">↺</button>') + '</li>'; }).join('') + '</ol>';
    if (steps.length) h += '<div class="st-act"><button type="button" class="dqb ghost" data-st="undo">↶ Undo last step</button><button type="button" class="dqb ghost" data-st="back" data-k="0">Back to original</button><span class="st-sp"></span><button type="button" class="btn" data-st="csv">Save data · CSV</button><button type="button" class="btn ghostb" data-st="xlsx">Save data · Excel + Steps</button><button type="button" class="dqb ghost" data-st="py" aria-expanded="false">Python code</button>' + (window.LAB_ON ? '<button type="button" class="dqb ghost" data-st="pylab">Add to Python Lab ⧉</button>' : '') + '<button type="button" class="dqb ghost" data-st="pynb">Download notebook ↓</button></div><div id="stpy" class="st-py" hidden></div>';
    B.innerHTML = h;
  }

  // ---------- small dialog ----------
  function modal(title, body, buttons) {
    var M = $('stmodal'); if (!M) { M = document.createElement('div'); M.id = 'stmodal'; M.className = 'st-modal'; document.body.appendChild(M); }
    M.innerHTML = '<div class="st-box" role="dialog" aria-modal="true" aria-labelledby="sttitle"><h3 id="sttitle">' + esc(title) + '</h3>' + body + '<div class="st-mb">' + buttons.map(function (b, i) { return '<button type="button" class="' + b[1] + '" data-i="' + i + '">' + esc(b[0]) + '</button>'; }).join('') + '</div></div>';
    M.hidden = false; var first = M.querySelector('button'); if (first) first.focus();
    M.onclick = function (e) { var b = e.target.closest('[data-i]'); if (!b && e.target !== M) return; M.hidden = true; var f = b && buttons[+b.getAttribute('data-i')][2]; if (f) f(); };
    M.onkeydown = function (e) { if (e.key === 'Escape') M.hidden = true; };
  }

  function mount() {
    var wait = setInterval(function () {
      if (!(site() && site().replace && site().table && window.HRPdfZip)) return; clearInterval(wait);
      hook(); draw();
      readStore(function (o) {
        if (o && o.tabs && o.tabs.length && (o.tabs.length > 1 || o.tabs[0].steps.length || !/sample/i.test(o.tabs[0].base.name))) {
          tabs = o.tabs; tabs.forEach(function (x) { x.id = seq++; }); ai = Math.min(Math.max(0, o.ai || 0), tabs.length - 1); pull(); load(cur()); restored = true; }
        ready = true; persist(); draw(); });
    }, 100);
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-st]'); if (b) { var a = b.getAttribute('data-st');
        if (a === 'csv' || a === 'xlsx') save(a); else if (a === 'undo') backTo(steps.length - 1); else if (a === 'back') backTo(+b.getAttribute('data-k'));
        else if (a === 'py') { var P = $('stpy'), o = P.hidden; P.hidden = !o; b.setAttribute('aria-expanded', o); if (o) P.innerHTML = '<div class="st-pyh"><button type="button" class="dqb ghost" data-st="pycopy">Copy</button><button type="button" class="dqb ghost" data-st="pydl">Download .py</button></div><pre><code>' + esc(python()) + '</code></pre>'; }
        else if (a === 'pycopy') { try { navigator.clipboard.writeText(python()); b.textContent = 'Copied ✓'; } catch (x) { /* no clipboard */ } }
        else if (a === 'pylab' && window.S2Code) S2Code.lab('steps'); else if (a === 'pynb' && window.S2Code) S2Code.notebook('steps');
        else if (a === 'pydl') download(new Blob([python()], { type: 'text/x-python' }), fileBase() + '_steps.py');
        else if (a === 'cont' && offer) { tabs = offer.tabs; tabs.forEach(function (x) { x.id = seq++; }); ai = Math.min(offer.ai || 0, tabs.length - 1); offer = null; pull(); load(cur()); draw(); }
        else if (a === 'tab') switchTo(+b.getAttribute('data-i')); else if (a === 'tabx') closeTab(+b.getAttribute('data-i'));
        else if (a === 'tabadd') { var fi = b.closest('#sess2') ? $('s2file') : $('upfile'); if (fi) fi.click(); }
        else if (a === 'fresh') modal('Start fresh?', '<p>All data tabs and their steps are removed from this browser and the HR sample data opens. Save first if you need the data.</p>', [['Start fresh', 'btn', function () {
          restored = false; tabs = []; ai = -1; var s0 = $('b-sample'); if (s0) s0.click(); }], ['Cancel', 'dqb ghost', null]]);
        return; }
      // any tool's own Save data button also counts as saved
      if (e.target.closest('#dqcsv,#dqxlsx,#prcsv,#prxlsx,#dupcsv,#dupxlsx,#fmcsv,#fmxlsx')) setTimeout(markSaved, 0);
    }, true);
    window.addEventListener('pagehide', function () { push(); });
  }
  window.HRSteps = { check: check, sheets: sheets, steps: function () { return steps; }, base: function () { return base; }, python: python };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
