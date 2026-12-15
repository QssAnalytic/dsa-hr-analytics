/* DSA Assistant · agent core. Free, open-source models only:
 *  - "browser": open-weight models (Qwen, Llama, Hermes) run on the user's own GPU with WebLLM (Apache-2.0). No server, no key, no cost.
 *  - "ollama":  any OpenAI-compatible server you run yourself with open models (Ollama, llama.cpp, vLLM). Also free.
 * The model works in a loop: it answers with one JSON tool call, the page runs the tool, the result goes back, until it answers the user. */
(function () {
  if (window.DSAAgent) return;

  var MODELS = [
    { id: "Qwen2.5-7B-Instruct-q4f16_1-MLC", name: "Qwen 2.5 · 7B (best, ~5 GB GPU)", gb: 5.1 },
    { id: "Qwen3-4B-q4f16_1-MLC", name: "Qwen 3 · 4B (balanced, ~3.4 GB)", gb: 3.4, qwen3: true },
    { id: "Hermes-3-Llama-3.1-8B-q4f16_1-MLC", name: "Hermes 3 Llama 3.1 · 8B (~4.9 GB)", gb: 4.9 },
    { id: "Qwen2.5-3B-Instruct-q4f16_1-MLC", name: "Qwen 2.5 · 3B (light, ~2.5 GB)", gb: 2.5 },
    { id: "Llama-3.2-3B-Instruct-q4f16_1-MLC", name: "Llama 3.2 · 3B (light, ~2.3 GB)", gb: 2.3 }
  ];
  var DEFAULT_MODEL = "Qwen3-4B-q4f16_1-MLC";

  // ---- engines --------------------------------------------------------------------------------------
  // loadWebLLM() returns a promise of an engine created by the host (the Lab uses a web worker; the extension a bundled import).
  function browserEngine(o) {
    var eng = null, cur = null, loading = null, grammarBroken = false;
    function ensure(model, onProgress) {
      if (eng && cur === model) return Promise.resolve(eng);
      if (loading && cur === model) return loading;
      cur = model;
      loading = (eng ? eng.reload(model, { context_window_size: 8192 }).then(function () { return eng; })
        : o.create(model, function (p) { if (onProgress) onProgress(p); })).then(function (e) { eng = e; loading = null; return e; }, function (e) { loading = null; cur = null; throw e; });
      return loading;
    }
    return {
      kind: "browser",
      ready: function () { return !!eng; },
      supported: function () { return !!navigator.gpu; },
      chat: function (msgs, opt) {
        var m = MODELS.filter(function (x) { return x.id === opt.model; })[0] || {};
        return ensure(opt.model, opt.onProgress).then(function (e) {
          // WebLLM 0.2.89 needs an explicit schema for json_object (without one its grammar engine fails to start).
          var req = { messages: msgs, temperature: 0.2, max_tokens: 900 };
          if (!grammarBroken && opt.schema) req.response_format = { type: "json_object", schema: opt.schema };
          if (m.qwen3) req.extra_body = { enable_thinking: false };
          return e.chat.completions.create(req).catch(function (err) {
            if (!req.response_format || !/Grammar|xgrammar|schema/i.test(String(err && (err.name + err.message)))) throw err;
            grammarBroken = true; delete req.response_format;      // fall back to prompt-only JSON on this computer
            return e.chat.completions.create(req);
          });
        }).then(function (r) { return r.choices[0].message.content || ""; });
      },
      stop: function () { if (eng && eng.interruptGenerate) try { eng.interruptGenerate(); } catch (e) {} }
    };
  }
  function serverEngine(o) {
    var ctl = null;
    return {
      kind: "server", ready: function () { return true; }, supported: function () { return true; },
      chat: function (msgs, opt) {
        ctl = new AbortController();
        var base = String(opt.url || "http://localhost:11434/v1").replace(/\/+$/, "");
        return fetch(base + "/chat/completions", { method: "POST", signal: ctl.signal, headers: Object.assign({ "Content-Type": "application/json" }, opt.key ? { Authorization: "Bearer " + opt.key } : {}),
          body: JSON.stringify({ model: opt.serverModel || "qwen2.5:7b", messages: msgs, temperature: 0.2, max_tokens: 900, response_format: { type: "json_object" }, stream: false }) })
          .then(function (r) { if (!r.ok) return r.text().then(function (t) { throw new Error("Server " + r.status + ": " + t.slice(0, 200)); }); return r.json(); })
          .then(function (d) { return d.choices[0].message.content || ""; });
      },
      stop: function () { if (ctl) ctl.abort(); }
    };
  }

  // ---- prompt -------------------------------------------------------------------------------------
  function sig(t) {
    var p = t.params || {}, a = Object.keys(p).map(function (k) { return k + (p[k].opt ? "?" : "") + ": " + p[k].type; });
    return "- " + t.name + "(" + a.join(", ") + ") — " + t.description;
  }
  function systemPrompt(o) {
    return [
      "You are DSA Assistant, the AI agent of Data Science Academy (DSA). You operate " + o.where + " for the user, like a careful human assistant clicking and typing for them.",
      "Each reply is ONE JSON object and nothing else:",
      '{"say": "short note for the user (optional)", "tool": "tool_name", "args": {...}}',
      'When the work is done, or you need something from the user, reply: {"say": "your answer to the user", "tool": null}',
      "Tools:",
      o.tools.map(sig).join("\n"),
      "Rules:",
      "- Use exactly the tool names and argument names above. One tool per reply. Then wait for its RESULT.",
      "- Never invent numbers or results: only report what RESULTs show. If a tool fails, read the error and try another way (often: look again).",
      "- refs like [12] come from the latest look; after the page changes, look again before using refs.",
      "- Finish in as few steps as possible. Final answers: short, concrete, with the key numbers and what they mean for the user.",
      "- Reply in the user's language (Azerbaijani or English).",
      o.guide || ""
    ].join("\n");
  }

  function parse(txt) {
    txt = String(txt || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    var m = txt.match(/\{[\s\S]*\}/);
    if (m) { try { var j = JSON.parse(m[0]); if (j && typeof j === "object") return j; } catch (e) {} }
    return { say: txt, tool: null };
  }
  function short(v, max) {
    var s; try { s = typeof v === "string" ? v : JSON.stringify(v); } catch (e) { s = String(v); }
    max = max || 2200; return s.length > max ? s.slice(0, max) + " …(cut)" : s;
  }
  function trimHistory(h, budget) {
    var size = function () { return h.reduce(function (n, m) { return n + m.content.length; }, 0); };
    while (h.length > 2 && size() > budget) h.splice(0, 2);
    return h;
  }

  /* run one user request.
     o: { engine, settings, tools, where, guide, context(): string, history: [{role, content}], text, onStep(ev), signal{stopped}, maxSteps } */
  function run(o) {
    var tools = {}; o.tools.forEach(function (t) { tools[t.name] = t; });
    var sys = systemPrompt(o), steps = 0, max = o.maxSteps || 14, work = [], lastCall = "", repeats = 0;
    // the reply shape, with the tool name limited to the real tools (or null for the final answer)
    var schema = JSON.stringify({ type: "object", additionalProperties: false, required: ["say", "tool", "args"], properties: {
      say: { type: "string" }, tool: { anyOf: [{ type: "string", enum: o.tools.map(function (t) { return t.name; }) }, { type: "null" }] },
      args: { type: "object", additionalProperties: true } } });
    var settings = Object.assign({}, o.settings, { schema: schema });
    var ctx = o.context ? o.context() : "";
    work.push({ role: "user", content: (ctx ? "CONTEXT:\n" + ctx + "\n\n" : "") + "USER: " + o.text });
    function msgs() { return [{ role: "system", content: sys }].concat(trimHistory(o.history.slice(), 7000), trimWork()); }
    function trimWork() {  // keep the request, and the latest steps, inside the small context window
      var w = work.slice(); while (w.length > 3 && w.reduce(function (n, m) { return n + m.content.length; }, 0) > 13000) w.splice(1, 2);
      return w;
    }
    function step() {
      if (o.signal && o.signal.stopped) return Promise.resolve({ text: "(stopped)", stopped: true });
      if (steps++ >= max) return Promise.resolve({ text: "I stopped after " + max + " steps. Tell me how to continue." });
      o.onStep({ type: "thinking", step: steps });
      return o.engine.chat(msgs(), settings).then(function (raw) {
        if (o.signal && o.signal.stopped) return { text: "(stopped)", stopped: true };
        var j = parse(raw), name = j.tool || j.name || (j.action && j.action.tool) || null, args = j.args || j.arguments || j.parameters || {};
        if (typeof args === "string") { try { args = JSON.parse(args); } catch (e) { args = {}; } }
        work.push({ role: "assistant", content: JSON.stringify({ say: j.say || "", tool: name, args: args }) });
        if (!name || name === "null" || name === "none" || name === "final" || name === "answer") return { text: String(j.say || j.answer || j.text || raw || "").trim() || "Done." };
        var t = tools[name];
        if (!t) { work.push({ role: "user", content: "RESULT: error: there is no tool " + JSON.stringify(name) + ". Tools: " + Object.keys(tools).join(", ") }); return step(); }
        var key = name + JSON.stringify(args); repeats = key === lastCall ? repeats + 1 : 0; lastCall = key;
        if (repeats >= 2) { work.push({ role: "user", content: "RESULT: you already did exactly this twice. Do something different or answer the user." }); return step(); }
        if (j.say) o.onStep({ type: "say", text: j.say });
        o.onStep({ type: "tool", name: name, args: args, label: t.label ? t.label(args) : name });
        return Promise.resolve().then(function () { return t.execute(args); }).then(function (res) {
          o.onStep({ type: "result", name: name, ok: true });
          work.push({ role: "user", content: "RESULT of " + name + ": " + short(res) });
        }, function (err) {
          o.onStep({ type: "result", name: name, ok: false, error: String(err && err.message || err) });
          work.push({ role: "user", content: "RESULT of " + name + ": error: " + short(String(err && err.message || err), 600) });
        }).then(step);
      });
    }
    return step();
  }

  window.DSAAgent = { MODELS: MODELS, DEFAULT_MODEL: DEFAULT_MODEL, browserEngine: browserEngine, serverEngine: serverEngine, run: run, parse: parse, systemPrompt: systemPrompt };
})();
