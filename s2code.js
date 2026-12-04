/* Session 2 · code for every tool, like Session 1: under each result a row with
   "Show code cells", "Add to Python Lab ⧉" and "Download notebook ↓" (a Colab-ready .ipynb + the data, zipped).
   Confidence interval and Diagnostic analytics: cells for the features and settings on screen, run on the current data.
   Find duplicates, Data quality, Encoding & scaling: the Data steps as pandas cells, run on the original data. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function site() { return window.HRSite; }
  var q = function (s) { return JSON.stringify(s); };
  function list(a) { return '[' + a.map(q).join(', ') + ']'; }
  function fileOf(name) { return String(name || 'data').replace(/ \(sample\)$/, '').replace(/\.(csv|xlsx|tsv|txt)$/i, '').replace(/[^A-Za-z0-9_-]+/g, '_') + '.csv'; }
  function csvOf(head, rows) { var c = function (v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    return [head.map(c).join(',')].concat(rows.map(function (r) { return r.map(c).join(','); })).join('\n'); }

  // ---------- cells per tool ----------
  function ciCells() {
    var feats = [].map.call(document.querySelectorAll('#ciout table.citbl tbody tr td:first-child'), function (td) { return td.textContent.trim(); });
    var lv = parseFloat(String(($('cilevel') || {}).value || '95').replace(',', '.')) || 95;
    return { name: 'Confidence interval', data: 'current', cells: [
      { title: 'Features and level', src: 'features = ' + list(feats) + '\nlevel = ' + lv / 100 },
      { title: 't critical value', src: 'try:\n    from scipy.stats import t as tdist\n    tcrit = lambda p, dof: tdist.ppf(p, dof)\nexcept ImportError:  # no SciPy (e.g. the Python Lab): z, within 0.01 of t when n > 100\n    from statistics import NormalDist\n    tcrit = lambda p, dof: NormalDist().inv_cdf(p)' },
      { title: 'Confidence interval per feature', src: 'import numpy as np\nrows = []\nfor f in features:\n    x = df[f].dropna()\n    n, mean, s = len(x), x.mean(), x.std()          # sample std (n − 1)\n    se = s / np.sqrt(n)                              # standard error\n    t = tcrit(1 - (1 - level) / 2, n - 1)\n    me = t * se                                      # margin of error\n    rows.append({"feature": f, "n": n, "mean": mean, "std": s, "SE": se, "t": t, "margin": me, "lower": mean - me, "upper": mean + me})\npd.DataFrame(rows).round(3)' }] };
  }
  function dgCells() {
    var tgt = ($('dgtarget') || {}).value || '', feats = [].map.call(document.querySelectorAll('#dglist input:checked'), function (c) { return c.value; });
    var cells = [
      { title: 'Target and features', src: 'target = ' + q(tgt) + '\nfeatures = ' + list(feats) },
      { title: 'Helpers', src: 'import numpy as np\ntry:\n    from scipy import stats\nexcept ImportError:  # no SciPy (e.g. the Python Lab): the statistics are computed, p-values are left empty\n    stats = None\n\ndef is_num(s):  # numerical with more than 10 values; fewer = categories (like the Lab)\n    return pd.api.types.is_numeric_dtype(s) and s.nunique() > 10' },
      { title: 'Feature report: the right test for each pair', src:
        'rows = []\nfor f in features:\n    d = df[[target, f]].dropna()\n    a, b = d[target], d[f]\n' +
        '    if is_num(a) and is_num(b):            # numerical × numerical → Pearson and Spearman\n        r, rs = a.corr(b), a.corr(b, method="spearman")\n        p = stats.pearsonr(a, b)[1] if stats else None\n        rows.append({"feature": f, "test": "Pearson / Spearman", "statistic": round(r, 3), "spearman": round(rs, 3), "p": p})\n' +
        '    elif is_num(a) != is_num(b):           # numerical × categorical → ANOVA\n        num, cat = (a, b) if is_num(a) else (b, a)\n        groups = [num[cat == k] for k in cat.unique()]\n        grand = num.mean(); k, n = len(groups), len(num)\n        ssb = sum(len(g) * (g.mean() - grand) ** 2 for g in groups); ssw = sum(((g - g.mean()) ** 2).sum() for g in groups)\n        F = (ssb / (k - 1)) / (ssw / (n - k))\n        rows.append({"feature": f, "test": "ANOVA", "statistic": round(F, 3), "p": stats.f.sf(F, k - 1, n - k) if stats else None})\n' +
        '    else:                                  # categorical × categorical → Chi-square and Cramér\'s V\n        ct = pd.crosstab(a, b)\n        exp = np.outer(ct.sum(axis=1), ct.sum(axis=0)) / ct.values.sum()\n        chi2 = ((ct.values - exp) ** 2 / exp).sum(); dof = (ct.shape[0] - 1) * (ct.shape[1] - 1)\n        v = np.sqrt(chi2 / (ct.values.sum() * (min(ct.shape) - 1)))\n        rows.append({"feature": f, "test": "Chi-square", "cramers_v": round(v, 3), "p": stats.chi2.sf(chi2, dof) if stats else None})\n' +
        'report = pd.DataFrame(rows)\nreport["important"] = report["p"].apply(lambda p: None if p is None else p < 0.05)\nreport' }];
    if (document.querySelector('#dgout .dg-mx')) cells.push({ title: "All features: association matrix (r / η / Cramér's V)", src: 'import matplotlib.pyplot as plt\ndef cramers_v(a, b):\n    ct = pd.crosstab(a, b); n = ct.values.sum()\n    exp = np.outer(ct.sum(axis=1), ct.sum(axis=0)) / n\n    chi2 = ((ct.values - exp) ** 2 / exp).sum()\n    return np.sqrt(chi2 / (n * (min(ct.shape) - 1)))\ndef eta(num, cat):  # correlation ratio\n    d = pd.DataFrame({"x": num, "g": cat}).dropna()\n    m = d.x.mean(); ssb = d.groupby("g").x.apply(lambda v: len(v) * (v.mean() - m) ** 2).sum()\n    return np.sqrt(ssb / ((d.x - m) ** 2).sum())\ncols = [c for c in df.columns if df[c].nunique() > 1]\nA = pd.DataFrame(1.0, index=cols, columns=cols)\nfor i, a in enumerate(cols):\n    for b in cols[i + 1:]:\n        if is_num(df[a]) and is_num(df[b]): v = df[a].corr(df[b])          # Pearson r\n        elif is_num(df[a]): v = eta(df[a], df[b])                           # η\n        elif is_num(df[b]): v = eta(df[b], df[a])\n        else: v = cramers_v(df[a], df[b])                                   # Cramér\'s V\n        A.loc[a, b] = A.loc[b, a] = v\nfig, ax = plt.subplots(figsize=(14, 12))\nim = ax.imshow(A.astype(float), cmap="RdBu_r", vmin=-1, vmax=1)\nax.set_xticks(range(len(cols)), cols, rotation=90); ax.set_yticks(range(len(cols)), cols)\nfig.colorbar(im); plt.tight_layout(); plt.show()\nA.round(2)' });
    else if (document.querySelector('#dgout .dg-cm')) cells.push({ title: 'Correlation matrix (heatmap)', src: 'import matplotlib.pyplot as plt\nnum = df.select_dtypes("number").loc[:, lambda d: d.nunique() > 1]\ncorr = num.corr()  # method="spearman" for Spearman\nfig, ax = plt.subplots(figsize=(12, 10))\nim = ax.imshow(corr, cmap="RdBu_r", vmin=-1, vmax=1)\nax.set_xticks(range(len(corr)), corr.columns, rotation=90); ax.set_yticks(range(len(corr)), corr.columns)\nfig.colorbar(im); plt.tight_layout(); plt.show()\ncorr.round(2)' });
    return { name: 'Diagnostic analytics', data: 'current', cells: cells };
  }
  function stepCells() {
    var S = window.HRSteps, st = S ? S.steps() : [], b = S && S.base ? S.base() : null;
    var cells = [{ title: 'Numpy', src: 'import numpy as np' }];
    st.forEach(function (s, i) { cells.push({ title: 'Step ' + (i + 1) + ' · ' + s.label, src: '# Step ' + (i + 1) + ' · ' + s.label + '\n' + s.py.join('\n') + '\ndf.shape  # Lab: ' + s.rows.length + ' × ' + s.head.length }); });
    if (!st.length) cells.push({ title: 'No steps yet', src: '# Complete a step in Find duplicates, Data quality or Encoding & scaling first.' });
    return { name: 'Data preparation', data: 'original', base: b, cells: cells };
  }
  function dupCells() {
    var F = window.HRDupFound; if (!F || F.removed) return stepCells();
    var sub = F.cols ? 'subset=' + list(F.cols) : '';
    return { name: 'Find duplicates', data: 'current', cells: [
      { title: 'Count duplicates', src: '# ' + (F.cols ? 'same values in ' + F.cols.join(', ') : 'full row: every column the same') + '\ndup = df.duplicated(' + sub + ')  # True for the 2nd, 3rd … copy\nprint(dup.sum(), "duplicate rows")' },
      { title: 'Show the duplicate groups', src: 'df[df.duplicated(' + (sub ? sub + ', ' : '') + 'keep=False)].sort_values(' + (F.cols ? list(F.cols) : 'list(df.columns)') + ')' },
      { title: 'Remove duplicates (keep the first)', src: 'df = df.drop_duplicates(' + sub + ')\ndf.shape' }] };
  }
  function dqRepCells() {
    return { name: 'Data quality report', data: 'current', cells: [
      { title: 'Missing values per column', src: 'miss = df.isna().sum()\nprint(miss.sum(), "missing values ·", (miss > 0).sum(), "columns with missing ·", round(100 * miss.sum() / df.size, 2), "% of all cells")\nmiss[miss > 0].sort_values(ascending=False)' },
      { title: 'Outliers per numerical feature (IQR and z-score)', src: 'num = df.select_dtypes("number").loc[:, lambda d: d.nunique() > 1]\nq1, q3 = num.quantile(0.25), num.quantile(0.75)\niqr = q3 - q1\nz = (num - num.mean()) / num.std()\npd.DataFrame({\n    "IQR outliers": ((num < q1 - 1.5 * iqr) | (num > q3 + 1.5 * iqr)).sum(),\n    "lower bound": q1 - 1.5 * iqr, "upper bound": q3 + 1.5 * iqr,\n    "z-score outliers (|z| > 3)": (z.abs() > 3).sum(), "max |z|": z.abs().max().round(2),\n})' }] };
  }
  var TOOLS = { ciout: ciCells, dgout: dgCells, dupout: dupCells, dq2rep: dqRepCells, dqout2: stepCells, prout: stepCells, steps: stepCells };

  // ---------- notebook / Lab / panel ----------
  function pack(id) {
    var P = TOOLS[id](), T = site().table(), data = P.data === 'original' && P.base ? { head: P.base.head, rows: P.base.rows, name: P.base.name } : { head: T.head, rows: T.rows, name: T.name };
    var file = fileOf(data.name), title = P.name + ' · ' + file.replace(/\.csv$/, '');
    var load = { title: 'Load the data', src: 'import pandas as pd\ndf = pd.read_csv(' + q(file) + ')  # the file is in the zip: upload it to Colab (Files ▸ Upload) or change the path\nprint(df.shape)\ndf.head()' };
    return { P: P, data: data, file: file, title: title, load: load };
  }
  function notebook(k) {
    var cs = [{ md: true, src: '# ' + k.title + '\n2 Session · Data Science Academy · Statistics and Machine Learning class\n\nRun the cells one by one: click a cell, then ▶ (or Shift+Enter).' }, k.load].concat(k.P.cells);
    return JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: { kernelspec: { name: 'python3', display_name: 'Python 3' }, language_info: { name: 'python' } },
      cells: cs.map(function (x, i) { var lines = x.src.split('\n').map(function (l, j, a) { return j < a.length - 1 ? l + '\n' : l; });
        return x.md ? { cell_type: 'markdown', id: 'c' + i, metadata: {}, source: lines } : { cell_type: 'code', id: 'c' + i, metadata: {}, execution_count: null, outputs: [], source: lines }; }) }, null, 1);
  }
  function download(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
  function act(id, what, btn) {
    var k = pack(id), slug = k.title.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_|_$/g, '');
    if (what === 'nb') {
      var z = window.HRPdfZip.zip([{ name: slug + '.ipynb', data: notebook(k) }, { name: k.file, data: csvOf(k.data.head, k.data.rows) },
        { name: 'README.txt', data: '1. Unzip this file.\n2. Open https://colab.research.google.com and choose File > Upload notebook.\n3. Select ' + slug + '.ipynb.\n4. In Colab, open Files (left) and upload ' + k.file + '.\n5. Run the cells one by one (Shift+Enter).\n' }]);
      download(new Blob([z], { type: 'application/zip' }), slug + '_colab.zip');
    } else if (what === 'lab') {
      if (!window.HRLab) return;
      var first = k.P.data === 'original' ? 'import pandas as pd\ndf = pd.read_csv("/original.csv")  # the original data, before the steps\ndf.shape' : '# df is already loaded in the Lab (' + k.data.name.replace(/ \(sample\)$/, '') + ')\ndf.shape';
      var go = function () { window.HRLab.addTab(k.title, [first].concat(k.P.cells.map(function (c) { return c.src; }))); };
      if (k.P.data === 'original' && window.HRLab.put) window.HRLab.put('/original.csv', csvOf(k.data.head, k.data.rows)).then(go, go); else go();
    } else {
      var box = btn.closest('.s2code').querySelector('.s2cells'), o = box.hidden; box.hidden = !o; btn.setAttribute('aria-expanded', o);
      if (o) box.innerHTML = '<p class="cpt">These cells are exactly what the notebook will contain (' + (k.P.data === 'original' ? 'run on the original data ' : 'run on the current data ') + esc(k.file) + ').</p>' +
        [k.load].concat(k.P.cells).map(function (c, i) { return '<div class="cell"><div class="cellh"><span>In [' + (i + 1) + ']  ' + esc(c.title) + '</span><button type="button" class="copy" data-copy="' + i + '">Copy</button></div><pre>' + esc(c.src) + '</pre></div>'; }).join('');
      box._cells = [k.load].concat(k.P.cells);
    }
  }
  function row(id) {
    var out = $(id); if (!out || out.hidden || out.querySelector(':scope > .s2code')) return;
    var d = document.createElement('div'); d.className = 's2code';
    d.innerHTML = '<div class="s2cb"><p class="dpk">CODE</p><button type="button" class="btn ghost" data-s2="cells" aria-expanded="false">Show code cells</button>' + (window.LAB_ON ? '<button type="button" class="btn ghost" data-s2="lab">Add to Python Lab ⧉</button>' : '') + '<button type="button" class="btn" data-s2="nb">Download notebook ↓</button></div><div class="s2cells cp" hidden></div>';
    out.appendChild(d);
  }
  function mount() {
    var IDS = Object.keys(TOOLS).filter(function (k) { return k !== 'steps'; });
    var mo = new MutationObserver(function () { IDS.forEach(row); });
    IDS.forEach(function (id) { var n = $(id); if (n) mo.observe(n, { childList: true, attributes: true, attributeFilter: ['hidden'] }); });
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-s2]'); if (b) { var out = b.closest('#ciout,#dgout,#dupout,#dq2rep,#dqout2,#prout'); if (out) act(out.id, b.getAttribute('data-s2'), b); return; }
      var c = e.target.closest('.s2cells [data-copy]'); if (c) { var cs = c.closest('.s2cells')._cells; try { navigator.clipboard.writeText(cs[+c.getAttribute('data-copy')].src); c.textContent = 'Copied ✓'; } catch (x) { c.textContent = 'Select and copy'; } }
    });
  }
  window.S2Code = { lab: function (id) { act(id, 'lab'); }, notebook: function (id) { act(id, 'nb'); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
