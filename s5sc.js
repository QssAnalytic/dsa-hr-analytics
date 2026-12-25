/* Session 5 · Web scraping in the Statistics Lab.
   1 Source: a practice site built into the Lab (book shop, news, job ads, exchange rates; several pages) or a real web
   page fetched by the Lab server from an allowed list of sites (scrape?url=…). 2 Page: the page as you see it and its
   HTML; repeating elements are found automatically. 3 Fields: a row selector (one element per record) and one CSS
   selector per column (text or an attribute, cleaned to a number if wanted). 4 Pages: follow the “next” link. 5 Extract:
   the table, then open it as data in the Lab, download a CSV or copy the same scraper in Python (requests +
   BeautifulSoup). */
(function () {
  'use strict';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function later(f) { setTimeout(f, 30); }
  if (!$('x5scbtn')) return;

  // ---------- practice sites (generated, the same every time) ----------
  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function pick(r, a) { return a[Math.floor(r() * a.length)]; }
  var CSS = '<style>body{font-family:Georgia,serif;margin:0;color:#222;background:#fafaf7}header{background:#2b2b35;color:#fff;padding:14px 28px}header a{color:#fff}main{padding:18px 28px}.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}.product{background:#fff;border:1px solid #ddd;padding:12px}.product h3{font-size:15px;margin:6px 0}.price{color:#2a7d2a;font-weight:bold}.star-rating{color:#e0a800}.instock{color:#2a7d2a}.outofstock{color:#b00}.pager{list-style:none;display:flex;gap:12px;padding:0}.pager a{color:#2b2b35}article{background:#fff;border-left:4px solid #2b2b35;padding:10px 14px;margin:0 0 12px}.job{background:#fff;border:1px solid #ddd;padding:10px 14px;margin:0 0 10px}table{border-collapse:collapse;background:#fff}td,th{border:1px solid #ccc;padding:6px 10px}</style>';
  function shell(title, body) { return '<!DOCTYPE html><html><head><meta charset="utf-8"><title>' + title + '</title>' + CSS + '</head><body><header><b>' + title + '</b> · <a href="index.html">Home</a></header><main>' + body + '</main></body></html>'; }
  function pager(base, p, N) { return '<ul class="pager">' + (p > 1 ? '<li class="previous"><a href="' + base + (p - 1) + '.html">« previous</a></li>' : '') + '<li class="current">Page ' + p + ' of ' + N + '</li>' + (p < N ? '<li class="next"><a href="' + base + (p + 1) + '.html">next »</a></li>' : '') + '</ul>'; }
  var BOOKW = ['Data', 'Story', 'Silent', 'River', 'Numbers', 'Mountain', 'Code', 'Garden', 'Night', 'Market', 'Signal', 'Baku', 'Caspian', 'Light', 'Forest', 'Hidden', 'Glass', 'Paper', 'Winter', 'Golden'];
  var CATS = ['Science', 'Business', 'Fiction', 'History', 'Travel', 'Poetry'], RATE = ['One', 'Two', 'Three', 'Four', 'Five'];
  function bookPage(p) {
    var r = rng(100 + p), items = '';
    for (var i = 0; i < 20; i++) {
      var t = 'The ' + pick(r, BOOKW) + ' of ' + pick(r, BOOKW), pr = (5 + r() * 45).toFixed(2), rt = pick(r, RATE), st = r() > 0.18, c = pick(r, CATS), id = (p - 1) * 20 + i + 1;
      items += '<article class="product"><img src="img/book' + id + '.jpg" alt="' + t + '"><h3><a href="book/' + id + '.html" title="' + t + '">' + t + '</a></h3><p class="star-rating ' + rt + '">★</p><p class="category">' + c + '</p><p class="price">₼' + pr + '</p><p class="' + (st ? 'instock' : 'outofstock') + ' availability">' + (st ? 'In stock' : 'Out of stock') + '</p></article>';
    }
    return shell('Kitabxana · book shop', '<h2>All books</h2><div class="grid">' + items + '</div>' + pager('books-', p, 3));
  }
  var NEWS = ['Central bank keeps the rate at 7.25%', 'Oil price rises after OPEC+ meeting', 'New metro station opens in Baku', 'Exports to the EU grew in the third quarter', 'Tech start-ups attract record investment', 'Tourism season breaks the 2019 record', 'Inflation slows to 4.1%', 'Wheat harvest larger than expected', 'Manat stable against the dollar', 'Green energy park starts production', 'Retail sales up 6% in November', 'Air passenger numbers rise at GYD', 'Budget revenue above plan', 'Unemployment falls to 5.5%', 'New free trade agreement signed', 'Car imports drop after tax change'];
  function newsPage(p) {
    var r = rng(200 + p), a = '';
    for (var i = 0; i < 8; i++) {
      var k = (p - 1) * 8 + i, d = new Date(Date.UTC(2026, 11, 20 - k)), cat = pick(r, ['Economy', 'Business', 'City', 'Energy', 'Tech']);
      a += '<article class="card"><span class="category">' + cat + '</span><h2><a href="news/' + (k + 1) + '.html">' + NEWS[k % NEWS.length] + '</a></h2><time datetime="' + d.toISOString().slice(0, 10) + '">' + d.toUTCString().slice(5, 16) + '</time><p class="summary">' + NEWS[k % NEWS.length] + '. ' + pick(r, ['Analysts expect the trend to continue.', 'Officials say more details will follow.', 'The figures were published on Monday.', 'Experts call it a positive sign.']) + '</p><span class="views">' + Math.floor(200 + r() * 9000) + ' views</span></article>';
    }
    return shell('Xəbər Portalı · news', a + pager('news-', p, 2));
  }
  var ROLES = ['Data Analyst', 'BI Developer', 'Data Scientist', 'ML Engineer', 'Python Developer', 'Data Engineer', 'Financial Analyst', 'Marketing Analyst'], COS = ['Azercell', 'Kapital Bank', 'SOCAR Trading', 'PASHA Bank', 'Bakcell', 'ABB', 'Azersun', 'Wolt Azerbaijan', 'Bravo', 'AzerTelecom'];
  function jobsPage(p) {
    var r = rng(300 + p), a = '';
    for (var i = 0; i < 12; i++) {
      var lo = Math.round((800 + r() * 2600) / 100) * 100, hi = lo + Math.round((300 + r() * 1500) / 100) * 100, role = pick(r, ROLES);
      a += '<div class="job" data-id="J' + (p * 100 + i) + '"><h3 class="title">' + role + '</h3><span class="company">' + pick(r, COS) + '</span> · <span class="city">' + pick(r, ['Bakı', 'Bakı', 'Bakı', 'Sumqayıt', 'Gəncə']) + '</span> · <span class="salary">' + (r() > 0.15 ? lo.toLocaleString('en-US').replace(',', ' ') + ' – ' + hi.toLocaleString('en-US').replace(',', ' ') + ' AZN' : 'Razılaşma yolu ilə') + '</span><p class="skills">' + ['Python', 'SQL', 'Excel', 'Power BI', 'Tableau', 'Statistics', 'Machine learning', 'Spark'].filter(function () { return r() > 0.55; }).join(', ') + '</p><time datetime="2026-12-' + (10 + Math.floor(r() * 14)) + '">posted</time></div>';
    }
    return shell('İş Elanları · job ads', a + pager('jobs-', p, 3));
  }
  function fxPage() {
    var C = [['USD', 'ABŞ dolları', 1.7], ['EUR', 'Avro', 1.9873], ['GBP', 'Britaniya funtu', 2.2741], ['RUB', 'Rusiya rublu', 0.0212], ['TRY', 'Türkiyə lirəsi', 0.0396], ['GEL', 'Gürcüstan larisi', 0.6301], ['CNY', 'Çin yuanı', 0.2342], ['JPY', 'Yapon yeni', 0.0111], ['CHF', 'İsveçrə frankı', 2.1356], ['KZT', 'Qazaxıstan tengəsi', 0.0033], ['AED', 'BƏƏ dirhəmi', 0.4629], ['UAH', 'Ukrayna qrivnası', 0.0405]];
    return shell('Valyuta məzənnələri · exchange rates', '<h2>Official rates · 24.12.2026</h2><table class="rates"><thead><tr><th>Code</th><th>Currency</th><th>Nominal</th><th>Rate (AZN)</th></tr></thead><tbody>' + C.map(function (c) { return '<tr><td>' + c[0] + '</td><td>' + c[1] + '</td><td>1</td><td>' + c[2].toFixed(4) + '</td></tr>'; }).join('') + '</tbody></table>');
  }
  var PRACT = [
    { id: 'books', name: 'Kitabxana · book shop', desc: '60 books on 3 pages · title, price, rating, stock', page: bookPage, n: 3, base: 'books-', row: 'article.product', fields: [['title', 'h3 a', 'title', 'none'], ['price', '.price', 'text', 'number'], ['rating', '.star-rating', 'class', 'none'], ['category', '.category', 'text', 'none'], ['availability', '.availability', 'text', 'none'], ['link', 'h3 a', 'href', 'none']], next: 'li.next a' },
    { id: 'news', name: 'Xəbər Portalı · news', desc: '16 news on 2 pages · headline, date, category, views', page: newsPage, n: 2, base: 'news-', row: 'article.card', fields: [['headline', 'h2 a', 'text', 'none'], ['date', 'time', 'datetime', 'none'], ['category', '.category', 'text', 'none'], ['views', '.views', 'text', 'number']], next: 'li.next a' },
    { id: 'jobs', name: 'İş Elanları · job ads', desc: '36 data jobs on 3 pages · role, company, city, salary', page: jobsPage, n: 3, base: 'jobs-', row: 'div.job', fields: [['role', '.title', 'text', 'none'], ['company', '.company', 'text', 'none'], ['city', '.city', 'text', 'none'], ['salary', '.salary', 'text', 'none'], ['skills', '.skills', 'text', 'none']], next: 'li.next a' },
    { id: 'fx', name: 'Valyuta məzənnələri · rates', desc: 'One HTML table · code, currency, rate', page: fxPage, n: 1, base: 'fx-', row: 'table.rates tbody tr', fields: [['code', 'td:nth-child(1)', 'text', 'none'], ['currency', 'td:nth-child(2)', 'text', 'none'], ['rate_azn', 'td:nth-child(4)', 'text', 'number']], next: '' }
  ];
  var ALLOWED = ['books.toscrape.com', 'quotes.toscrape.com', 'www.scrapethissite.com', 'webscraper.io', 'en.wikipedia.org', 'az.wikipedia.org', 'www.cbar.az', 'cbar.az', 'www.stat.gov.az', 'stat.gov.az', 'data.worldbank.org', 'news.ycombinator.com', 'dsa.az', 'www.dsa.az'];

  // ---------- state ----------
  var W = { src: 'practice', site: 'books', url: 'https://books.toscrape.com/catalogue/page-1.html', html: '', pageUrl: '', tab: 'page', row: '', fields: [], next: '', maxp: 3, delay: 1, res: null, err: '' };
  function P() { return PRACT.filter(function (x) { return x.id === W.site; })[0]; }
  function doc(html) { return new DOMParser().parseFromString(html, 'text/html'); }
  function abs(u, base) { try { return new URL(u, base).href; } catch (e) { return u; } }
  function getPage(url) { // practice: url like practice://books-2.html · real: through the Lab server
    if (/^practice:/.test(url)) { var m = /practice:\/\/([a-z]+)-(\d+)\.html/.exec(url), S = PRACT.filter(function (x) { return x.base === m[1] + '-'; })[0]; return Promise.resolve({ html: S.page(+m[2]), url: url }); }
    return fetch('scrape?url=' + encodeURIComponent(url), { credentials: 'same-origin' }).then(function (r) { return r.json().then(function (d) { if (!r.ok || !d.ok) throw new Error(d.error || ('HTTP ' + r.status)); return { html: d.html, url: d.url || url }; }); });
  }
  // repeated structures: tables and tag.class groups with 3+ members
  function candidates(D) {
    var out = [];
    D.querySelectorAll('table').forEach(function (t, i) { var n = t.querySelectorAll('tr').length; if (n >= 3) out.push({ sel: (t.className ? 'table.' + t.className.trim().split(/\s+/)[0] : 'table') + ' tr', n: n, kind: 'table' }); });
    var cnt = {};
    D.body && D.body.querySelectorAll('*').forEach(function (e) { if (!e.className || typeof e.className !== 'string') return; var c = e.className.trim().split(/\s+/)[0]; if (!c) return; var k = e.tagName.toLowerCase() + '.' + c; cnt[k] = (cnt[k] || 0) + 1; });
    Object.keys(cnt).filter(function (k) { return cnt[k] >= 3 && cnt[k] <= 500 && !/^(a|span|i|b|li|p|td|tr|img|time)\./.test(k); }).sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, 8).forEach(function (k) { out.push({ sel: k, n: cnt[k], kind: 'repeat' }); });
    return out.slice(0, 10);
  }
  // fields suggested from the first row: children with a class, links, times, table cells
  function suggest(D, row) {
    var r = D.querySelector(row); if (!r) return [];
    if (r.tagName === 'TR') { var hdr = r.closest('table').querySelectorAll('th'), tds = r.querySelectorAll('td'); var rr = r; if (!tds.length) { var nx = r.parentNode.querySelectorAll('tr')[1]; tds = nx ? nx.querySelectorAll('td') : []; } return Array.prototype.map.call(tds, function (td, i) { return [(hdr[i] ? hdr[i].textContent.trim() : 'col' + (i + 1)).replace(/\W+/g, '_').toLowerCase() || 'col' + (i + 1), 'td:nth-child(' + (i + 1) + ')', 'text', /^[\d\s.,₼$€£%-]+$/.test(td.textContent.trim()) ? 'number' : 'none']; }); }
    var f = [], seen = {};
    r.querySelectorAll('*').forEach(function (e) {
      var tg = e.tagName.toLowerCase(), c = typeof e.className === 'string' && e.className.trim() ? e.className.trim().split(/\s+/)[0] : '', sel = c ? '.' + c : tg;
      if (seen[sel] || f.length >= 8) return;
      if (tg === 'a' && e.getAttribute('href')) { seen[sel] = 1; f.push([(c || 'link').replace(/\W+/g, '_'), sel, 'href', 'none']); if (e.textContent.trim()) f.push([(c || 'link') + '_text', sel, 'text', 'none']); return; }
      if (tg === 'time') { seen[sel] = 1; f.push(['date', sel, e.getAttribute('datetime') ? 'datetime' : 'text', 'none']); return; }
      if (!c && !/^h[1-6]$/.test(tg)) return;
      if (!e.textContent.trim() || e.children.length > 2) return;
      seen[sel] = 1; var t = e.textContent.trim();
      f.push([(c || tg).replace(/\W+/g, '_'), sel, 'text', /\d/.test(t) && /^[^A-Za-zƏəİıÖöÜüĞğŞşÇç]*\d[\d\s.,]*[^A-Za-z]*$/.test(t) ? 'number' : 'none']);
    });
    return f;
  }
  function clean(v, how) { if (v == null) return ''; v = String(v).replace(/\s+/g, ' ').trim(); if (how === 'number') { var m = v.replace(/\s/g, '').replace(/,(\d{3})/g, '$1').match(/-?\d+(?:[.,]\d+)?/); return m ? +m[0].replace(',', '.') : ''; } return v; }
  function extractDoc(D, base) {
    var rows = [];
    D.querySelectorAll(W.row).forEach(function (r) {
      if (r.tagName === 'TR' && !r.querySelector('td')) return; // header row
      rows.push(W.fields.map(function (f) {
        var e = f[1] ? r.querySelector(f[1]) : r; if (!e) return '';
        var v = f[2] === 'text' ? e.textContent : f[2] === 'class' ? e.className.replace(/star-rating\s*/, '') : e.getAttribute(f[2]);
        if (f[2] === 'href' || f[2] === 'src') v = abs(v, base);
        return clean(v, f[3]);
      }));
    });
    var nx = W.next ? D.querySelector(W.next) : null;
    return { rows: rows, next: nx ? abs(nx.getAttribute('href'), base) : null };
  }
  function run() {
    var msg = $('x5scmsg'); msg.textContent = '';
    if (!W.html) { msg.textContent = 'Fetch a page first (step 1).'; return; }
    if (!W.row) { msg.textContent = 'Choose a row selector (step 3).'; return; }
    if (!W.fields.length) { msg.textContent = 'Add at least one field.'; return; }
    var go = $('x5scgo'); go.disabled = true; go.textContent = 'Scraping…';
    var all = [], pages = 0, urls = [];
    function nextPractice(u) { return u.replace(/^.*\//, '').replace(/^(.*?)(\d+)\.html$/, function (m, b, n) { return 'practice://' + b + n + '.html'; }); }
    function one(html, url) {
      var D = doc(html), base = /^practice:/.test(url) ? url : url, R = extractDoc(D, base); pages++; urls.push(url); all = all.concat(R.rows);
      var nx = R.next && W.next && pages < W.maxp ? (/^practice:/.test(url) ? nextPractice(R.next) : R.next) : null;
      if (nx && !/^practice:/.test(nx) && new URL(nx).host !== new URL(url).host) nx = null;
      if (!nx) return finish();
      setTimeout(function () { getPage(nx).then(function (p) { one(p.html, p.url); }).catch(function (e) { msg.textContent = 'Page ' + (pages + 1) + ' failed: ' + e.message; finish(); }); }, /^practice:/.test(nx) ? 50 : W.delay * 1000);
    }
    function finish() { W.res = { head: W.fields.map(function (f) { return f[0]; }), rows: all, pages: pages, urls: urls }; go.disabled = false; go.textContent = 'Extract →'; out(); }
    one(W.html, W.pageUrl);
  }

  // ---------- render ----------
  function render() {
    var box = $('x5scwork'); if (!box) return; var h = '';
    h += '<p class="dpk">1 · SOURCE</p><div class="c4-seg" role="tablist"><button type="button" role="tab" data-scs="practice" aria-selected="' + (W.src === 'practice') + '" class="' + (W.src === 'practice' ? 'on' : '') + '">Practice site</button><button type="button" role="tab" data-scs="real" aria-selected="' + (W.src === 'real') + '" class="' + (W.src === 'real' ? 'on' : '') + '">Real web page</button></div>';
    if (W.src === 'practice') h += '<div class="s5-cards">' + PRACT.map(function (s) { return '<button type="button" class="s5-card' + (W.site === s.id ? ' on' : '') + '" data-scp="' + s.id + '"><b>' + esc(s.name) + '</b><span>' + esc(s.desc) + '</span></button>'; }).join('') + '</div>';
    else h += '<div class="s5-url"><input type="url" data-sc="url" value="' + esc(W.url) + '" aria-label="Page URL"><button type="button" class="btn" data-scfetch>Fetch page →</button></div><p class="muted">Allowed sites: ' + ALLOWED.filter(function (x) { return !/^www\./.test(x) || ALLOWED.indexOf(x.slice(4)) < 0; }).join(', ') + '. The Lab server fetches the page (no JavaScript is run) and waits ' + W.delay + ' s between pages.</p>';
    if (W.err) h += '<p class="err">' + esc(W.err) + '</p>';
    if (W.html) {
      var D = doc(W.html), C = candidates(D);
      h += '<p class="dpk">2 · PAGE · <span class="s5-url-s">' + esc(W.pageUrl) + '</span></p><div class="c4-seg" role="tablist"><button type="button" data-sct="page" class="' + (W.tab === 'page' ? 'on' : '') + '">Page</button><button type="button" data-sct="html" class="' + (W.tab === 'html' ? 'on' : '') + '">HTML</button></div>';
      h += W.tab === 'page' ? '<iframe class="s5-frame" sandbox="" referrerpolicy="no-referrer" title="Page preview" srcdoc="' + esc(W.html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<img[^>]*>/gi, '<span class="img">[img]</span>')) + '"></iframe>' : '<pre class="s5-src">' + esc(W.html.length > 60000 ? W.html.slice(0, 60000) + '\n… (' + W.html.length.toLocaleString('en-US') + ' characters)' : W.html) + '</pre>';
      h += '<p class="dpk">REPEATING ELEMENTS · click one to use it as the row</p><div class="s5-chips">' + (C.length ? C.map(function (c) { return '<button type="button" class="s5-chip' + (W.row === c.sel ? ' on' : '') + '" data-scrow="' + esc(c.sel) + '"><code>' + esc(c.sel) + '</code> × ' + c.n + '</button>'; }).join('') : '<span class="muted">None found: type a row selector below.</span>') + '</div>';
      h += '<p class="dpk">3 · FIELDS</p><div class="ml-prm"><label><span>Row selector (one per record)</span><input type="text" data-sc="row" value="' + esc(W.row) + '" placeholder="article.product"></label><button type="button" class="lnk" data-scsug>Suggest fields from the first row</button></div>';
      h += '<div class="citw"><table class="citbl s5-ft"><thead><tr><th>Column</th><th>CSS selector inside the row</th><th>Take</th><th>Clean</th><th>First row</th><th></th></tr></thead><tbody>' + W.fields.map(function (f, i) {
        var r = W.row ? D.querySelector(W.row) : null, e = r && f[1] ? r.querySelector(f[1]) : r, v = '';
        if (e) { v = f[2] === 'text' ? e.textContent : f[2] === 'class' ? e.className.replace(/star-rating\s*/, '') : e.getAttribute(f[2]); v = clean(v, f[3]); }
        return '<tr><td><input type="text" data-scf="' + i + ':0" value="' + esc(f[0]) + '"></td><td><input type="text" data-scf="' + i + ':1" value="' + esc(f[1]) + '"></td><td><select data-scf="' + i + ':2">' + ['text', 'href', 'src', 'title', 'class', 'datetime', 'alt'].map(function (x) { return '<option' + (f[2] === x ? ' selected' : '') + '>' + x + '</option>'; }).join('') + '</select></td><td><select data-scf="' + i + ':3"><option value="none"' + (f[3] === 'none' ? ' selected' : '') + '>text</option><option value="number"' + (f[3] === 'number' ? ' selected' : '') + '>number</option></select></td><td class="muted">' + esc(String(v).slice(0, 60)) + '</td><td><button type="button" class="lnk" data-scdel="' + i + '">×</button></td></tr>';
      }).join('') + '</tbody></table></div><button type="button" class="lnk" data-scadd>+ Add a field</button>';
      h += '<p class="dpk">4 · PAGES</p><div class="ml-prm"><label><span>“Next page” link selector</span><input type="text" data-sc="next" value="' + esc(W.next) + '" placeholder="li.next a (empty = this page only)"></label><label><span>At most … pages</span><input type="number" data-sc="maxp" min="1" max="' + (W.src === 'real' ? 10 : 20) + '" value="' + W.maxp + '"></label></div>';
      h += '<div class="dpfoot"><p id="x5scmsg" class="err" role="alert"></p><button id="x5scgo" type="button" class="btn" style="margin-left:auto">Extract →</button></div>';
    }
    box.innerHTML = h;
  }
  function python() {
    var real = W.src === 'real', u = real ? W.pageUrl : 'https://example.com/page-1.html';
    var L = ['import time', 'import requests', 'import pandas as pd', 'from bs4 import BeautifulSoup', 'from urllib.parse import urljoin', '', 'url = "' + u + '"', 'rows = []', 'for page in range(' + W.maxp + '):',
      '    html = requests.get(url, headers={"User-Agent": "DSA student project"}, timeout=20).text', '    soup = BeautifulSoup(html, "html.parser")', '    for r in soup.select("' + W.row + '"):'];
    W.fields.forEach(function (f) { var get = f[2] === 'text' ? '.get_text(strip=True)' : '.get("' + f[2] + '")'; L.push('        el = r.select_one("' + f[1] + '")' + (f[1] ? '' : ''), '        ' + f[0] + ' = el' + get + ' if el else None'); });
    L.push('        rows.append({' + W.fields.map(function (f) { return '"' + f[0] + '": ' + f[0]; }).join(', ') + '})');
    if (W.next) L.push('    nxt = soup.select_one("' + W.next + '")', '    if not nxt:', '        break', '    url = urljoin(url, nxt.get("href"))', '    time.sleep(1)  # be polite: wait between pages'); else L.push('    break');
    L.push('', 'df = pd.DataFrame(rows)');
    W.fields.filter(function (f) { return f[3] === 'number'; }).forEach(function (f) { L.push('df["' + f[0] + '"] = pd.to_numeric(df["' + f[0] + '"].str.replace(r"[^0-9.,-]", "", regex=True).str.replace(",", "."), errors="coerce")'); });
    L.push('df.to_csv("scraped.csv", index=False)', 'print(df.shape)', 'df.head()');
    return L.join('\n');
  }
  function out() {
    var R = W.res, o = $('x5scout'), n = R.rows.length;
    var empty = R.head.map(function (c, j) { return R.rows.filter(function (r) { return r[j] === '' || r[j] == null; }).length; });
    var h = '<div class="dl"><div class="dl-hd s5-hd"><div class="dl-hk"><p>Records</p><b>' + n + '</b></div><div class="dl-hk"><p>Columns</p><b>' + R.head.length + '</b></div><div class="dl-hk"><p>Pages</p><b>' + R.pages + '</b></div><div class="dl-hk"><p>Empty cells</p><b>' + empty.reduce(function (a, b) { return a + b; }, 0) + '</b><span>' + R.head.filter(function (c, j) { return empty[j]; }).slice(0, 3).join(', ') + '</span></div></div>';
    h += '<section class="dl-p dl-pi"><p class="dl-pt">Scraped table · first ' + Math.min(n, 50) + ' of ' + n + '</p><div class="citw s5-tw"><table class="citbl"><thead><tr><th>#</th>' + R.head.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' + R.rows.slice(0, 50).map(function (r, i) { return '<tr><td>' + (i + 1) + '</td>' + r.map(function (v) { return '<td>' + esc(String(v).slice(0, 80)) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' +
      '<div class="dup-act"><button type="button" class="btn" data-scx="open">Open as data in the Lab ↗</button><button type="button" class="btn ghostb" data-scx="csv">⬇ CSV</button><button type="button" class="btn ghostb" data-scx="py">Python code</button></div></section>';
    h += '<section class="dl-p dl-pi" id="x5scpy" hidden><p class="dl-pt">The same scraper in Python · requests + BeautifulSoup</p><pre class="s5-src">' + esc(python()) + '</pre><div class="dup-act"><button type="button" class="btn ghostb" data-scx="copy">Copy</button></div></section></div>';
    o.innerHTML = h; o.hidden = false; later(function () { o.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }
  function loadPractice(id) { W.site = id; var S = P(); W.html = S.page(1); W.pageUrl = 'practice://' + S.base + '1.html'; W.row = ''; W.fields = []; W.next = S.next; W.maxp = S.n; W.err = ''; W.res = null; $('x5scout').hidden = true; render(); }
  function fetchReal() {
    var u = W.url.trim(), host; W.err = '';
    if (u && !/^[a-z][a-z0-9+.-]*:\/\//i.test(u)) { u = 'https://' + u.replace(/^\/+/, ''); W.url = u; }
    try { host = new URL(u).host; } catch (e) { W.err = 'Not a valid URL. Write a web address such as https://books.toscrape.com'; return render(); }
    if (ALLOWED.indexOf(host) < 0) { W.err = host + ' is not on the allowed list. Practise on the allowed sites, or scrape it with Python on your computer (respect robots.txt and the site’s terms).'; return render(); }
    var b = document.querySelector('[data-scfetch]'); if (b) { b.disabled = true; b.textContent = 'Fetching…'; }
    getPage(u).then(function (p) { W.html = p.html; W.pageUrl = p.url; W.row = ''; W.fields = []; W.next = ''; W.maxp = 1; W.res = null; $('x5scout').hidden = true; render(); })
      .catch(function (e) { W.err = 'Could not fetch the page: ' + e.message; render(); });
  }

  // ---------- events ----------
  function mount() {
    window.HRS5 && HRS5.register('scbtn', function () { if (!W.html && W.src === 'practice') loadPractice(W.site); else render(); });
    var p = $('x5scpanel');
    p.addEventListener('click', function (e) {
      var b;
      if ((b = e.target.closest('[data-scs]'))) { W.src = b.getAttribute('data-scs'); W.html = ''; W.err = ''; W.res = null; $('x5scout').hidden = true; if (W.src === 'practice') loadPractice(W.site); else render(); return; }
      if ((b = e.target.closest('[data-scp]'))) return loadPractice(b.getAttribute('data-scp'));
      if (e.target.closest('[data-scfetch]')) return fetchReal();
      if ((b = e.target.closest('[data-sct]'))) { W.tab = b.getAttribute('data-sct'); render(); return; }
      if ((b = e.target.closest('[data-scrow]'))) { W.row = b.getAttribute('data-scrow'); var S = W.src === 'practice' ? P() : null; W.fields = S && S.row === W.row ? S.fields.map(function (f) { return f.slice(); }) : suggest(doc(W.html), W.row); render(); return; }
      if (e.target.closest('[data-scsug]')) { W.fields = suggest(doc(W.html), W.row); render(); return; }
      if (e.target.closest('[data-scadd]')) { W.fields.push(['field' + (W.fields.length + 1), '', 'text', 'none']); render(); return; }
      if ((b = e.target.closest('[data-scdel]'))) { W.fields.splice(+b.getAttribute('data-scdel'), 1); render(); return; }
      if (e.target.closest('#x5scgo')) return run();
    });
    p.addEventListener('change', function (e) {
      var t = e.target, k;
      if ((k = t.getAttribute('data-sc'))) { W[k] = t.type === 'number' ? +t.value : t.value; if (k === 'row') { W.fields = suggest(doc(W.html), W.row); render(); } }
      if ((k = t.getAttribute('data-scf'))) { var a = k.split(':'); W.fields[+a[0]][+a[1]] = t.value; render(); }
    });
    p.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.getAttribute('data-sc') === 'url') { W.url = e.target.value; fetchReal(); } });
    $('x5scout').addEventListener('click', function (e) {
      var b = e.target.closest('[data-scx]'); if (!b || !W.res) return; var a = b.getAttribute('data-scx'), nm = (W.src === 'practice' ? 'scraped_' + W.site : 'scraped_' + new URL(W.pageUrl).host.replace(/\W+/g, '_')), csv = HRS5.csvOf(W.res.head, W.res.rows);
      if (a === 'csv') HRS5.download(nm + '.csv', csv, 'text/csv');
      if (a === 'open') { HRS5.openTable(nm + '.csv', csv); b.textContent = '✓ Opened as a new data tab'; }
      if (a === 'py') { var s = $('x5scpy'); s.hidden = !s.hidden; }
      if (a === 'copy') { try { navigator.clipboard.writeText(python()); b.textContent = '✓ Copied'; } catch (x) { b.textContent = 'Select and copy'; } }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
