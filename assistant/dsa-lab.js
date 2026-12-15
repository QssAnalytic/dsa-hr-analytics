/* DSA Assistant inside the Statistics Lab (dsa.az/statisticslab).
 * Loads after the Lab's own scripts. Gives the open-source model the Lab's own functions (HRSite, HRLab) plus
 * look / click / fill / choose / read for every other button and panel on the page. */
(function () {
  var BASE = new URL("assistant/", document.baseURI).href;
  function $(id) { return document.getElementById(id); }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function settle() { return sleep(450); }   // let the page draw after a click
  var SKIP = "#dsa-assistant-host";
  var labTool = function (n) { return (window.HRLab && HRLab.tools || []).filter(function (t) { return t.name === n; })[0]; };

  var TOOLS = [
    { name: "data_info", params: {}, description: "Current data set: name, rows, columns with types and missing counts, first 5 rows, and what is shown on the site now.", label: function () { return "Reading the data set"; },
      execute: function () { var I = HRSite.info(), T = HRSite.table(); I.first_rows = T.rows.slice(0, 5).map(function (r) { var o = {}; T.head.forEach(function (h, i) { o[h] = r[i]; }); return o; }); return I; } },
    { name: "open_session", params: { n: { type: "integer" } }, description: "Open a class session tab (1–6). 1: data, descriptive analytics, data quality. 2: confidence interval, diagnostic analytics (correlations, feature report), duplicates, data quality, encoding & scaling. 3: machine learning (build a model, evaluate).",
      label: function (a) { return "Opening Session " + a.n; },
      execute: function (a) { var b = document.querySelector(".stab[data-s='" + Math.round(a.n) + "']"); if (!b) throw new Error("No session " + a.n); window.scrollTo(0, 0); b.click(); return settle().then(function () { return { opened: "Session " + a.n, note: "call look to see its buttons" }; }); } },
    { name: "site_descriptive", params: { features: { type: "string[]" }, metrics: { type: "string[]" }, percentiles: { type: "number[]", opt: true } },
      description: "Session 1 Descriptive analytics for numerical features. metrics from: count, missing, min, max, mean, median, mode, std, var, q1, q3, iqr, range, skew, kurt. Returns the table.",
      label: function (a) { return "Descriptive analytics: " + (a.features || []).join(", "); },
      execute: function (a) { var b = document.querySelector(".stab[data-s='1']"); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); return labTool("site_descriptive").execute(a); } },
    { name: "site_frequencies", params: { features: { type: "string[]" }, chart: { type: "bar|pie|donut", opt: true } }, description: "Session 1 frequencies (counts and %) of categorical features, with a chart.",
      label: function (a) { return "Frequencies: " + (a.features || []).join(", "); },
      execute: function (a) { var b = document.querySelector(".stab[data-s='1']"); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); var r = labTool("site_frequencies").execute(a); return settle().then(function () { r.table = DSADom.act({ op: "read", ref: "catout", max: 1500 }).text; return r; }); } },
    { name: "site_quality", params: { view: { type: "missing|outliers" } }, description: "Show the Data quality view (missing values or outliers per feature) and return its text.",
      label: function (a) { return "Data quality: " + a.view; },
      execute: function (a) { var b = document.querySelector(".stab[data-s='1']"); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); labTool("site_quality").execute(a); return settle().then(function () { return DSADom.act({ op: "read", ref: "dqbody", max: 2200 }); }); } },
    { name: "python", params: { code: { type: "string" } }, description: "Add a cell to the Python Lab notebook and run it. df is the current data (pandas). pandas, numpy, scipy, statsmodels, sklearn, matplotlib (plt) are available; no seaborn, no internet. print() what you need. Returns the output.",
      label: function () { return "Running Python in the Lab"; },
      execute: function (a) { if (window.HRLab) HRLab.open(); return labTool("add_cell").execute({ code: a.code }); } },
    { name: "edit_cell", params: { cell: { type: "integer" }, code: { type: "string" } }, description: "Fix the code of notebook cell number `cell` and run it again.", label: function (a) { return "Fixing cell " + a.cell; },
      execute: function (a) { return labTool("edit_cell").execute(a); } },
    { name: "open_lab", params: {}, description: "Show the Python Lab notebook.", label: function () { return "Opening the Python Lab"; }, execute: function () { HRLab.open(); return { open: true }; } },
    { name: "close_lab", params: {}, description: "Close the Python Lab and return to the page.", label: function () { return "Closing the Lab"; }, execute: function () { HRLab.close(); return { closed: true }; } },
    { name: "look", params: { within: { type: "string", opt: true }, filter: { type: "string", opt: true } },
      description: "List the buttons, fields, tabs and options visible now, with refs like [7]. within: a panel id (e.g. \"cipanel\") to list only that part; filter: a word to search for.",
      label: function (a) { return "Looking at the page" + (a.within ? " (" + a.within + ")" : ""); },
      execute: function (a) { var s = DSADom.snapshot({ within: a.within, filter: a.filter, skip: SKIP, max: 70 }); if (a.within && !s.items.length && !$(a.within)) throw new Error("No panel with id " + a.within); return DSADom.format(s) || "(nothing visible)"; } },
    { name: "click", params: { ref: { type: "string" } }, description: "Click a button, link, tab or option by its ref or its element id.", label: function (a) { return "Clicking " + lbl(a.ref); },
      execute: function (a) { var r = DSADom.act({ op: "click", ref: a.ref }); return settle().then(function () { return r; }); } },
    { name: "fill", params: { ref: { type: "string" }, value: { type: "string" } }, description: "Type into a field, pick an option in a select (by its text), or set a checkbox (true/false).", label: function (a) { return "Setting " + lbl(a.ref) + " = " + a.value; },
      execute: function (a) { var r = DSADom.act({ op: "fill", ref: a.ref, value: a.value }); return settle().then(function () { return r; }); } },
    { name: "choose", params: { within: { type: "string" }, values: { type: "string[]" } }, description: "In a checkbox list (a panel id or ref, e.g. \"cilist\", \"dglist\"), tick exactly these options and untick the others. values [\"*\"] ticks all.",
      label: function (a) { return "Selecting " + (a.values || []).join(", "); },
      execute: function (a) { var r = DSADom.act({ op: "choose", ref: a.within, values: a.values, only: true }); return settle().then(function () { return r; }); } },
    { name: "read", params: { ref: { type: "string", opt: true } }, description: "Read the text (and tables) of an element by ref or id, e.g. an output box: descout, catout, ciout, dgout, dupout, dqout2, prout, mbout, evout. Without ref: the visible page.",
      label: function (a) { return "Reading " + (a.ref ? lbl(a.ref) : "the page"); },
      execute: function (a) { return DSADom.act({ op: "read", ref: a.ref, max: 3000 }); } },
    { name: "wait", params: { seconds: { type: "number" } }, description: "Wait for slow work (model training, Python start) before reading results. Max 20.", label: function (a) { return "Waiting " + a.seconds + " s"; },
      execute: function (a) { return sleep(Math.min(20, Math.max(1, Number(a.seconds) || 2)) * 1000).then(function () { return { waited: a.seconds }; }); } }
  ];
  function lbl(ref) { try { var el = document.querySelector("[data-dsa-ref='" + ref + "']") || $(ref); return el ? "“" + (DSADom.labelOf(el) || ref).slice(0, 40) + "”" : ref; } catch (e) { return ref; } }

  var GUIDE = [
    "THE PAGE: DSA Statistics Lab (Statistics & Machine Learning class). Current data set is loaded (HR Analytics sample unless the student uploaded one).",
    "Fast paths: data_info for columns; site_descriptive / site_frequencies / site_quality for Session 1 analyses; python for any statistic, test, regression or chart that is not a button on the site.",
    "Session 2 panels (open_session 2 first, then click the button by id): Confidence interval #cibtn → choose within \"cilist\", fill #cilevel, click #cigo, read \"ciout\". Diagnostic analytics #dgbtn → fill #dgtarget (target), choose within \"dglist\", click #dg-report (feature report) or #dg-matrix (correlation matrix), read \"dgout\". Duplicates #dupbtn → click #dupgo, read \"dupout\". Data quality #dq2btn → read \"dqout2\". Encoding & scaling #prbtn → look within \"prpanel\".",
    "Session 3 machine learning: open_session 3, click #mbbtn (Build a model) and follow its steps with look/click/fill; Evaluate #evbtn; read \"mbout\" / \"evout\". Training can take seconds: wait, then read.",
    "Uploading a file needs the student (file picker): ask them to click “+ Add data”. To show the result on screen, leave the panel open.",
    "When you report numbers, say what they mean in plain words for a student."
  ].join("\n");

  function context() {
    try { var I = HRSite.info(); var act = document.querySelector(".stab[aria-pressed='true'] b");
      return "Data: " + I.name + ", " + I.rows + " rows. Numerical: " + I.numerical.join(", ").slice(0, 900) + ". Categorical: " + I.categorical.join(", ").slice(0, 700) +
        ". Open now: " + (act ? act.textContent : "?") + (document.body.classList.contains("labmode") ? " + Python Lab" : ""); } catch (e) { return ""; }
  }
  function createWebLLM(model, onProgress) {
    return import(BASE + "web-llm.js").then(function (W) {
      var worker = new Worker(BASE + "dsa-llm-worker.js", { type: "module" });
      return W.CreateWebWorkerMLCEngine(worker, model, { initProgressCallback: onProgress }, { context_window_size: 8192 });
    });
  }
  window.DSALab = { tools: TOOLS, guide: GUIDE, context: context };
  function start() {
    if (!window.DSAChat || !window.HRSite) return setTimeout(start, 300);
    var az = (document.documentElement.lang || "").indexOf("az") === 0;
    window.DSAAssistant = DSAChat.mount({
      mode: "float", logo: BASE + "dsa-icon.png", title: "DSA Assistant", where: "the DSA Statistics Lab website", guide: GUIDE, tools: TOOLS, context: context,
      createWebLLM: createWebLLM, storageKey: "dsa-assistant-lab", maxSteps: 14,
      helloTitle: az ? "Salam! Mən DSA Assistant-am." : "Hi! I'm DSA Assistant.",
      hello: az ? "Nə etmək lazım olduğunu yazın — analizi bu səhifədə sizin üçün özüm aparım: düymələri basım, panelləri açım, Python-da hesablayım və nəticəni izah edim."
        : "Tell me what analysis you need and I will do it on this page for you — pressing the buttons, opening the panels, running Python and explaining the results.",
      placeholder: az ? "Məs.: Attrition-a ən çox nə təsir edir?" : "e.g. What drives Attrition? Run the analysis.",
      suggestions: az ? ["Age və MonthlyIncome üçün təsviri statistika göstər", "Attrition-a nə təsir edir? Diaqnostik analiz et", "MonthlyIncome üçün 95% etibar intervalı", "Departamentlərə görə gəliri müqayisə et (ANOVA)"]
        : ["Descriptive statistics for Age and MonthlyIncome", "What drives Attrition? Run diagnostic analytics", "95% confidence interval for MonthlyIncome", "Compare income across departments (ANOVA)"]
    });
  }
  start();
})();
