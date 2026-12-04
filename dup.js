/* Session 2 · Find duplicates on the data loaded in the site.
   Two ways: Full row (every column equal) or By column (the chosen columns equal, e.g. EmployeeNumber or Email).
   Duplicates are listed in groups with their row numbers; the first row of each group is kept. "Remove duplicates"
   keeps the first row of each group and loads the cleaned data into the site (all sessions then use it);
   "Save as new file" downloads it as CSV or Excel. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function bi(en, az) { return '<span class="ci-en">' + en + '</span><span class="ci-az">' + az + '</span>'; }
  function site() { return window.HRSite; }
  var mode = 'row', found = null, cleaned = null;

  function norm(v) { return v == null ? '' : String(v).trim(); }
  function build() {
    var T = site().table(), box = $('duplist'), keep = {};
    box.querySelectorAll('input:checked').forEach(function (c) { keep[c.value] = 1; });
    box.textContent = '';
    T.head.forEach(function (h) {
      var lab = document.createElement('label'); lab.className = 'chk';
      var cb = document.createElement('input'); cb.type = 'checkbox'; cb.value = h; cb.checked = !!keep[h];
      var sp = document.createElement('span'); sp.textContent = h;
      lab.appendChild(cb); lab.appendChild(sp); box.appendChild(lab);
    });
    $('dupname').textContent = site().dsName() + (site().sample() ? ' (sample)' : '');
    setMode(mode);
  }
  function setMode(m) {
    mode = m;
    $('dm-row').classList.toggle('on', m === 'row'); $('dm-col').classList.toggle('on', m === 'col');
    $('dm-row').setAttribute('aria-pressed', m === 'row'); $('dm-col').setAttribute('aria-pressed', m === 'col');
    $('dupcolbox').hidden = m !== 'col';
  }
  function chosen() { return [].map.call($('duplist').querySelectorAll('input:checked'), function (c) { return c.value; }); }

  function find() {
    var msg = $('dupmsg'); msg.textContent = '';
    var T = site().table(), idx;
    if (mode === 'col') {
      var names = chosen(); if (!names.length) { msg.textContent = 'Select at least one column.'; return; }
      idx = names.map(function (n) { return T.head.indexOf(n); });
    } else idx = T.head.map(function (h, i) { return i; });
    var groups = {}, order = [];
    T.rows.forEach(function (r, i) {
      var key = idx.map(function (j) { return norm(r[j]); }).join('\u0001');
      if (mode === 'col' && idx.every(function (j) { return norm(r[j]) === ''; })) return; // empty key is not a duplicate
      if (!(key in groups)) { groups[key] = []; order.push(key); }
      groups[key].push(i);
    });
    var dg = order.filter(function (k) { return groups[k].length > 1; }).map(function (k) { return groups[k]; });
    var extra = dg.reduce(function (s, g) { return s + g.length - 1; }, 0);
    found = { idx: idx, groups: dg, extra: extra, n: T.rows.length, cols: mode === 'col' ? idx.map(function (j) { return T.head[j]; }) : null };
    window.HRDupFound = { cols: found.cols, extra: found.extra, removed: false };
    cleaned = null;
    render();
  }

  function render() {
    var out = $('dupout'), T = site().table(), F = found;
    var what = F.cols ? bi('by column: <b>' + F.cols.map(esc).join(', ') + '</b>', 'sütuna görə: <b>' + F.cols.map(esc).join(', ') + '</b>') : bi('full row (all columns)', 'tam sətir (bütün sütunlar)');
    var h = '<p class="cik">DUPLICATES · ' + esc(site().dsName()) + '</p>';
    h += '<div class="dup-kpi"><div><b>' + F.n.toLocaleString('en-US') + '</b><span data-noi18n>' + bi('rows', 'sətir') + '</span></div>' +
      '<div class="' + (F.extra ? 'bad' : 'ok') + '"><b>' + F.extra.toLocaleString('en-US') + '</b><span data-noi18n>' + bi('duplicate rows', 'dublikat sətir') + '</span></div>' +
      '<div><b>' + F.groups.length.toLocaleString('en-US') + '</b><span data-noi18n>' + bi('groups', 'qrup') + '</span></div>' +
      '<div><b>' + (F.n - F.extra).toLocaleString('en-US') + '</b><span data-noi18n>' + bi('rows after removing', 'təmizləndikdən sonra') + '</span></div></div>';
    h += '<p class="dg-note" data-noi18n>' + bi('Checked ', 'Yoxlanıldı: ') + what + '.</p>';
    if (!F.extra) {
      h += '<p class="dup-none" data-noi18n>✓ ' + bi('No duplicates found.', 'Dublikat tapılmadı.') + '</p>';
    } else {
      var show = T.head.map(function (x, i) { return i; });
      if (F.cols) { show = F.idx.concat(show.filter(function (i) { return F.idx.indexOf(i) < 0; })).slice(0, 8); } else show = show.slice(0, 8);
      h += '<div class="citw"><table class="citbl dup-t"><thead><tr><th>Row</th><th></th>' + show.map(function (j) { return '<th' + (F.idx.indexOf(j) >= 0 && F.cols ? ' class="key"' : '') + '>' + esc(T.head[j]) + '</th>'; }).join('') + (T.head.length > show.length ? '<th>…</th>' : '') + '</tr></thead><tbody>';
      var lim = 0;
      F.groups.slice(0, 40).forEach(function (g, gi) {
        g.slice(0, 6).forEach(function (ri, k) {
          var r = T.rows[ri];
          h += '<tr class="' + (k === 0 ? 'keep' : 'dup') + (k === 0 && gi ? ' gs' : '') + '"><td>' + (ri + 2) + '</td><td data-noi18n>' + (k === 0 ? '<span class="tag-k">' + bi('keep', 'saxla') + '</span>' : '<span class="tag-d">' + bi('duplicate', 'dublikat') + '</span>') + '</td>' +
            show.map(function (j) { return '<td' + (F.idx.indexOf(j) >= 0 && F.cols ? ' class="key"' : '') + '>' + esc(r[j]) + '</td>'; }).join('') + (T.head.length > show.length ? '<td></td>' : '') + '</tr>';
          lim++;
        });
        if (g.length > 6) h += '<tr class="dup"><td colspan="' + (show.length + 3) + '" class="muted">+ ' + (g.length - 6) + ' more</td></tr>';
      });
      h += '</tbody></table></div>';
      if (F.groups.length > 40) h += '<p class="cifm">Showing the first 40 of ' + F.groups.length.toLocaleString('en-US') + ' groups.</p>';
      h += '<p class="cifm" data-noi18n>' + bi('Row = row number in the file (the header is row 1). The first row of each group is kept.', 'Row = fayldakı sətir nömrəsi (başlıq 1-ci sətirdir). Hər qrupun ilk sətri saxlanılır.') + '</p>';
    }
    h += '<div class="dup-act">' + (F.extra ? '<button id="dupremove" type="button" class="btn">Remove duplicates</button>' : '') +
      '<button id="dupcsv" type="button" class="btn ghostb"' + (cleaned ? '' : ' hidden') + '>Save as new file · CSV</button><button id="dupxlsx" type="button" class="btn ghostb"' + (cleaned ? '' : ' hidden') + '>Save as new file · Excel</button>' +
      '<p id="dupdone" class="dup-done" role="status"></p></div>';
    out.innerHTML = h; out.hidden = false;
  }

  function remove() {
    var T = site().table(), F = found, drop = {};
    F.groups.forEach(function (g) { g.slice(1).forEach(function (i) { drop[i] = 1; }); });
    var rows = T.rows.filter(function (r, i) { return !drop[i]; });
    var base = T.name.replace(/\.(csv|xlsx|tsv|txt)$/i, '');
    cleaned = { head: T.head, rows: rows, name: base + '_no_duplicates' };
    if (window.HRDupFound) window.HRDupFound.removed = true;
    var removed = T.rows.length - rows.length;
    var py = 'df = df.drop_duplicates(' + (F.cols ? 'subset=' + JSON.stringify(F.cols) : '') + ')';
    site().replace([T.head].concat(rows), cleaned.name + '.csv', { tool: 'Duplicates', label: 'Duplicates · ' + removed + ' rows removed' + (F.cols ? ' (by ' + F.cols.join(', ') + ')' : ' (full row)'), features: F.cols || [], py: [py] });
    // the site now works on the cleaned data; keep the result panel and offer the download
    $('dupremove').hidden = true; $('dupcsv').hidden = false; $('dupxlsx').hidden = false;
    $('dupname').textContent = cleaned.name + '.csv';
    $('dupdone').innerHTML = '<span data-noi18n>✓ ' + bi(removed.toLocaleString('en-US') + ' duplicate rows removed. ' + rows.length.toLocaleString('en-US') + ' rows remain; all sessions now use the cleaned data.',
      removed.toLocaleString('en-US') + ' dublikat sətir silindi. ' + rows.length.toLocaleString('en-US') + ' sətir qaldı; bütün sessiyalar indi təmizlənmiş datadan istifadə edir.') + '</span>';
  }

  function save(kind) {
    if (!cleaned) return;
    var blob, name;
    if (kind === 'csv') {
      var q = function (v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      var txt = [cleaned.head.map(q).join(',')].concat(cleaned.rows.map(function (r) { return r.map(q).join(','); })).join('\r\n');
      blob = new Blob(['﻿' + txt], { type: 'text/csv;charset=utf-8' }); name = cleaned.name + '.csv';
    } else {
      blob = new Blob([site().xlsxOf(cleaned.head, cleaned.rows)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); name = cleaned.name + '.xlsx';
    }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function mount() {
    if (!$('dupbtn')) return;
    $('dupbtn').addEventListener('click', function () {
      var p = $('duppanel'), open = p.hidden; p.hidden = !open; this.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (open) { build(); setTimeout(function () { p.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, 30); }
    });
    $('dm-row').addEventListener('click', function () { setMode('row'); });
    $('dm-col').addEventListener('click', function () { setMode('col'); });
    $('dupsearch').addEventListener('input', function () { var q = this.value.toLowerCase(); $('duplist').querySelectorAll('label').forEach(function (l) { l.hidden = !!q && l.textContent.toLowerCase().indexOf(q) < 0; }); });
    $('dupgo').addEventListener('click', find);
    $('dupout').addEventListener('click', function (e) {
      if (e.target.id === 'dupremove') remove();
      else if (e.target.id === 'dupcsv') save('csv');
      else if (e.target.id === 'dupxlsx') save('xlsx');
    });
    var wait = setInterval(function () { if (site() && site().table) { clearInterval(wait); site().onData(function () { if (cleaned && site().dsName() !== cleaned.name + '.csv') cleaned = null; if (!cleaned) { $('dupout').hidden = true; if (!$('duppanel').hidden) build(); } }); } }, 100);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
