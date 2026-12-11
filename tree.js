// Tree viewer for the Statistics Lab: draws a fitted C&R Tree (binary) or CHAID (multi-way) model, SPSS style.
(function () {
  'use strict';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function num(v) {
    if (v == null || isNaN(v)) return '–';
    var a = Math.abs(v);
    if (a >= 1000) return Math.round(v).toLocaleString('en-US');
    if (a >= 100) return (Math.round(v * 10) / 10).toString();
    if (a >= 1) return (Math.round(v * 100) / 100).toString();
    return (Math.round(v * 1000) / 1000).toString();
  }
  function cut(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  // ---------- build a common structure: { n, v (mean | class shares), split, kids: [{ cond, node }] } ----------
  function fromCart(P, T) {
    var reg = P.task === 'reg';
    function walk(k) {
      var nd = T.nodes[k];
      if (nd.leaf) return { n: nd.n, v: reg ? nd.v[0] : nd.v.slice() };
      var L = walk(nd.l), R = walk(nd.r), c = P.cols[nd.f], n = L.n + R.n, v;
      if (reg) v = (L.v * L.n + R.v * R.n) / n; else v = L.v.map(function (x, q) { return (x * L.n + R.v[q] * R.n) / n; });
      var cl, cr, split;
      if (c.kind === 'cat') { split = c.src; cl = '≠ ' + c.level; cr = '= ' + c.level; }
      else { var t = nd.thr * c.sd + c.mean; split = c.src; cl = '≤ ' + num(t); cr = '> ' + num(t); }
      return { n: n, v: v, split: split, kids: [{ cond: cl, node: L }, { cond: cr, node: R }] };
    }
    return walk(0);
  }
  function fromChaid(P, T) {
    var reg = P.task === 'reg';
    function cond(pr, keys) {
      if (!pr.ord) return keys.map(String).join(', ');
      var b = keys.map(Number).sort(function (x, y) { return x - y; }), lo = b[0], hi = b[b.length - 1], c = pr.cuts, last = c.length;
      if (lo === 0 && hi === last) return 'all';
      if (lo === 0) return '≤ ' + num(c[hi]);
      if (hi === last) return '> ' + num(c[lo - 1]);
      return num(c[lo - 1]) + ' – ' + num(c[hi]);
    }
    function walk(k) {
      var nd = T.nodes[k], v = reg ? nd.v : nd.v.slice();
      if (nd.leaf) return { n: nd.n, v: v };
      var groups = nd.kids.map(function () { return []; });
      Object.keys(nd.map).forEach(function (key) { groups[nd.map[key]].push(nd.pr.ord ? +key : key); });
      return { n: nd.n, v: v, split: nd.pr.name, p: nd.p, kids: nd.kids.map(function (kid, q) { return { cond: cond(nd.pr, groups[q]), node: walk(kid) }; }) };
    }
    return walk(0);
  }

  // ---------- layout + SVG ----------
  var BW = 176, GX = 22, LV = 150;
  function draw(B) {
    var P = B.P, T = B.m.tree, root = B.m.kind === 'chaid' ? fromChaid(P, T) : fromCart(P, T);
    var reg = P.task === 'reg', K = reg ? 0 : P.classes.length, pos = P.pos == null ? 0 : P.pos, N = root.n, id = 0, nodes = [], maxD = 0;
    var BH = reg ? 78 : 54 + 22 * Math.min(K, 3);
    function size(nd, d) { nd.id = id++; nd.d = d; maxD = Math.max(maxD, d); if (!nd.kids) return (nd.w = 1); var w = 0; nd.kids.forEach(function (k) { w += size(k.node, d + 1); }); return (nd.w = w); }
    size(root, 0);
    function place(nd, x0) { var unit = BW + GX; nd.x = x0 + nd.w * unit / 2; nd.y = 20 + nd.d * (BH + LV); nodes.push(nd); if (nd.kids) { var x = x0; nd.kids.forEach(function (k) { place(k.node, x); x += k.node.w * unit; }); } }
    place(root, 10);
    var W = root.w * (BW + GX) + 20, H = 40 + (maxD + 1) * BH + maxD * LV;
    var s = ['<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" font-family="Inter,Arial,sans-serif">'];
    // edges first
    nodes.forEach(function (nd) {
      if (!nd.kids) return;
      var x1 = nd.x, y1 = nd.y + BH, ym = y1 + 46;
      s.push('<rect x="' + (x1 - 86) + '" y="' + (y1 + 10) + '" width="172" height="26" rx="13" fill="#2E2E38"/><text x="' + x1 + '" y="' + (y1 + 28) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#fff">' + esc(cut(nd.split, 22)) + '</text>');
      nd.kids.forEach(function (k) {
        var c = k.node, x2 = c.x, y2 = c.y;
        s.push('<path d="M' + x1 + ',' + (y1 + 36) + ' V' + ym + ' H' + x2 + ' V' + y2 + '" fill="none" stroke="#9A9AA6" stroke-width="1.6"/>');
        s.push('<rect x="' + (x2 - 82) + '" y="' + (ym + 14) + '" width="164" height="26" rx="5" fill="#FFE600"/><text x="' + x2 + '" y="' + (ym + 32) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#1A1A24">' + esc(cut(k.cond, 24)) + '</text>');
      });
    });
    nodes.forEach(function (nd) {
      var x = nd.x - BW / 2, y = nd.y, leaf = !nd.kids;
      s.push('<rect x="' + x + '" y="' + y + '" width="' + BW + '" height="' + BH + '" rx="6" fill="#fff" stroke="' + (leaf ? '#2E2E38' : '#C4C4CD') + '" stroke-width="' + (leaf ? 2 : 1.4) + '"/>');
      s.push('<rect x="' + x + '" y="' + y + '" width="' + BW + '" height="22" rx="6" fill="' + (leaf ? '#2E2E38' : '#EDEDF2') + '"/><rect x="' + x + '" y="' + (y + 14) + '" width="' + BW + '" height="8" fill="' + (leaf ? '#2E2E38' : '#EDEDF2') + '"/>');
      s.push('<text x="' + (x + 8) + '" y="' + (y + 15) + '" font-size="12" font-weight="700" fill="' + (leaf ? '#fff' : '#2E2E38') + '">Node ' + nd.id + (leaf ? ' · leaf' : '') + '</text>');
      s.push('<text x="' + (x + BW - 8) + '" y="' + (y + 15) + '" text-anchor="end" font-size="12" fill="' + (leaf ? '#fff' : '#747480') + '">n = ' + nd.n.toLocaleString('en-US') + ' · ' + (100 * nd.n / N).toFixed(1) + '%</text>');
      if (reg) {
        s.push('<text x="' + (x + 8) + '" y="' + (y + 46) + '" font-size="12" fill="#747480">Mean</text><text x="' + (x + BW - 8) + '" y="' + (y + 50) + '" text-anchor="end" font-size="22" font-weight="800" fill="#1A1A24">' + num(nd.v) + '</text>');
        var mn = B._rng[0], mx = B._rng[1], fr = mx > mn ? (nd.v - mn) / (mx - mn) : 0.5;
        s.push('<rect x="' + (x + 8) + '" y="' + (y + 60) + '" width="' + (BW - 16) + '" height="7" rx="3" fill="#EDEDF2"/><rect x="' + (x + 8) + '" y="' + (y + 60) + '" width="' + ((BW - 16) * Math.max(0.02, fr)).toFixed(1) + '" height="7" rx="3" fill="#2E2E38"/>');
      } else {
        var order = P.classes.map(function (c, q) { return q; });
        if (K > 3) order = order.sort(function (a, b) { return nd.v[b] - nd.v[a]; }).slice(0, 3);
        else if (K === 2) order = [pos, 1 - pos];
        var best = 0; nd.v.forEach(function (v, q) { if (v > nd.v[best]) best = q; });
        order.forEach(function (q, r) {
          var yy = y + 40 + r * 22, isP = q === pos, sh = nd.v[q];
          s.push('<text x="' + (x + 8) + '" y="' + yy + '" font-size="13" font-weight="' + (q === best ? 700 : 400) + '" fill="#2E2E38">' + esc(cut(P.classes[q], 11)) + '</text>');
          s.push('<rect x="' + (x + 74) + '" y="' + (yy - 10) + '" width="40" height="10" rx="2" fill="#EDEDF2"/><rect x="' + (x + 74) + '" y="' + (yy - 10) + '" width="' + (40 * sh).toFixed(1) + '" height="10" rx="2" fill="' + (isP ? '#188CE5' : '#9A9AA6') + '"/>');
          s.push('<text x="' + (x + BW - 8) + '" y="' + yy + '" text-anchor="end" font-size="13" font-weight="' + (q === best ? 700 : 400) + '" fill="#2E2E38">' + (100 * sh).toFixed(1) + '%</text>');
        });
        s.push('<text x="' + (x + 8) + '" y="' + (y + BH - 9) + '" font-size="12" fill="#747480">Prediction: <tspan font-weight="700" fill="#1A1A24">' + esc(cut(P.classes[best], 14)) + '</tspan></text>');
      }
    });
    s.push('</svg>');
    var leaves = nodes.filter(function (n) { return !n.kids; }).length;
    return { svg: s.join(''), rootX: root.x, W: W, H: H, nodes: nodes.length, leaves: leaves, depth: maxD };
  }

  // ---------- modal ----------
  var M, zoom = 1, cur;
  function modal() {
    if (M) return M;
    M = document.createElement('div'); M.className = 'trm'; M.hidden = true; M.setAttribute('role', 'dialog'); M.setAttribute('aria-modal', 'true');
    M.innerHTML = '<div class="trbar"><div><p class="dpk">MODEL TREE</p><p class="trt" id="trtitle"></p></div><p class="trc" id="trinfo"></p>' +
      '<div class="trz"><button type="button" class="btn sm" data-z="-">−</button><button type="button" class="btn sm" data-z="fit">Fit</button><button type="button" class="btn sm" data-z="+">+</button><button type="button" class="btn sm" data-z="svg">SVG ↓</button></div>' +
      '<button type="button" class="fmx" data-z="x" aria-label="Close tree">✕</button></div><div class="trwrap"><div class="trin" id="trin"></div></div>';
    document.body.appendChild(M);
    M.addEventListener('click', function (e) {
      var b = e.target.closest('[data-z]'); if (!b) return; var z = b.getAttribute('data-z');
      if (z === 'x') return close();
      if (z === '+') setZoom(zoom * 1.25); if (z === '-') setZoom(zoom / 1.25); if (z === 'fit') fit();
      if (z === 'svg') { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([cur.svg], { type: 'image/svg+xml' })); a.download = 'tree.svg'; a.click(); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && M && !M.hidden) close(); });
    return M;
  }
  function setZoom(z) { zoom = Math.max(0.15, Math.min(3, z)); var s = document.querySelector('#trin svg'); if (s) { s.style.width = (cur.W * zoom) + 'px'; s.style.height = (cur.H * zoom) + 'px'; } }
  function fit() { var w = M.querySelector('.trwrap'); setZoom(Math.min(1.2, (w.clientWidth - 40) / cur.W, Math.max(0.3, (w.clientHeight - 40) / cur.H))); }
  function readable() { var w = M.querySelector('.trwrap'); setZoom(Math.max(0.7, Math.min(1, (w.clientWidth - 40) / cur.W))); w.scrollTop = 0; w.scrollLeft = Math.max(0, (cur.rootX * zoom + 20) - w.clientWidth / 2); }
  function close() { M.hidden = true; document.body.style.overflow = ''; }
  function open(B) {
    if (!B || !B.m || !B.m.tree) return;
    if (B.P.task === 'reg' && !B._rng) { var t = B.P.tr.map(function (i) { return B.P.y[i]; }); B._rng = [Math.min.apply(null, t), Math.max.apply(null, t)]; }
    modal(); cur = draw(B);
    document.getElementById('trtitle').textContent = B.name + ' · target: ' + B.target;
    document.getElementById('trinfo').textContent = cur.nodes + ' nodes · ' + cur.leaves + ' leaves · depth ' + cur.depth + ' · Training rows';
    document.getElementById('trin').innerHTML = cur.svg;
    M.hidden = false; document.body.style.overflow = 'hidden'; readable();
  }
  function has(B) { return !!(B && B.m && B.m.tree && !B.m.tree.hist); }
  window.TreeView = { open: open, has: has };
})();
