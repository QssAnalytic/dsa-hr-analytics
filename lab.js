(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, attrs, text) { var e = document.createElement(tag); if (attrs) for (var k in attrs) { if (k === "class") e.className = attrs[k]; else e.setAttribute(k, attrs[k]); } if (text != null) e.textContent = text; return e; }
  var SITE = window.HRSite, CDN = !!window.LAB_CDN, BASE = CDN ? "https://cdn.jsdelivr.net/pyodide/v0.27.7/full/" : new URL("py/", location.href).href, MAN = null;
  // Python's archives (.zip/.whl) are stored on the site as base64 text parts; this shim serves them to Pyodide.
  function b64bytes(str) { var bin = atob(str), n = bin.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i); return u; }
  function installShim() {
    if (CDN || window.__pyShim) return Promise.resolve(); window.__pyShim = true; var real = window.fetch.bind(window);
    return real(BASE + "manifest.json").then(function (r) { return r.json(); }).then(function (m) { MAN = m;
      window.fetch = function (input, init) { var url = typeof input === "string" ? input : input && input.url || String(input);
        if (url.indexOf(BASE) === 0) { var name = decodeURIComponent(url.slice(BASE.length).split("?")[0]), ent = MAN[name];
          if (ent) return Promise.all(ent.parts.map(function (p) { return real(BASE + p).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status + " for " + p); return r.text(); }); }))
            .then(function (txt) { return new Response(b64bytes(txt.join("")), { status: 200, headers: { "Content-Type": name.slice(-4) === ".zip" ? "application/zip" : "application/octet-stream" } }); }); }
        return real(input, init); }; }); }
  // ---------- R engine (webR: R compiled to WebAssembly, runs in the browser like Pyodide) ----------
  var RBASE = window.R_BASE || (CDN ? "https://webr.r-wasm.org/v0.6.1/" : new URL("r/", location.href).href);
  var rw = null, rLoading = null, rStale = true, rq = Promise.resolve();
  function langOf() { return active && active.lang === "r" ? "r" : "py"; }
  function startR() {
    if (rw) return Promise.resolve(rw);
    if (rLoading) return rLoading;
    status("Loading R… (first time can take 10–40 s)", "busy");
    rLoading = import(RBASE + "webr.mjs").then(function (m) { var w = new m.WebR({ baseUrl: RBASE, interactive: false }); return w.init().then(function () { return w; }); })
      .then(function (w) { rw = w; return loadRData(); })
      .then(function () { if (langOf() === "r") { status("R ready · df loaded", "ok"); $("py-start").hidden = true; } return rw; })
      .catch(function (e) { rLoading = null; if (langOf() === "r") status("R could not start: " + (e && e.message || e), "bad"); throw e; });
    return rLoading;
  }
  function loadRData() {
    if (!rw) return Promise.resolve();
    rw.FS.writeFile("/home/web_user/data.csv", new TextEncoder().encode(SITE.csv()));
    return rw.evalRVoid('df <- read.csv("/home/web_user/data.csv", stringsAsFactors = FALSE, check.names = FALSE)').then(function () {
      rStale = false; if (langOf() === "r") $("pymsg").textContent = "df = " + SITE.info().name + " (R data.frame)"; });
  }
  function bmp64(b) { var c = document.createElement("canvas"); c.width = b.width; c.height = b.height; c.getContext("2d").drawImage(b, 0, 0); return c.toDataURL("image/png").split(",")[1]; }
  function runR(code) {
    return startR().then(function () { var p = rq.then(function () {
      return (rStale ? loadRData() : Promise.resolve()).then(function () { return new rw.Shelter(); }).then(function (sh) {
        return sh.captureR(code, { withAutoprint: true, captureStreams: true, captureConditions: false, captureGraphics: { width: 900, height: 520 } })
          .then(function (cap) { var out = [], txt = "";
            cap.output.forEach(function (o) { if (o.type === "stdout" || o.type === "stderr") txt += o.data + "\n"; });
            if (txt) out.push({ t: "text", v: txt.slice(-20000) });
            (cap.images || []).forEach(function (b) { out.push({ t: "img", v: bmp64(b) }); });
            return out; }, function (e) { return [{ t: "err", v: String(e && e.message || e).slice(0, 6000) }]; })
          .then(function (out) { sh.purge(); return out; }); }); });
      rq = p.catch(function () {}); return p; });
  }
  var py = null, pyLoading = null, queue = Promise.resolve(), cells = [], tabs = [], active = null, tabSeq = 1, nextId = 1, dataStale = true;

  // ---------- Python engine ----------
  var RUNNER = [
    "import ast, io, sys, json, base64, traceback",
    "import matplotlib",
    "matplotlib.use('Agg')",
    "import matplotlib.pyplot as plt",
    "NS = {'__name__': '__main__'}",
    "def _lab_run(code):",
    "    out = []",
    "    buf = io.StringIO()",
    "    o, e = sys.stdout, sys.stderr",
    "    sys.stdout = sys.stderr = buf",
    "    val = None",
    "    err = None",
    "    try:",
    "        tree = ast.parse(code)",
    "        last = None",
    "        if tree.body and isinstance(tree.body[-1], ast.Expr):",
    "            last = ast.Expression(tree.body.pop().value)",
    "        exec(compile(tree, '<cell>', 'exec'), NS)",
    "        if last is not None:",
    "            val = eval(compile(last, '<cell>', 'eval'), NS)",
    "    except BaseException:",
    "        err = traceback.format_exc(limit=3)",
    "    finally:",
    "        sys.stdout, sys.stderr = o, e",
    "    t = buf.getvalue()",
    "    if t: out.append({'t': 'text', 'v': t[-20000:]})",
    "    if val is not None:",
    "        mod = type(val).__module__ or ''",
    "        if mod.startswith('pandas') and (hasattr(val, 'to_html') or hasattr(val, 'to_frame')):",
    "            import pandas as pd",
    "            v = val.to_frame() if hasattr(val, 'to_frame') and not hasattr(val, 'columns') else val",
    "            out.append({'t': 'html', 'v': v.to_html(max_rows=30, max_cols=25, border=0), 'plain': v.to_string(max_rows=30, max_cols=12)[:3000]})",
    "        else:",
    "            out.append({'t': 'text', 'v': repr(val)[:20000]})",
    "    for n in plt.get_fignums():",
    "        f = plt.figure(n)",
    "        b = io.BytesIO()",
    "        f.savefig(b, format='png', dpi=96, bbox_inches='tight')",
    "        out.append({'t': 'img', 'v': base64.b64encode(b.getvalue()).decode()})",
    "    plt.close('all')",
    "    if err: out.append({'t': 'err', 'v': err[-6000:]})",
    "    return json.dumps(out)"
  ].join("\n");

  function status(t, state) { var s = $("pystat"); s.className = "pystat " + (state || ""); s.lastChild.textContent = t; }
  function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = function () { rej(new Error("Could not load " + src)); }; document.head.appendChild(s); }); }
  function startPython() {
    if (py) return Promise.resolve(py);
    if (pyLoading) return pyLoading;
    $("py-start").disabled = true; status("Loading Python… (first time can take 20–60 s)", "busy");
    var step = function (t) { status(t, "busy"); };
    var guard = setTimeout(function () { if (!py) status("Still loading after 90 s…", "busy"); }, 90000);
    pyLoading = installShim().then(function () { return loadScript(BASE + "pyodide.js"); }).then(function () { step("Starting Python (engine)…"); return window.loadPyodide({ indexURL: BASE, stdout: function () {}, stderr: function (t) { $("pymsg").textContent = String(t).slice(0, 200); } }); })
      .then(function (p) { status("Loading pandas, NumPy, matplotlib…", "busy"); return p.loadPackage(["numpy", "pandas", "matplotlib"]).then(function () { return p; }); })
      .then(function (p) { return p.runPythonAsync(RUNNER).then(function () { py = p; return loadData(); }); })
      .then(function () { clearTimeout(guard); if (langOf() === "py") { status("Python ready · df loaded", "ok"); $("py-start").hidden = true; } $("py-runall").disabled = false; return py; })
      .catch(function (e) { clearTimeout(guard); pyLoading = null; $("py-start").disabled = false; status("Python could not start: " + (e && e.message || e), "bad"); throw e; });
    return pyLoading;
  }
  function loadData() {
    if (!py) return Promise.resolve();
    py.FS.writeFile("/data.csv", SITE.csv());
    return py.runPythonAsync("import pandas as pd\nNS['pd'] = pd\nNS['df'] = pd.read_csv('/data.csv')\nNS['df'].shape").then(function (shape) {
      dataStale = false; var s = shape.toJs ? shape.toJs() : shape; if (shape.destroy) shape.destroy();
      $("pymsg").textContent = "df = " + SITE.info().name + " (" + s[0] + " rows × " + s[1] + " columns)"; });
  }
  SITE.onData(function () { rStale = true; dataStale = true; if (py) enqueue(function () { return loadData().then(function () { if (langOf() === "py") status("Python ready · df reloaded", "ok"); }); }); if (rw) rq = rq.then(function () { return loadRData(); }).catch(function () {}); });

  function enqueue(fn) { var p = queue.then(fn, fn); queue = p.catch(function () {}); return p; }
  function runCode(code) {
    if (langOf() === "r") return runR(code);
    return startPython().then(function () { return enqueue(function () {
      return (dataStale ? loadData() : Promise.resolve())
        .then(function () { return py.loadPackagesFromImports(code).catch(function () {}); })
        .then(function () { var f = py.globals.get("_lab_run"); var r = f(code); f.destroy(); return JSON.parse(r); }); }); });
  }

  // ---------- keep the notebook tabs in this browser (like Google Sheets: a refresh keeps the work) ----------
  var LKEY = "dsa-lab-notebook-v1", saveT = null;
  function persist() { clearTimeout(saveT); saveT = setTimeout(function () {
    var o = { tabs: tabs.map(function (x) { return { name: x.name, lang: x.lang || "py", cells: x.cells.map(function (c) { return { code: c.code, out: c.out, n: c.n }; }) }; }), active: tabs.indexOf(active) };
    try { localStorage.setItem(LKEY, JSON.stringify(o)); }
    catch (e) { try { o.tabs.forEach(function (x) { x.cells.forEach(function (c) { c.out = []; }); }); localStorage.setItem(LKEY, JSON.stringify(o)); } catch (e2) { /* storage full or off */ } } }, 400); }
  function restore() {
    var o = null; try { o = JSON.parse(localStorage.getItem(LKEY) || "null"); } catch (e) { o = null; }
    if (!o || !o.tabs || !o.tabs.length) return false;
    o.tabs.forEach(function (x) { var tb = { id: tabSeq++, name: x.name, lang: x.lang === "r" ? "r" : "py", cells: (x.cells || []).map(function (c) { return { id: nextId++, code: c.code || "", out: c.out || [], n: c.n || null }; }) }; if (!tb.cells.length) tb.cells.push({ id: nextId++, code: "", out: [], n: null }); tabs.push(tb); });
    switchTab(tabs[Math.min(Math.max(0, o.active || 0), tabs.length - 1)]); return true;
  }

  // ---------- notebook UI ----------
  function newTab(name, codes, lang) { var t = { id: tabSeq++, name: name || "Notebook " + tabSeq, lang: lang === "r" ? "r" : "py", cells: [] }; tabs.push(t); switchTab(t);
    (codes && codes.length ? codes : [""]).forEach(function (c) { addCell(c); }); drawTabs(); return t; }
  function switchTab(t) { active = t; cells = t.cells; drawTabs(); drawCells(); showLang(); }
  // v2 Lab: each tab is Python or R; the switch changes the active tab's language (its cells stay)
  function showLang() {
    var r = langOf() === "r", a = $("lang-py"), b = $("lang-r");
    if (a) { a.setAttribute("aria-pressed", r ? "false" : "true"); b.setAttribute("aria-pressed", r ? "true" : "false"); }
    var ready = r ? !!rw : !!py; $("py-start").hidden = ready; $("py-start").disabled = false; $("py-start").textContent = r ? "Start R ▶" : "Start Python ▶";
    $("py-runall").disabled = false; $("py-dl").textContent = r ? "Download .R ↓" : "Download .ipynb ↓";
    status(r ? (rw ? "R ready · df loaded" : "R not started") : (py ? "Python ready · df loaded" : "Python not started"), (r ? rw : py) ? "ok" : "");
    var k = document.querySelector("#lab .kick"); if (k) k.textContent = r ? "R + CLAUDE IN CHROME" : "PYTHON + CLAUDE IN CHROME";
    document.querySelectorAll("#cellsbox .lct").forEach(function (t) { t.setAttribute("aria-label", (r ? "R" : "Python") + " code"); });
  }
  function setLang(l) { if (!active) return; active.lang = l; persist(); drawTabs(); showLang(); if (l === "r") startR().catch(function () {}); else startPython().catch(function () {}); }
  function closeTab(t) { var i = tabs.indexOf(t); if (i < 0) return; tabs.splice(i, 1); if (!tabs.length) { newTab("Notebook 1", ["# df holds the data from the Data workspace\ndf.head()"]); return; } if (active === t) switchTab(tabs[Math.max(0, i - 1)]); else drawTabs(); }
  function drawTabs() { persist(); var bar = $("labtabs"); if (!bar) return; bar.textContent = "";
    tabs.forEach(function (t) { var w = el("div", { class: "ltb" + (t === active ? " on" : ""), role: "tab", "aria-selected": t === active ? "true" : "false" });
      var b = el("button", { type: "button", class: "ltn", title: t.name + (t.lang === "r" ? " · R" : " · Python") }, (t.lang === "r" ? "Ⓡ " : "🐍 ") + t.name); b.addEventListener("click", function () { switchTab(t); });
      var x = el("button", { type: "button", class: "ltx", "aria-label": "Close tab " + t.name }, "×"); x.addEventListener("click", function () { closeTab(t); });
      w.appendChild(b); w.appendChild(x); bar.appendChild(w); });
    var add = el("button", { type: "button", class: "ltadd", "aria-label": "New tab" }, "+ New tab"); add.addEventListener("click", function () { newTab("Notebook " + tabSeq, [""], langOf()); }); bar.appendChild(add); }
  function cellById(id) { for (var i = 0; i < cells.length; i++) if (cells[i].id === id) return i; return -1; }
  function addCell(code, at) {
    var c = { id: nextId++, code: code || "", out: [], n: null };
    if (at == null || at >= cells.length) cells.push(c); else cells.splice(Math.max(0, at), 0, c);
    drawCells(); return c;
  }
  function autosize(t) { t.style.height = "auto"; t.style.height = Math.min(600, t.scrollHeight + 2) + "px"; }
  var execCount = 0;
  function runCell(c) {
    var i = cellById(c.id); if (i < 0) return Promise.reject(new Error("cell missing"));
    c.running = true; drawOne(c);
    return runCode(c.code).then(function (out) { c.out = out; c.n = ++execCount; c.running = false; drawOne(c); return out; },
      function (e) { c.running = false; c.out = [{ t: "err", v: String(e && e.message || e) }]; drawOne(c); return c.out; });
  }
  function drawCells() { persist(); var box = $("cellsbox"); box.textContent = ""; cells.forEach(function (c) { box.appendChild(cellNode(c)); }); }
  function drawOne(c) { persist(); var old = document.querySelector("[data-cell='" + c.id + "']"); if (old) old.replaceWith(cellNode(c)); }
  function cellNode(c) {
    var i = cellById(c.id), w = el("div", { class: "lc" + (c.running ? " run" : ""), "data-cell": String(c.id) });
    var hd = el("div", { class: "lch" }); hd.appendChild(el("span", { class: "lcn" }, "[" + (c.running ? "*" : c.n || " ") + "]  cell " + (i + 1)));
    var acts = el("span", { class: "lca" });
    var rb = el("button", { type: "button", class: "lcb run", "aria-label": "Run cell " + (i + 1) }, "▶ Run"); rb.addEventListener("click", function () { runCell(c); });
    var ab = el("button", { type: "button", class: "lcb", "aria-label": "Add cell below" }, "+ below"); ab.addEventListener("click", function () { var n = addCell("", cellById(c.id) + 1); focusCell(n); });
    var db = el("button", { type: "button", class: "lcb", "aria-label": "Delete cell " + (i + 1) }, "Delete"); db.addEventListener("click", function () { cells.splice(cellById(c.id), 1); drawCells(); });
    acts.appendChild(rb); acts.appendChild(ab); acts.appendChild(db); hd.appendChild(acts); w.appendChild(hd);
    var ta = el("textarea", { class: "lct", spellcheck: "false", "aria-label": "Code, cell " + (i + 1) }); ta.value = c.code;
    ta.addEventListener("input", function () { c.code = ta.value; autosize(ta); persist(); });
    ta.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.shiftKey) { e.preventDefault(); runCell(c).then(function () { var j = cellById(c.id); if (j === cells.length - 1) focusCell(addCell("", j + 1)); else focusCell(cells[j + 1]); }); }
      else if (e.key === "Tab") { e.preventDefault(); var s = ta.selectionStart; ta.value = ta.value.slice(0, s) + "    " + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = s + 4; c.code = ta.value; } });
    w.appendChild(ta); setTimeout(function () { autosize(ta); }, 0);
    if (c.out.length) { var o = el("div", { class: "lco" });
      c.out.forEach(function (x) {
        if (x.t === "text") o.appendChild(el("pre", null, x.v));
        else if (x.t === "err") o.appendChild(el("pre", { class: "lerr" }, x.v));
        else if (x.t === "img") { var im = el("img", { alt: "Figure output of cell " + (i + 1) }); im.src = "data:image/png;base64," + x.v; o.appendChild(im); }
        else if (x.t === "html") { var d = el("div", { class: "ltab" }); d.innerHTML = x.v; d.querySelectorAll("script,iframe,object,embed,link,style").forEach(function (n) { n.remove(); }); o.appendChild(d); } });
      w.appendChild(o); }
    return w;
  }
  function focusCell(c) { var n = document.querySelector("[data-cell='" + c.id + "'] textarea"); if (n) n.focus(); }
  function summary(out) { return out.map(function (x) { return x.t === "img" ? "[figure displayed]" : x.t === "html" ? x.plain : x.t === "err" ? "ERROR:\n" + x.v : x.v; }).join("\n").slice(0, 4000) || "(no output)"; }

  $("py-start").addEventListener("click", function () { (langOf() === "r" ? startR() : startPython()).catch(function () {}); });
  if ($("lang-py")) { $("lang-py").addEventListener("click", function () { setLang("py"); }); $("lang-r").addEventListener("click", function () { setLang("r"); }); }
  $("py-add").addEventListener("click", function () { focusCell(addCell("")); });
  $("py-runall").addEventListener("click", function () { cells.reduce(function (p, c) { return p.then(function () { return runCell(c); }); }, Promise.resolve()); });
  $("py-dl").addEventListener("click", function () {
    if (langOf() === "r") { // an R tab: one .R script (cells separated by '# %%'), df read from the CSV
      var rs = "# Lab · " + SITE.info().name + "\n# Put the CSV next to this script (RStudio / Posit Cloud / Colab R runtime), then run.\ndf <- read.csv(\"" + SITE.info().name.replace(/["\\]/g, "_") + "\", stringsAsFactors = FALSE)\n\n" +
        cells.map(function (c, k) { return "# %% cell " + (k + 1) + "\n" + c.code; }).join("\n\n") + "\n";
      var rn = "Lab_" + SITE.nbName() + ".R";
      (window.claude && window.claude.use ? window.claude.use("downloads") : Promise.resolve(null)).then(function (d) {
        var blob = new Blob([rs], { type: "text/plain" });
        if (!d) { var u = URL.createObjectURL(blob), a = document.createElement("a"); a.href = u; a.download = rn; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); $("pymsg").textContent = "Downloaded " + rn + "."; return; }
        return d.save({ filename: rn, data: blob }).then(function () { $("pymsg").textContent = "Saved " + rn + "."; });
      }).catch(function (e) { $("pymsg").textContent = e && e.code === "declined" ? "Download cancelled." : "Download failed."; });
      return;
    }
    var nb = { nbformat: 4, nbformat_minor: 5, metadata: { kernelspec: { name: "python3", display_name: "Python 3" } },
      cells: [{ cell_type: "markdown", id: "m0", metadata: {}, source: ["# Lab · " + SITE.info().name + "\n", "Upload the CSV to Colab or load it from your Drive, then run the cells."] },
        { cell_type: "code", id: "c0", metadata: {}, execution_count: null, outputs: [], source: ["import pandas as pd\n", "df = pd.read_csv(\"" + SITE.info().name.replace(/["\\]/g, "_") + "\")  # change the path if needed"] }]
        .concat(cells.map(function (c, k) { return { cell_type: "code", id: "c" + (k + 1), metadata: {}, execution_count: null, outputs: [], source: c.code.split("\n").map(function (l, j, a) { return j < a.length - 1 ? l + "\n" : l; }) }; })) };
    var name = "Lab_" + SITE.nbName() + ".ipynb", data = JSON.stringify(nb, null, 1);
    (window.claude && window.claude.use ? window.claude.use("downloads") : Promise.resolve(null)).then(function (d) {
      if (!d) { var u = URL.createObjectURL(new Blob([data], { type: "application/json" })), a = document.createElement("a"); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000); $("pymsg").textContent = "Downloaded " + name + "."; return; }
      return d.save({ filename: name, data: new Blob([data], { type: "application/json" }) }).then(function () { $("pymsg").textContent = "Saved " + name + "."; });
    }).catch(function (e) { $("pymsg").textContent = e && e.code === "declined" ? "Download cancelled." : "Download failed."; });
  });
  if (!restore()) newTab("Notebook 1", ["# df holds the data from the Data workspace\ndf.head()"]);

  // ---------- Claude ----------
  var turns = [], ctl = null, sampleP = null;
  var RULES = [
    "You are the teaching assistant inside the Data Science Academy website (Statistics and Machine Learning class).",
    "The page has: (1) a Data workspace with descriptive analytics (numerical metrics, categorical frequencies), (2) a Data quality part (missing values, outliers), (3) this Lab: a Python notebook running in the browser with Pyodide.",
    "Each Lab tab is Python or R (the context says which tab is active). In an R tab write R (webR: base R with stats and graphics; df is a data.frame; no CRAN installs), in a Python tab write Python.",
    "In the Lab, a pandas DataFrame named df already holds the current data. Available libraries: pandas, numpy, scipy, statsmodels, scikit-learn, xgboost, matplotlib. NOT available: seaborn, tensorflow, pytorch, pip installs, internet access. For deep learning, tell the user to use the site's Open in Colab button.",
    "Use your tools: write code into notebook cells and run them (add_cell / edit_cell / run_cell), read the output, fix errors yourself, then explain the result briefly. Prefer one focused cell per step. Use plt for charts. Never reload df from a file path other than what the tools say.",
    "When the user asks for descriptive statistics, frequencies or data-quality views on the site itself, use the site_* tools.",
    "Answer in the user's language (English or Azerbaijani). Keep answers short and concrete; name the cell numbers you created. Plain text, no markdown headings."
  ].join("\n");
  function ctx() { var I = SITE.info(); return "Current data: " + I.name + (I.sample ? " (HR sample)" : " (uploaded)") + ", " + I.rows + " rows. Columns: " + I.columns.join(", ").slice(0, 6000) +
    "\nSite state: " + JSON.stringify(I.site) + "\nLab tabs: " + tabs.map(function (t) { return (t === active ? "*" : "") + t.name; }).join(", ") + " (* = active; cell tools act on the active tab; active tab language: " + (langOf() === "r" ? "R" : "Python") + ")\nNotebook: " + (cells.length ? cells.map(function (c, k) { return "cell " + (k + 1) + (c.n ? " (ran)" : " (not run)") + ": " + c.code.slice(0, 300).replace(/\n/g, "⏎"); }).join(" | ").slice(0, 6000) : "empty") +
    "\nPython: " + (py ? "ready" : "not started yet (it starts automatically when you run a cell)"); }
  function idx(n) { var i = Math.round(Number(n)) - 1; if (!(i >= 0 && i < cells.length)) throw new Error("There is no cell " + n + ". The notebook has " + cells.length + " cells."); return i; }
  function note(t) { var n = $("aistat"); if (n) n.textContent = t; }
  var TOOLS = [
    { name: "add_cell", description: "Add a Python code cell to the Lab notebook (at the end, or after cell `after`) and run it unless run=false. Returns the cell number and its output text (tables as text, '[figure displayed]' for charts, errors with traceback).",
      inputSchema: { type: "object", properties: { code: { type: "string" }, run: { type: "boolean" }, after: { type: "integer", description: "1-based cell number to insert after" } }, required: ["code"] },
      execute: function (a) { var at = a.after != null ? Math.round(Number(a.after)) : null; var c = addCell(String(a.code || ""), at); var n = cellById(c.id) + 1; note("Claude added cell " + n + (a.run === false ? "" : " and is running it…"));
        document.querySelector("[data-cell='" + c.id + "']").scrollIntoView({ behavior: "smooth", block: "nearest" });
        if (a.run === false) return { cell: n }; return runCell(c).then(function (o) { return { cell: cellById(c.id) + 1, output: summary(o) }; }); } },
    { name: "edit_cell", description: "Replace the code of an existing cell (1-based number) and run it unless run=false. Returns the output text.",
      inputSchema: { type: "object", properties: { cell: { type: "integer" }, code: { type: "string" }, run: { type: "boolean" } }, required: ["cell", "code"] },
      execute: function (a) { var c = cells[idx(a.cell)]; c.code = String(a.code || ""); c.out = []; drawOne(c); note("Claude edited cell " + a.cell);
        if (a.run === false) return { cell: a.cell }; return runCell(c).then(function (o) { return { cell: a.cell, output: summary(o) }; }); } },
    { name: "run_cell", description: "Run an existing cell (1-based) and return its output text.", inputSchema: { type: "object", properties: { cell: { type: "integer" } }, required: ["cell"] },
      execute: function (a) { var c = cells[idx(a.cell)]; note("Claude is running cell " + a.cell + "…"); return runCell(c).then(function (o) { return { cell: a.cell, output: summary(o) }; }); } },
    { name: "delete_cell", description: "Delete a cell (1-based). Later cells move up by one.", inputSchema: { type: "object", properties: { cell: { type: "integer" } }, required: ["cell"] },
      execute: function (a) { cells.splice(idx(a.cell), 1); drawCells(); return { deleted: a.cell, cells_now: cells.length }; } },
    { name: "site_descriptive", description: "Operate the site's Descriptive analytics (Numerical): select features and metrics and press Apply. Metrics: count, missing, min, max, mean, median, mode, std, var, q1, q3, iqr, range, skew, kurt; percentiles as numbers. Returns the result table.",
      inputSchema: { type: "object", properties: { features: { type: "array", items: { type: "string" } }, metrics: { type: "array", items: { type: "string" } }, percentiles: { type: "array", items: { type: "number" } } }, required: ["features", "metrics"] },
      execute: function (a) { note("Claude is setting the site’s descriptive analytics…"); var r = SITE.descriptive(a.features, a.metrics, (a.percentiles || []).map(Number).filter(function (p) { return p > 0 && p < 100; })); $("descout").scrollIntoView({ behavior: "smooth", block: "start" }); return r; } },
    { name: "site_frequencies", description: "Operate the site's Categorical frequencies: select categorical features and a chart type (bar, pie or donut) and show them.",
      inputSchema: { type: "object", properties: { features: { type: "array", items: { type: "string" } }, chart: { type: "string", enum: ["bar", "pie", "donut"] } }, required: ["features"] },
      execute: function (a) { note("Claude is showing frequencies on the site…"); return SITE.frequencies(a.features, a.chart); } },
    { name: "site_quality", description: "Show the site's Data quality part with either missing values or outliers (IQR and z-score per feature).", inputSchema: { type: "object", properties: { view: { type: "string", enum: ["missing", "outliers"] } }, required: ["view"] },
      execute: function (a) { return SITE.quality(a.view); } }
  ];
  function bubble(role, text) { var b = el("div", { class: "msg " + role }); b.appendChild(el("p", null, text)); $("aimsgs").appendChild(b); b.scrollIntoView({ block: "end" }); return b; }
  function busy(on) { $("aisend").disabled = on; $("aistop").hidden = !on; $("aiin").disabled = on; }
  function copyFor(e) { var c = e && e.code;
    return c === "no_claude" ? "The Claude assistant is not connected on this site yet." : c === "not_granted" ? "Claude is not allowed for this page. Allow it when claude.ai asks, then try again." :
      c === "rate_limited" ? "Too many requests or your usage limit was reached. Please wait and try again." :
      c === "sampling_disabled" ? "Claude is not available for this account." : c === "tools_unavailable" ? "This view cannot let Claude use the page’s tools." :
      c === "session_expired" ? "Please sign in to claude.ai again." : c === "refused" ? "Claude declined this request. Try asking differently." :
      c === "prompt_too_large" ? "The conversation is too long. Click New chat." : "Something went wrong (" + (c || "error") + "). Try again."; }
  function send(text) {
    text = String(text || "").trim(); if (!text || ctl) return;
    var sug = document.querySelector(".aisug"); if (sug) sug.remove();
    bubble("user", text); turns.push({ role: "user", content: text });
    while (JSON.stringify(turns).length > 60000 && turns.length > 2) turns.splice(0, 2);
    var b = bubble("ai", "Thinking…"), p = b.firstChild; busy(true); note("");
    ctl = new AbortController();
    (sampleP || (sampleP = window.claude && window.claude.use ? window.claude.use("sample") : Promise.resolve(null))).then(function (S) {
      if (!S) throw { code: "no_claude" };
      var input = [{ role: "user", content: RULES + "\n\n" + ctx() + "\n\nThe conversation follows." }].concat(turns);
      return S(input, { cache: false, signal: ctl.signal, tools: TOOLS, onText: function (u) { p.textContent = u.text; b.scrollIntoView({ block: "end" }); } });
    }).then(function (r) { p.textContent = r.text; turns.push({ role: "assistant", content: r.text }); if (r.truncated) note("The answer was cut short."); else note(""); })
      .catch(function (e) { if (e && e.text) p.textContent = e.text; else if (e && e.code === "cancelled") p.textContent = "(stopped)"; else p.textContent = copyFor(e);
        if (e && e.text) turns.push({ role: "assistant", content: e.text }); else turns.pop(); note(e && e.code === "cancelled" ? "Stopped." : ""); })
      .then(function () { ctl = null; busy(false); $("aiin").focus(); });
  }
  document.querySelectorAll(".sug.cp").forEach(function (b) { b.addEventListener("click", function () {
    (navigator.clipboard ? navigator.clipboard.writeText(b.textContent) : Promise.reject()).then(function () { $("cpmsg").textContent = "Copied. Paste it into the Claude side panel."; }, function () { $("cpmsg").textContent = "Select the text and copy it."; }); }); });
  // The Lab opens over the page (like Show full data) from any session, and Close returns to the same place and session.
  var labEl = $("lab"); if (labEl && labEl.parentNode !== document.body) document.body.appendChild(labEl);
  var keepHash = location.hash === "#lab" ? "" : location.hash, lastY = 0, labOn = false;
  document.addEventListener("click", function () { if (!labOn) lastY = window.scrollY; }, true);
  function openLab() { if (labOn) return; labOn = true; document.body.classList.add("labmode"); if (labEl) labEl.scrollTop = 0; var c = $("labback"); if (c) setTimeout(function () { c.focus(); }, 50); }
  function closeLab() { if (!labOn) return; labOn = false; document.body.classList.remove("labmode"); window.scrollTo(0, lastY); }
  function labMode() {
    if (location.hash === "#lab") { try { history.replaceState(null, "", keepHash || location.pathname + location.search); } catch (e) {} openLab(); }
    else keepHash = location.hash;
  }
  window.addEventListener("hashchange", labMode); labMode();
  $("labback").addEventListener("click", closeLab);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && labOn && !e.target.closest("textarea")) closeLab(); });
  window.HRLab = { open: function () { openLab(); }, close: function () { closeLab(); }, addTab: function (name, codes, lang) { var t = newTab(name, codes, lang); openLab(); (lang === "r" ? startR() : startPython()).catch(function () {}); return t; }, run: function (code) { return runCode(code); }, put: function (path, text) { return startPython().then(function () { return enqueue(function () { py.FS.writeFile(path, text); }); }); }, cells: function () { return cells; }, tools: TOOLS, ctx: ctx };
})();
