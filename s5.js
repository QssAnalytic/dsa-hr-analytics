/* Session 5 · the Statistics Lab page for Time series analysis (s5ts.js), Web scraping (s5sc.js) and the analytics
   project: ready economy data sets, a CRISP-DM project workspace (Business understanding → Deployment) and a portfolio
   builder (GitHub, Kaggle, LinkedIn, personal site). Model building, tuning and Deployment on this page come from s3.js
   (prefix x5) and dep4.js. One tool is open at a time. */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function site() { return window.HRSite; }
  function later(f) { setTimeout(f, 30); }
  if (!$('sess5') || !$('x5tsbtn')) return;

  // ---------- downloads and opening data ----------
  function download(name, data, type) {
    var blob = data instanceof Blob ? data : new Blob([data], { type: type || 'text/plain' });
    return (window.claude && window.claude.use ? window.claude.use('downloads') : Promise.resolve(null)).then(function (d) {
      if (d) return d.save({ filename: name, data: blob });
      var u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    });
  }
  function csvOf(head, rows) { var q = function (v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }; return [head].concat(rows).map(function (r) { return r.map(q).join(','); }).join('\n'); }
  // a table opens as a new data tab, the same way as an uploaded file
  function openTable(name, text) {
    var inp = $('upfile'); if (!inp) return false;
    try { var f = new File([text], name, { type: 'text/csv' }), dt = new DataTransfer(); dt.items.add(f); inp.files = dt.files; inp.dispatchEvent(new Event('change', { bubbles: true })); return true; }
    catch (e) { return false; }
  }

  // ---------- ready economy data sets (public data, see each source) ----------
  var ECON = [
    { id: 'panel', file: 'World_economy_panel.csv', name: 'World economy panel', desc: '217 countries × 1995–2025 · GDP, population, GDP per capita, growth, inflation', src: 'World Bank (WDI) via datahub.io', use: 'Compare countries · cluster economies · regression', kind: 'panel' },
    { id: 'brent', file: 'Brent_oil_monthly.csv', name: 'Brent oil price · monthly', desc: 'USD per barrel, 1987 → today', src: 'U.S. EIA via datahub.io', use: 'Time series · forecast the oil price', kind: 'ts' },
    { id: 'cpi', file: 'US_CPI_inflation_monthly.csv', name: 'US CPI & inflation · monthly', desc: 'Consumer price index and monthly inflation, 1990 → today', src: 'U.S. BLS via datahub.io', use: 'Time series · trend, inflation shocks', kind: 'ts' },
    { id: 'sp', file: 'SP500_monthly.csv', name: 'S&P 500 · monthly', desc: 'Index, earnings, dividends, 10-year interest rate, PE10, 1990 → today', src: 'Robert Shiller data via datahub.io', use: 'Finance · time series · regression', kind: 'ts' },
    { id: 'air', file: 'Airline_passengers_monthly.csv', name: 'Airline passengers · monthly', desc: '1949–1960 · the classic series with trend and seasonality', src: 'Box & Jenkins (1976)', use: 'Time series · seasonality · Holt-Winters', kind: 'ts' },
    { id: 'aze', file: 'Azerbaijan_economy_annual.csv', name: 'Azerbaijan economy · annual', desc: '1995–2025 · GDP per capita, GDP growth, inflation', src: 'World Bank (WDI) via datahub.io', use: 'Time series · annual trend · Holt, linear trend', kind: 'ts' },
    { id: 'car', file: 'Car_sales_Quebec_monthly.csv', name: 'Car sales (Quebec) · monthly', desc: '1960–1968 · clear trend and yearly season', src: 'Abraham & Ledolter (1983)', use: 'Practice · Holt-Winters', kind: 'tsp' },
    { id: 'champ', file: 'Champagne_sales_monthly.csv', name: 'Champagne sales · monthly', desc: '1964–1972 · huge December peak every year', src: 'Makridakis & Wheelwright (1989)', use: 'Practice · strong seasonality', kind: 'tsp' },
    { id: 'shamp', file: 'Shampoo_sales_monthly.csv', name: 'Shampoo sales · monthly', desc: '3 years · short series, trend, no season', src: 'Makridakis, Wheelwright & Hyndman (1998)', use: 'Practice · Holt, ARIMA', kind: 'tsp' },
    { id: 'temp', file: 'Melbourne_min_temperature_daily.csv', name: 'Melbourne min temperature · daily', desc: '1981–1990 · 3,650 days, yearly cycle', src: 'Australian Bureau of Meteorology', use: 'Practice · daily data, monthly view', kind: 'tsp' },
    { id: 'birth', file: 'Daily_births_California_1959.csv', name: 'Daily births (California) · 1959', desc: '365 days · mostly noise, no trend', src: 'Brockwell & Davis (1996)', use: 'Practice · when naive is hard to beat', kind: 'tsp' },
    { id: 'sun', file: 'Sunspots_monthly.csv', name: 'Sunspots · monthly', desc: '1749–1983 · ~11-year cycle, not a season', src: 'SIDC via Hyndman', use: 'Practice · cycle vs season', kind: 'tsp' }
  ];
  function openEcon(id, then) {
    var d = ECON.filter(function (x) { return x.id === id; })[0]; if (!d) return;
    var msg = $('x5s3msg'); msg.textContent = 'Opening ' + d.name + '…';
    fetch('s5data/' + d.file, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (t) { openTable(d.file, t); msg.textContent = d.name + ' is open · source: ' + d.src + '.'; $('x5econbox').hidden = true; if (then) later(then); })
      .catch(function () { msg.textContent = 'Could not open ' + d.file + '. Reload the page and try again.'; });
  }
  function renderEcon() {
    function cards(k, t) { return '<p class="dpk">' + t + '</p><div class="s5-cards">' + ECON.filter(function (d) { return k.indexOf(d.kind) >= 0; }).map(function (d) {
      return '<button type="button" class="s5-card" data-econ="' + d.id + '"><b>' + esc(d.name) + '</b><span>' + esc(d.desc) + '</span><small>' + esc(d.use) + ' · ' + esc(d.src) + '</small></button>';
    }).join('') + '</div>'; }
    $('x5econbox').innerHTML = cards(['panel', 'ts'], 'ECONOMY DATA SETS · PUBLIC DATA') + cards(['tsp'], 'TIME SERIES FORECASTING PRACTICE');
  }

  // ---------- tools: one open at a time (with the s3.js tools of this page) ----------
  var OWN = { tsbtn: ['x5tspanel', 'x5tsout'], scbtn: ['x5scpanel', 'x5scout'], pjbtn: ['x5pjpanel', null], pfbtn: ['x5pfpanel', null] };
  var RENDER = {};
  function closeOwn() { Object.keys(OWN).forEach(function (k) { $('x5' + k).setAttribute('aria-expanded', 'false'); $(OWN[k][0]).hidden = true; if (OWN[k][1]) $(OWN[k][1]).hidden = true; }); }
  function openOwn(k) {
    var was = !$(OWN[k][0]).hidden;
    if (window.HRPage5) HRPage5.close();
    closeOwn(); if (was) return;
    $('x5' + k).setAttribute('aria-expanded', 'true'); $(OWN[k][0]).hidden = false;
    if (RENDER[k]) RENDER[k]();
    later(function () { $(OWN[k][0]).scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }
  function isOpen(k) { return !$(OWN[k][0]).hidden; }

  // ---------- CRISP-DM project ----------
  var KEY = 'dsa_s5_project';
  var STAGES = [
    ['bu', 'Business understanding', 'What decision will this analysis support?'],
    ['du', 'Data understanding', 'What is in the data and is it good enough?'],
    ['dp', 'Data preparation', 'Clean, filter, create features'],
    ['mo', 'Modeling', 'Time series, models, clusters'],
    ['ev', 'Evaluation', 'Does it answer the business question?'],
    ['de', 'Deployment', 'Put the result where people use it']
  ];
  var CHECK = {
    bu: ['The business question is one sentence', 'I know who will use the answer (stakeholder)', 'Success is measurable (e.g. forecast error < 10%)', 'The data source is public and I may use it'],
    du: ['Rows, columns and the time range are known', 'Missing values and outliers are checked', 'I looked at the main variable over time / by group', 'I wrote 3 first observations'],
    dp: ['Filter: the rows I need (country, years)', 'Missing values are handled', 'New features are created (growth %, per capita, lags)', 'The prepared data is saved (Data steps)'],
    mo: ['At least 2 methods are compared', 'Training / Testing (or holdout period) is used', 'Hyperparameters are tuned or justified', 'The best model is chosen with a metric'],
    ev: ['Metrics are explained in business language', 'Limitations are written', 'The question from Business understanding is answered', 'Next steps are proposed'],
    de: ['The model or forecast is exported (Excel / CSV / SQL)', 'A dashboard or report shows the result', 'The project is on GitHub with a README', 'The project is shared (Kaggle / LinkedIn / site)']
  };
  var TEMPL = [
    { id: 'oil', name: 'Forecast the oil price for the state budget', data: 'brent', q: 'What will the monthly Brent oil price be in the next 12 months, and how sure can we be?', who: 'Ministry of Finance budget team, oil-dependent companies', ok: 'Holdout MAPE below 10% · forecast with a 95% interval', method: 'Time series analysis · Holt-Winters, ARIMA · compare with naive' },
    { id: 'aze', name: 'Azerbaijan vs the region: growth and inflation', data: 'panel', q: 'How did Azerbaijan’s GDP per capita and inflation develop since 1995 compared with neighbours?', who: 'Economic analysts, students, journalists', ok: 'Clear comparison charts · 3 data-backed findings', method: 'Filter countries · descriptive statistics · time series of GDP per capita' },
    { id: 'clus', name: 'Group the world’s economies', data: 'panel', q: 'Which groups of countries have similar income, growth and inflation (latest year)?', who: 'Investors, international organisations', ok: 'Silhouette > 0.3 · every cluster has a name and a profile', method: 'Filter one year · K-Means / TwoStep (Session 4)' },
    { id: 'infl', name: 'Inflation early warning', data: 'cpi', q: 'Can we forecast the next 6 months of inflation and flag unusual months?', who: 'Central bank analysts, retail pricing teams', ok: 'Forecast error smaller than the naive forecast', method: 'Time series analysis · decomposition, ACF, ARIMA' },
    { id: 'mkt', name: 'Stock market and interest rates', data: 'sp', q: 'How are the S&P 500, earnings and the 10-year interest rate related, and what is the trend?', who: 'Personal investors, finance students', ok: 'Explained relationship (R²) · trend forecast', method: 'Regression (Build & tune) · time series of SP500' }
  ];
  var PJ = load();
  function load() { var d = null; try { d = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { d = null; } return d || { stage: 'bu', title: '', tmpl: '', f: {}, chk: {} }; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(PJ)); } catch (e) { /* storage off: kept for this visit */ } }
  function fld(k, label, ph, rows) { var v = PJ.f[k] || ''; return '<label class="s5-f"><span>' + esc(label) + '</span>' + (rows ? '<textarea data-pf="' + k + '" rows="' + rows + '" placeholder="' + esc(ph) + '">' + esc(v) + '</textarea>' : '<input type="text" data-pf="' + k + '" value="' + esc(v) + '" placeholder="' + esc(ph) + '">') + '</label>'; }
  function checks(st) { return '<div class="s5-chk">' + CHECK[st].map(function (t, i) { var id = st + i; return '<label><input type="checkbox" data-pc="' + id + '"' + (PJ.chk[id] ? ' checked' : '') + '><span>' + esc(t) + '</span></label>'; }).join('') + '</div>'; }
  function done(st) { return CHECK[st].filter(function (t, i) { return PJ.chk[st + i]; }).length; }
  function dataSummary() {
    var s = site(); if (!s || !s.table) return '<p class="muted">No data yet.</p>';
    var T = s.table(), cols = s.allCols(), n = T.rows.length;
    var miss = cols.map(function (c, j) { var m = 0; T.rows.forEach(function (r) { var v = r[j]; if (v == null || String(v).trim() === '') m++; }); return m; });
    var h = '<p class="s5-sum"><b>' + esc(T.name) + '</b> · ' + n.toLocaleString('en-US') + ' rows · ' + T.head.length + ' columns · ' + cols.filter(function (c) { return c.numeric; }).length + ' numerical</p>';
    h += '<div class="citw"><table class="citbl"><thead><tr><th>Column</th><th>Type</th><th>Missing</th><th>Min</th><th>Mean</th><th>Max</th></tr></thead><tbody>' + cols.slice(0, 40).map(function (c, j) {
      var xs = c.numeric ? (c.nums || []) : [], mn = xs.length ? Math.min.apply(null, xs) : null, mx = xs.length ? Math.max.apply(null, xs) : null, me = xs.length ? xs.reduce(function (a, b) { return a + b; }, 0) / xs.length : null;
      var f = function (x) { return x == null ? '–' : Math.abs(x) >= 1000 ? Math.round(x).toLocaleString('en-US') : (+x).toFixed(2); };
      return '<tr><td>' + esc(c.name) + '</td><td>' + (c.numeric ? 'numerical' : 'categorical') + '</td><td>' + (miss[j] ? '<b>' + miss[j] + '</b> (' + (100 * miss[j] / n).toFixed(1) + '%)' : '0') + '</td><td>' + f(mn) + '</td><td>' + f(me) + '</td><td>' + f(mx) + '</td></tr>';
    }).join('') + '</tbody></table></div>';
    return h;
  }
  function mm(b) { var d = window.HRDeploy5, m = d && d.metrics && b.M ? d.metrics(b) : null; return m ? m.map(function (x) { return x[0] + ' ' + x[1]; }).join(' · ') : '–'; }
  function modelsSummary() {
    var rows = [];
    var B = window.HRPage5 ? HRPage5.built() : [];
    B.forEach(function (b) { rows.push([b.name, b.target, mm(b), 'Build & tune']); });
    var ts = window.HRS5 && HRS5.tsBest ? HRS5.tsBest() : null;
    if (ts) ts.forEach(function (r) { rows.push([r.name, r.series, 'RMSE ' + r.rmse + ' · MAPE ' + r.mape, 'Time series']); });
    if (!rows.length) return '<p class="muted">No models yet. Build one with <b>Time series analysis</b> or <b>Build &amp; tune a model</b>; they are listed here.</p>';
    return '<div class="citw"><table class="citbl"><thead><tr><th>Model</th><th>Target / series</th><th>Result (Testing)</th><th>Tool</th></tr></thead><tbody>' + rows.map(function (r) { return '<tr><td><b>' + esc(r[0]) + '</b></td><td>' + esc(r[1]) + '</td><td>' + esc(r[2]) + '</td><td>' + esc(r[3]) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  function stageBody(st) {
    var h = '';
    if (st === 'bu') {
      h += '<p class="dpk">START FROM A READY PROJECT · ECONOMY</p><div class="s5-cards s5-tpl">' + TEMPL.map(function (t) { return '<button type="button" class="s5-card' + (PJ.tmpl === t.id ? ' on' : '') + '" data-tpl="' + t.id + '"><b>' + esc(t.name) + '</b><span>' + esc(t.q) + '</span><small>Data: ' + esc(ECON.filter(function (d) { return d.id === t.data; })[0].name) + '</small></button>'; }).join('') + '</div>';
      h += '<div class="s5-fs">' + fld('title', 'Project title', 'e.g. Forecasting the Brent oil price') + fld('q', 'Business question', 'One sentence: what decision does it support?', 2) + fld('who', 'Stakeholders · who uses the answer', 'e.g. budget team') + fld('ok', 'Success criteria', 'e.g. MAPE < 10% on the last 12 months') + fld('src', 'Data source and licence', 'e.g. World Bank WDI, CC BY 4.0') + '</div>';
    }
    if (st === 'du') h += '<div class="dup-act"><button type="button" class="btn ghostb" data-pa="econ">Open an economy data set</button><button type="button" class="btn ghostb" data-pa="quality">Data quality (Session 1) ↗</button><button type="button" class="btn ghostb" data-pa="ts">Plot it over time →</button></div>' + dataSummary() + '<div class="s5-fs">' + fld('du', 'First observations', '3 things you see in the data', 3) + '</div>';
    if (st === 'dp') h += '<p class="muted">Every change is a Data step (the bar above): filter rows, handle missing values, new columns, then save the prepared data. In the Python Lab you can do the same with pandas.</p><div class="dup-act"><button type="button" class="btn ghostb" data-pa="lab">Python &amp; R Lab ↗</button></div><div class="s5-fs">' + fld('dp', 'What I prepared and why', 'e.g. kept 2000–2025, Azerbaijan + 4 neighbours; GDP growth % added', 3) + '</div>';
    if (st === 'mo') h += '<div class="dup-act"><button type="button" class="btn ghostb" data-pa="ts">Time series analysis →</button><button type="button" class="btn ghostb" data-pa="mb">Build &amp; tune a model →</button><button type="button" class="btn ghostb" data-pa="s4">Cluster analysis (Session 4) ↗</button></div>' + modelsSummary() + '<div class="s5-fs">' + fld('mo', 'Methods I compared', 'e.g. naive, Holt-Winters, ARIMA(2,1,0)', 2) + '</div>';
    if (st === 'ev') h += modelsSummary() + '<div class="s5-fs">' + fld('ev', 'Answer to the business question', 'In plain words, with numbers', 3) + fld('lim', 'Limitations', 'e.g. 2020 shock, no exogenous variables', 2) + fld('next', 'Next steps', 'e.g. add exchange rate as a feature', 2) + '</div>';
    if (st === 'de') h += '<div class="dup-act"><button type="button" class="btn ghostb" data-pa="dep">Deployment →</button><button type="button" class="btn" data-pa="report">⬇ Project report (.md)</button><button type="button" class="btn ghostb" data-pa="pf">Portfolio →</button></div><div class="s5-fs">' + fld('de', 'Where the result lives', 'e.g. forecast CSV for the budget team + GitHub repo + LinkedIn post', 2) + fld('repo', 'GitHub repository URL', 'https://github.com/you/project') + '</div>';
    return h + checks(st);
  }
  function renderPJ() {
    var st = PJ.stage;
    var h = '<p class="dpk">ANALYTICS PROJECT · CRISP-DM</p><ol class="s5-crisp">' + STAGES.map(function (s, i) {
      var d = done(s[0]), on = s[0] === st;
      return '<li><button type="button" data-st="' + s[0] + '" class="' + (on ? 'on' : '') + (d === 4 ? ' ok' : '') + '"><i>' + (d === 4 ? '✓' : i + 1) + '</i><b>' + s[1] + '</b><span>' + d + ' / 4</span></button></li>';
    }).join('') + '</ol>';
    var S = STAGES.filter(function (s) { return s[0] === st; })[0];
    h += '<div class="s5-stage"><h4>' + S[1] + ' <small>' + S[2] + '</small></h4>' + stageBody(st) + '</div>';
    $('x5pjwork').innerHTML = h;
  }
  function report() {
    var f = PJ.f, L = [];
    L.push('# ' + (f.title || 'Data analytics project'), '');
    L.push('> ' + (f.q || 'Business question'), '');
    L.push('**Stakeholders:** ' + (f.who || '–') + '  ', '**Success criteria:** ' + (f.ok || '–') + '  ', '**Data:** ' + (f.src || '–'), '');
    L.push('## 1. Business understanding', f.q || '', '', '## 2. Data understanding', f.du || '', '');
    var s = site(); if (s && s.table) { var T = s.table(); L.push('Data set: `' + T.name + '` · ' + T.rows.length + ' rows × ' + T.head.length + ' columns', ''); }
    L.push('## 3. Data preparation', f.dp || '', '', '## 4. Modeling', f.mo || '', '');
    var ts = window.HRS5 && HRS5.tsBest ? HRS5.tsBest() : null, B = window.HRPage5 ? HRPage5.built() : [];
    if ((ts && ts.length) || B.length) {
      L.push('| Model | Target / series | Result (Testing) |', '|---|---|---|');
      B.forEach(function (b) { L.push('| ' + b.name + ' | ' + b.target + ' | ' + mm(b) + ' |'); });
      (ts || []).forEach(function (r) { L.push('| ' + r.name + ' | ' + r.series + ' | RMSE ' + r.rmse + ', MAPE ' + r.mape + ' |'); });
      L.push('');
    }
    L.push('## 5. Evaluation', f.ev || '', '', '**Limitations:** ' + (f.lim || '–'), '', '**Next steps:** ' + (f.next || '–'), '');
    L.push('## 6. Deployment', f.de || '', '');
    L.push('---', 'CRISP-DM checklist: ' + STAGES.map(function (x) { return x[1] + ' ' + done(x[0]) + '/4'; }).join(' · '), '', '*Built in the Data Science Academy Statistics Lab.*');
    return L.join('\n');
  }

  // ---------- portfolio ----------
  var PF_KEY = 'dsa_s5_portfolio';
  var PF = (function () { var d = null; try { d = JSON.parse(localStorage.getItem(PF_KEY) || 'null'); } catch (e) { d = null; } return d || { tab: 'gh', f: {}, chk: {} }; })();
  function pfSave() { try { localStorage.setItem(PF_KEY, JSON.stringify(PF)); } catch (e) { /* storage off */ } }
  var PLAT = [
    ['gh', 'GitHub', ['Create a repository per project (name-like-this)', 'README.md: problem, data, method, results, how to run', 'Folders: data/, notebooks/, src/, reports/', 'Profile README with your 3 best projects pinned']],
    ['kg', 'Kaggle', ['Upload or pick a public dataset', 'Publish a notebook: story + code + charts', 'Write a clear title and a 1-line subtitle', 'Join one competition or dataset discussion']],
    ['li', 'LinkedIn', ['Headline: “Data Analyst | Python · SQL · ML”', 'Add the project to Featured (link + image)', 'Post: problem → result → what you learned', 'Skills: list the tools you used in the project']],
    ['ws', 'Personal site', ['One page: about, projects, contact', 'Each project: image, 2 lines, links to GitHub / Kaggle', 'Host it free on GitHub Pages (username.github.io)', 'Put the link on your CV and LinkedIn']]
  ];
  function pf(k, label, ph) { return '<label class="s5-f"><span>' + esc(label) + '</span><input type="text" data-pff="' + k + '" value="' + esc(PF.f[k] || '') + '" placeholder="' + esc(ph) + '"></label>'; }
  function proj() { var f = PJ.f; return { title: f.title || 'My data analytics project', q: f.q || '', src: f.src || '', ev: f.ev || '', mo: f.mo || '', repo: f.repo || '' }; }
  function readme() {
    var p = proj(), n = PF.f.name || 'Your Name';
    return ['# ' + p.title, '', p.q ? '**Business question:** ' + p.q : '', '', '## Data', p.src || 'Public data source (name, link, licence).', '', '## Approach (CRISP-DM)',
      '1. Business understanding · 2. Data understanding · 3. Data preparation · 4. Modeling · 5. Evaluation · 6. Deployment', '', '## Methods', p.mo || 'Methods compared and why.', '',
      '## Results', p.ev || 'Key result with numbers (e.g. MAPE 6.4% on the last 12 months).', '', '## Repository', '```', 'data/        raw and prepared data', 'notebooks/   analysis notebooks', 'src/         reusable code', 'reports/     charts and the final report', '```', '',
      '## How to run', '```bash', 'pip install -r requirements.txt', 'jupyter notebook notebooks/analysis.ipynb', '```', '', '## Author', n + (PF.f.li ? ' · [LinkedIn](' + PF.f.li + ')' : '') + (PF.f.kg ? ' · [Kaggle](https://www.kaggle.com/' + PF.f.kg + ')' : '')].join('\n');
  }
  function profileReadme() {
    var n = PF.f.name || 'Your Name', t = PF.f.title || 'Data Analyst', p = proj();
    return ['# Hi, I’m ' + n + ' 👋', '', '**' + t + '** · Python · SQL · Statistics · Machine Learning', '', '## Projects', '- [' + p.title + '](' + (p.repo || 'https://github.com/' + (PF.f.gh || 'you') + '/project') + ') · ' + (p.q || 'business question'), '- Project 2 · …', '- Project 3 · …', '', '## Contact',
      (PF.f.li ? '[LinkedIn](' + PF.f.li + ')' : 'LinkedIn') + ' · ' + (PF.f.kg ? '[Kaggle](https://www.kaggle.com/' + PF.f.kg + ')' : 'Kaggle') + ' · ' + (PF.f.mail || 'email')].join('\n');
  }
  function linkedin() {
    var p = proj();
    return ['📊 New project: ' + p.title, '', '❓ Question: ' + (p.q || '…'), '🛠 How: CRISP-DM · ' + (p.mo || 'Python, statistics, machine learning'), '✅ Result: ' + (p.ev || '…'), '', '💡 What I learned: …', '', '🔗 Code: ' + (p.repo || 'GitHub link'), '', '#datascience #dataanalytics #python #machinelearning'].join('\n');
  }
  function kaggle() {
    var p = proj();
    return ['# ' + p.title, '', '## 1. Introduction', p.q || 'What question does this notebook answer and why does it matter?', '', '## 2. Data', p.src || 'Dataset, source, licence; columns used.', '', '## 3. Exploratory analysis', 'Charts over time / by group, 3 observations.', '', '## 4. Preparation', 'Filtering, missing values, new features.', '', '## 5. Models', p.mo || 'Baseline vs models; tuning.', '', '## 6. Results', p.ev || 'Metrics and the answer in plain words.', '', '## 7. Conclusion', 'Limitations and next steps. If this helped you, an upvote is appreciated!'].join('\n');
  }
  function site1() {
    var n = esc(PF.f.name || 'Your Name'), t = esc(PF.f.title || 'Data Analyst'), p = proj();
    return '<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + n + ' · Portfolio</title><style>body{font-family:system-ui,sans-serif;margin:0;color:#1a1a24}header{background:#1a1a24;color:#fff;padding:64px 8vw}h1{margin:0;font-size:44px}header p{color:#c4c4cd;font-size:20px}main{padding:40px 8vw;max-width:900px}.card{border-top:3px solid #1a1a24;padding:18px 0 26px}.card h3{margin:0 0 6px}a{color:#26890d}footer{padding:24px 8vw;color:#666}</style></head><body>\n<header><h1>' + n + '</h1><p>' + t + ' · Python · SQL · Statistics · Machine Learning</p></header>\n<main><h2>Projects</h2>\n<div class="card"><h3>' + esc(p.title) + '</h3><p>' + esc(p.q || 'Business question and the result in two lines.') + '</p><p><a href="' + esc(p.repo || '#') + '">Code on GitHub</a></p></div>\n<div class="card"><h3>Project 2</h3><p>…</p></div>\n<h2>About</h2><p>Short bio: what problems you like to solve with data.</p>\n<h2>Contact</h2><p>' + (PF.f.li ? '<a href="' + esc(PF.f.li) + '">LinkedIn</a> · ' : '') + (PF.f.gh ? '<a href="https://github.com/' + esc(PF.f.gh) + '">GitHub</a> · ' : '') + (PF.f.kg ? '<a href="https://www.kaggle.com/' + esc(PF.f.kg) + '">Kaggle</a>' : '') + '</p></main>\n<footer>© ' + new Date().getFullYear() + ' ' + n + '</footer></body></html>\n';
  }
  var GEN = { gh: [['README.md', 'Project README', readme], ['PROFILE_README.md', 'GitHub profile README', profileReadme]], kg: [['kaggle_notebook_outline.md', 'Notebook outline', kaggle]], li: [['linkedin_post.txt', 'LinkedIn post', linkedin]], ws: [['index.html', 'Portfolio page (GitHub Pages)', site1]] };
  function renderPF() {
    var t = PF.tab;
    var h = '<p class="dpk">DATA SCIENTIST PORTFOLIO</p><div class="s5-fs s5-fs4">' + pf('name', 'Name', 'Aysel Məmmədova') + pf('title', 'Headline', 'Data Analyst') + pf('gh', 'GitHub username', 'aysel-m') + pf('kg', 'Kaggle username', 'ayselm') + pf('li', 'LinkedIn URL', 'https://www.linkedin.com/in/…') + pf('mail', 'E-mail', 'you@mail.com') + '</div>';
    h += '<p class="muted">Texts are made from your <b>Project</b> (CRISP-DM) answers: ' + esc(proj().title) + '.</p>';
    h += '<div class="c4-seg" role="tablist">' + PLAT.map(function (p) { return '<button type="button" role="tab" data-pft="' + p[0] + '" aria-selected="' + (t === p[0]) + '" class="' + (t === p[0] ? 'on' : '') + '">' + p[1] + '</button>'; }).join('') + '</div>';
    var P = PLAT.filter(function (p) { return p[0] === t; })[0];
    h += '<div class="ml-two"><div><p class="dpk">CHECKLIST · ' + P[1].toUpperCase() + '</p><div class="s5-chk">' + P[2].map(function (x, i) { var id = t + i; return '<label><input type="checkbox" data-pfc="' + id + '"' + (PF.chk[id] ? ' checked' : '') + '><span>' + esc(x) + '</span></label>'; }).join('') + '</div></div><div>';
    GEN[t].forEach(function (g, i) { h += '<p class="dpk">' + esc(g[1]).toUpperCase() + ' · ' + g[0] + '</p><textarea class="s5-gen" readonly rows="12">' + esc(g[2]()) + '</textarea><div class="dup-act"><button type="button" class="btn" data-pfdl="' + t + i + '">⬇ ' + g[0] + '</button><button type="button" class="btn ghostb" data-pfcp="' + t + i + '">Copy</button></div>'; });
    h += '</div></div><div class="dup-act"><button type="button" class="btn ghostb" data-pfzip>⬇ All portfolio files (.zip)</button></div>';
    $('x5pfwork').innerHTML = h;
  }
  function gen(code) { return GEN[code.slice(0, 2)][+code.slice(2)]; }

  RENDER.pjbtn = renderPJ; RENDER.pfbtn = renderPF;
  window.HRS5 = { closeOwn: function () { closeOwn(); }, register: function (k, f) { RENDER[k] = f; }, open: openOwn, isOpen: isOpen, openTable: openTable, csvOf: csvOf, download: download, esc: esc, tsBest: null, econ: ECON, openEcon: openEcon };

  // ---------- events ----------
  function mount() {
    Object.keys(OWN).forEach(function (k) { $('x5' + k).addEventListener('click', function () { openOwn(k); }); });
    $('x5full').addEventListener('click', function () { var f = $('b-full'); if (f) f.click(); });
    $('x5econ').addEventListener('click', function () { var b = $('x5econbox'); if (b.hidden) renderEcon(); b.hidden = !b.hidden; });
    var sess = $('sess5');
    sess.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-econ]'))) return openEcon(b.getAttribute('data-econ'));
      if ((b = e.target.closest('[data-st]'))) { PJ.stage = b.getAttribute('data-st'); save(); renderPJ(); return; }
      if ((b = e.target.closest('[data-tpl]'))) {
        var t = TEMPL.filter(function (x) { return x.id === b.getAttribute('data-tpl'); })[0], d = ECON.filter(function (x) { return x.id === t.data; })[0];
        PJ.tmpl = t.id; PJ.f.title = t.name; PJ.f.q = t.q; PJ.f.who = t.who; PJ.f.ok = t.ok; PJ.f.src = d.name + ' · ' + d.src; PJ.f.mo = t.method; save(); renderPJ(); openEcon(t.data, function () { if (isOpen('pjbtn')) renderPJ(); }); return;
      }
      if ((b = e.target.closest('[data-pa]'))) {
        var a = b.getAttribute('data-pa');
        if (a === 'econ') { renderEcon(); $('x5econbox').hidden = false; $('x5econbox').scrollIntoView({ behavior: 'smooth', block: 'start' }); }
        if (a === 'quality') { var s1 = document.querySelector(".stab[data-s='1']"); if (s1) s1.click(); later(function () { var q = $('quality'); if (q) q.scrollIntoView({ behavior: 'smooth' }); }); }
        if (a === 's4') { var s4 = document.querySelector(".stab[data-s='4']"); if (s4) s4.click(); }
        if (a === 'lab') location.hash = '#lab';
        if (a === 'ts') openOwn('tsbtn');
        if (a === 'pf') openOwn('pfbtn');
        if (a === 'mb' && window.HRPage5) { closeOwn(); HRPage5.open('mbbtn'); }
        if (a === 'dep' && window.HRPage5) { closeOwn(); HRPage5.open('dpbtn'); }
        if (a === 'report') download((PJ.f.title || 'project').replace(/[^A-Za-z0-9]+/g, '_') + '_report.md', report(), 'text/markdown');
        return;
      }
      if ((b = e.target.closest('[data-pft]'))) { PF.tab = b.getAttribute('data-pft'); pfSave(); renderPF(); return; }
      if ((b = e.target.closest('[data-pfdl]'))) { var g = gen(b.getAttribute('data-pfdl')); download(g[0], g[2](), g[0].slice(-4) === 'html' ? 'text/html' : 'text/markdown'); return; }
      if ((b = e.target.closest('[data-pfcp]'))) { var g2 = gen(b.getAttribute('data-pfcp')); try { navigator.clipboard.writeText(g2[2]()); b.textContent = '✓ Copied'; } catch (x) { b.textContent = 'Select and copy'; } return; }
      if (e.target.closest('[data-pfzip]')) {
        var files = []; Object.keys(GEN).forEach(function (k) { GEN[k].forEach(function (g) { files.push({ name: 'portfolio/' + g[0], data: g[2]() }); }); });
        files.push({ name: 'portfolio/project_report.md', data: report() });
        if (window.HRPdfZip) download('portfolio.zip', new Blob([HRPdfZip.zip(files)], { type: 'application/zip' }));
        return;
      }
    });
    sess.addEventListener('input', function (e) {
      var t = e.target, k;
      if ((k = t.getAttribute('data-pf'))) { PJ.f[k] = t.value; save(); }
      if ((k = t.getAttribute('data-pff'))) { PF.f[k] = t.value; pfSave(); }
    });
    sess.addEventListener('change', function (e) {
      var t = e.target, k;
      if ((k = t.getAttribute('data-pc'))) { PJ.chk[k] = t.checked; save(); var li = $('x5pjwork').querySelector('[data-st="' + PJ.stage + '"] span'); if (li) li.textContent = done(PJ.stage) + ' / 4'; }
      if ((k = t.getAttribute('data-pfc'))) { PF.chk[k] = t.checked; pfSave(); }
      if (t.getAttribute('data-pff') && isOpen('pfbtn')) renderPF();
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
