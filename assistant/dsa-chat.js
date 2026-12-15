/* DSA Assistant · chat panel. Floating DSA button + chat (mode "float"), or a full-height panel (mode "full", the extension side panel).
 * Lives in a shadow root so the host page's styles never leak in. Needs dsa-agent.js. */
(function () {
  if (window.DSAChat) return;
  var A = function () { return window.DSAAgent; };
  var CSS = [
    ":host{all:initial}",
    "*{box-sizing:border-box;font-family:Poppins,Inter,system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif}",
    ".fab{position:fixed;right:22px;bottom:22px;width:60px;height:60px;border-radius:18px;border:0;background:#fff;box-shadow:0 6px 24px rgba(26,26,36,.22),0 0 0 1px rgba(26,26,36,.06);cursor:pointer;z-index:2147483000;display:grid;place-items:center;transition:transform .15s,box-shadow .15s;padding:0}",
    ".fab:hover{transform:translateY(-2px);box-shadow:0 10px 30px rgba(26,26,36,.28)}.fab img{width:40px;height:40px}",
    ".fab .tip{position:absolute;right:70px;white-space:nowrap;background:#1A1A24;color:#fff;font-size:12px;padding:6px 10px;border-radius:8px;opacity:0;pointer-events:none;transition:opacity .15s}.fab:hover .tip{opacity:1}",
    ".panel{position:fixed;right:22px;bottom:94px;width:410px;max-width:calc(100vw - 24px);height:min(640px,calc(100vh - 120px));background:#fff;border-radius:18px;box-shadow:0 18px 60px rgba(26,26,36,.28),0 0 0 1px rgba(26,26,36,.08);z-index:2147483001;display:flex;flex-direction:column;overflow:hidden;color:#2E2E38;font-size:14px}",
    ".panel.full{position:static;width:100%;max-width:none;height:100vh;border-radius:0;box-shadow:none}",
    ".panel[hidden]{display:none}",
    "header{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid #EDEDF2}",
    "header img{width:30px;height:30px}header .t{flex:1;min-width:0}header b{display:block;font-size:15px;font-weight:700;color:#1A1A24}",
    "header small{display:flex;align-items:center;gap:6px;color:#747480;font-size:11.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
    ".dot{width:7px;height:7px;border-radius:50%;background:#C4C4CD;flex:none}.dot.on{background:#47C0A9}.dot.busy{background:#FBC807}",
    ".ib{border:0;background:transparent;width:32px;height:32px;border-radius:9px;cursor:pointer;color:#5A5A66;font-size:17px;display:grid;place-items:center}.ib:hover{background:#F2F2F6;color:#1A1A24}",
    ".msgs{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;background:#FAFAFC}",
    ".m{max-width:92%;padding:9px 12px;border-radius:14px;line-height:1.5;white-space:pre-wrap;word-wrap:break-word}",
    ".m.u{align-self:flex-end;background:#1A1A24;color:#fff;border-bottom-right-radius:4px}",
    ".m.a{align-self:flex-start;background:#fff;border:1px solid #EDEDF2;border-bottom-left-radius:4px}",
    ".m.a code{background:#F2F2F6;padding:1px 5px;border-radius:5px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12.5px}",
    ".steps{display:flex;flex-direction:column;gap:4px;margin:0 0 6px}.steps:empty{display:none}",
    ".st{font-size:12px;color:#5A5A66;display:flex;gap:6px;align-items:flex-start}.st i{font-style:normal;flex:none;width:14px;text-align:center}.st.bad{color:#C8102E}.st.say{color:#2E2E38;font-style:italic}",
    ".think{display:inline-flex;gap:4px;padding:4px 0}.think span{width:6px;height:6px;border-radius:50%;background:#C4C4CD;animation:b 1s infinite}.think span:nth-child(2){animation-delay:.15s}.think span:nth-child(3){animation-delay:.3s}",
    "@keyframes b{0%,80%,100%{opacity:.3;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}",
    ".hello{background:#fff;border:1px solid #EDEDF2;border-radius:14px;padding:14px}.hello b{font-size:15px;color:#1A1A24}.hello p{margin:6px 0 10px;color:#5A5A66;line-height:1.5;font-size:13px}",
    ".sugs{display:flex;flex-wrap:wrap;gap:6px}.sug{border:1px solid #E2E2EA;background:#fff;border-radius:999px;padding:6px 11px;font-size:12.5px;cursor:pointer;color:#2E2E38;text-align:left}.sug:hover{border-color:#47C0A9;background:#F1FBF8}",
    ".load{padding:10px 14px;border-top:1px solid #EDEDF2;font-size:12px;color:#5A5A66}.load[hidden]{display:none}.bar{height:6px;background:#EDEDF2;border-radius:6px;overflow:hidden;margin-top:6px}.bar div{height:100%;width:0;background:linear-gradient(90deg,#47C0A9,#FBC807,#E21059);transition:width .3s}",
    "form{display:flex;gap:8px;padding:10px 12px 12px;border-top:1px solid #EDEDF2;background:#fff}",
    "textarea{flex:1;resize:none;border:1px solid #DEDEE6;border-radius:12px;padding:10px 12px;font-size:14px;line-height:1.4;max-height:140px;min-height:44px;outline:none;color:#1A1A24}textarea:focus{border-color:#47C0A9;box-shadow:0 0 0 3px rgba(71,192,169,.18)}",
    ".send{border:0;border-radius:12px;background:#1A1A24;color:#fff;font-weight:600;padding:0 16px;cursor:pointer;font-size:14px}.send:disabled{opacity:.4;cursor:default}.send.stop{background:#E21059}",
    ".set{position:absolute;inset:57px 0 0 0;background:#fff;padding:16px;overflow:auto;z-index:2}.set[hidden]{display:none}",
    ".set h3{margin:0 0 4px;font-size:15px;color:#1A1A24}.set p{margin:4px 0 12px;font-size:12.5px;color:#5A5A66;line-height:1.5}",
    ".set label{display:block;font-size:12.5px;font-weight:600;margin:12px 0 4px;color:#2E2E38}.set select,.set input[type=text],.set input[type=password]{width:100%;border:1px solid #DEDEE6;border-radius:10px;padding:8px 10px;font-size:13px}",
    ".opt{display:flex;gap:10px;align-items:flex-start;border:1px solid #E2E2EA;border-radius:12px;padding:10px 12px;margin:8px 0;cursor:pointer;font-weight:400!important}.opt input{margin-top:3px}.opt b{display:block;font-size:13px}.opt span{font-size:12px;color:#5A5A66;font-weight:400}",
    ".srv[hidden],.brw[hidden]{display:none}.ok{margin-top:14px;border:0;background:#1A1A24;color:#fff;border-radius:10px;padding:9px 16px;font-weight:600;cursor:pointer}",
    ".foot{font-size:11px;color:#9A9AA6;text-align:center;padding:0 0 8px;background:#fff}",
    "@media (max-width:520px){.panel:not(.full){right:8px;left:8px;width:auto;bottom:86px;height:calc(100vh - 110px)}.fab{right:14px;bottom:14px}}"
  ].join("\n");

  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { if (k === "text") e.textContent = attrs[k]; else if (k.slice(0, 2) === "on") e.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? "" : attrs[k]); });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function richText(el, t) {  // **bold**, `code`, keeps line breaks; never HTML from the model
    el.textContent = ""; String(t).split(/(\*\*[^*]+\*\*|`[^`]+`)/g).forEach(function (p) {
      if (/^\*\*[^*]+\*\*$/.test(p)) el.appendChild(h("b", { text: p.slice(2, -2) }));
      else if (/^`[^`]+`$/.test(p)) el.appendChild(h("code", { text: p.slice(1, -1) }));
      else if (p) el.appendChild(document.createTextNode(p.replace(/^#+\s*/gm, "")));
    });
  }
  function store(key) {
    return { get: function (d) { try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
      set: function (v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} } };
  }

  /* o: { mode, logo, title, subtitle, where, guide, tools, context, suggestions, createWebLLM(model, onProgress), storageKey, hello, before(text) } */
  function mount(o) {
    var S = store(o.storageKey || "dsa-assistant"), cfg = Object.assign({ engine: "browser", model: A().DEFAULT_MODEL, url: "http://localhost:11434/v1", serverModel: "qwen2.5:7b", key: "", agreed: false }, S.get({}));
    var engines = { browser: A().browserEngine({ create: o.createWebLLM }), server: A().serverEngine({}) };
    var history = [], running = null;

    var host = h("div", { id: "dsa-assistant-host" }); (o.parent || document.body).appendChild(host);
    var root = host.attachShadow({ mode: "open" }); root.appendChild(h("style", { text: CSS }));
    var full = o.mode === "full";

    var stat = h("span", { text: "" }), dot = h("i", { class: "dot" });
    var msgs = h("div", { class: "msgs", role: "log", "aria-live": "polite" });
    var ta = h("textarea", { rows: "1", placeholder: o.placeholder || "Ask DSA Assistant to do an analysis…", "aria-label": "Message" });
    var sendB = h("button", { class: "send", type: "submit", text: "Send" });
    var loadTxt = h("div", { text: "" }), barIn = h("div"), load = h("div", { class: "load", hidden: true }, [loadTxt, h("div", { class: "bar" }, [barIn])]);
    var setP = buildSettings();
    var panel = h("section", { class: "panel" + (full ? " full" : ""), role: "dialog", "aria-label": "DSA Assistant", hidden: !full }, [
      h("header", null, [h("img", { src: o.logo, alt: "" }), h("div", { class: "t" }, [h("b", { text: o.title || "DSA Assistant" }), h("small", null, [dot, stat])]),
        h("button", { class: "ib", type: "button", title: "New chat", "aria-label": "New chat", text: "＋", onclick: newChat }),
        h("button", { class: "ib", type: "button", title: "Model settings", "aria-label": "Model settings", text: "⚙", onclick: function () { setP.hidden = !setP.hidden; } }),
        full ? null : h("button", { class: "ib", type: "button", title: "Close", "aria-label": "Close", text: "✕", onclick: toggle })]),
      setP, msgs, load,
      h("form", { onsubmit: function (e) { e.preventDefault(); if (running) stop(); else send(ta.value); } }, [ta, sendB]),
      h("div", { class: "foot", text: "Free open-source AI · " + (cfg.engine === "browser" ? "runs on your computer" : "your own server") })
    ]);
    root.appendChild(panel);
    if (!full) {
      var fab = h("button", { class: "fab", type: "button", "aria-label": "Open DSA Assistant", onclick: toggle }, [h("img", { src: o.logo, alt: "" }), h("span", { class: "tip", text: "DSA Assistant" })]);
      root.appendChild(fab);
    }
    ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!running) send(ta.value); } });
    ta.addEventListener("input", function () { ta.style.height = "auto"; ta.style.height = Math.min(140, ta.scrollHeight) + "px"; });
    hello(); status();

    function toggle() { panel.hidden = !panel.hidden; if (!panel.hidden) setTimeout(function () { ta.focus(); }, 30); }
    function status(t, cls) {
      var m = A().MODELS.filter(function (x) { return x.id === cfg.model; })[0];
      stat.textContent = t || (cfg.engine === "browser" ? (m ? m.name.replace(/ \(.*/, "") : cfg.model) + (engines.browser.ready() ? " · ready" : " · loads on first message") : "Server · " + cfg.serverModel);
      dot.className = "dot" + (cls ? " " + cls : engines[cfg.engine].ready() && cfg.engine === "browser" ? " on" : cfg.engine === "server" ? " on" : "");
    }
    function hello() {
      msgs.textContent = "";
      var box = h("div", { class: "hello" }, [h("b", { text: o.helloTitle || "Hi! I'm DSA Assistant." }), h("p", { text: o.hello || "Tell me what to do and I will do it on this page for you." })]);
      if (o.suggestions && o.suggestions.length) box.appendChild(h("div", { class: "sugs" }, o.suggestions.map(function (s) { return h("button", { class: "sug", type: "button", text: s, onclick: function () { send(s); } }); })));
      msgs.appendChild(box);
    }
    function newChat() { if (running) stop(); history = []; hello(); }
    function bubble(cls) { var b = h("div", { class: "m " + cls }); msgs.appendChild(b); msgs.scrollTop = msgs.scrollHeight; return b; }

    function send(text) {
      text = String(text || "").trim(); if (!text || running) return;
      var eng = engines[cfg.engine];
      if (cfg.engine === "browser" && !eng.supported()) { bubble("a").textContent = "Your browser has no WebGPU, so the free model cannot run on this computer. Use the latest Chrome or Edge on a computer with a graphics card, or choose \"My own server\" in ⚙ settings."; return; }
      if (cfg.engine === "browser" && !cfg.agreed) { setP.hidden = false; setP.querySelector(".first").hidden = false; pending = text; return; }
      var hl = msgs.querySelector(".hello"); if (hl) hl.remove();
      ta.value = ""; ta.style.height = "auto";
      bubble("u").textContent = text;
      var b = bubble("a"), steps = h("div", { class: "steps" }), body = h("div"), think = h("span", { class: "think" }, [h("span"), h("span"), h("span")]);
      b.appendChild(steps); b.appendChild(body); body.appendChild(think);
      running = { stopped: false }; sendB.textContent = "Stop"; sendB.classList.add("stop");
      var settings = Object.assign({}, cfg, { onProgress: progress });
      var p = A().run({ engine: eng, settings: settings, tools: o.tools, where: o.where, guide: o.guide, context: o.context, history: history, text: text, signal: running, maxSteps: o.maxSteps,
        onStep: function (ev) {
          if (ev.type === "thinking") { status(null, "busy"); if (!think.parentNode) body.appendChild(think); }
          if (ev.type === "say") steps.appendChild(h("div", { class: "st say" }, [h("i", { text: "💬" }), h("span", { text: ev.text })]));
          if (ev.type === "tool") { if (think.parentNode) think.remove(); steps.appendChild(h("div", { class: "st" }, [h("i", { text: "▸" }), h("span", { text: ev.label })])); }
          if (ev.type === "result" && !ev.ok) steps.appendChild(h("div", { class: "st bad" }, [h("i", { text: "!" }), h("span", { text: ev.error.slice(0, 160) })]));
          msgs.scrollTop = msgs.scrollHeight;
        } });
      p.then(function (r) {
        if (think.parentNode) think.remove(); richText(body, r.text);
        history.push({ role: "user", content: text }, { role: "assistant", content: JSON.stringify({ say: r.text, tool: null }) });
      }, function (e) {
        if (think.parentNode) think.remove();
        body.textContent = running && running.stopped ? "(stopped)" : friendly(e);
      }).then(function () { running = null; sendB.textContent = "Send"; sendB.classList.remove("stop"); load.hidden = true; status(); msgs.scrollTop = msgs.scrollHeight; ta.focus(); });
    }
    function friendly(e) {
      var m = String(e && e.message || e);
      if (/fetch|network|Failed to fetch|ECONNREFUSED/i.test(m) && cfg.engine === "server") return "Could not reach your model server at " + cfg.url + ". Is Ollama running? Start it with OLLAMA_ORIGINS=* ollama serve, then try again.";
      if (/GPU|adapter|webgpu|device lost|out of memory|OOM/i.test(m)) return "The model could not start on this computer's graphics card (" + m.slice(0, 120) + "). Pick a lighter model in ⚙ settings.";
      if (/quota|storage|cache/i.test(m)) return "Not enough browser storage to keep the model. Free some disk space or pick a lighter model. (" + m.slice(0, 120) + ")";
      return "Something went wrong: " + m.slice(0, 220);
    }
    function stop() { if (!running) return; running.stopped = true; engines[cfg.engine].stop(); }
    function progress(p) {
      load.hidden = false; var f = typeof p.progress === "number" ? p.progress : 0;
      loadTxt.textContent = f >= 1 ? "Starting the model on your graphics card…" : "Downloading the free model once (it stays cached for next time): " + Math.round(f * 100) + "%";
      barIn.style.width = Math.round(f * 100) + "%"; status("Loading model…", "busy");
      if (f >= 1) setTimeout(function () { load.hidden = true; }, 1500);
    }

    var pending = null;
    function buildSettings() {
      var sel = h("select", { "aria-label": "Model" }, A().MODELS.map(function (m) { return h("option", { value: m.id, text: m.name }); }));
      var url = h("input", { type: "text", value: cfg.url, "aria-label": "Server URL" }), sm = h("input", { type: "text", value: cfg.serverModel, "aria-label": "Server model" }), key = h("input", { type: "password", value: cfg.key, placeholder: "(optional)", "aria-label": "API key" });
      var rB = h("input", { type: "radio", name: "eng", value: "browser" }), rS = h("input", { type: "radio", name: "eng", value: "server" });
      var brw = h("div", { class: "brw" }, [h("label", { text: "Model" }), sel, h("p", { text: "Bigger models follow instructions better but need more graphics memory. If a model fails to start, pick a lighter one." })]);
      var srv = h("div", { class: "srv" }, [h("label", { text: "Server URL (OpenAI-compatible)" }), url, h("label", { text: "Model name on the server" }), sm, h("label", { text: "API key" }), key,
        h("p", { text: "Example with Ollama: install it, run  ollama pull qwen2.5:7b  then start it with  OLLAMA_ORIGINS=* ollama serve" })]);
      var first = h("div", { class: "first", hidden: true }, [h("p", { text: "First time only: the model is downloaded into your browser (about 2–5 GB, depending on the model) and kept there for next time. After that it runs offline on your own computer, for free — your data never leaves it." })]);
      var box = h("div", { class: "set", hidden: true }, [
        h("h3", { text: "Assistant model" }), h("p", { text: "DSA Assistant uses only free, open-source models. Nothing is paid and no data is sent to an AI company." }),
        first,
        h("label", { class: "opt" }, [rB, h("div", null, [h("b", { text: "On this computer (recommended)" }), h("span", { text: "Open models (Qwen, Llama) run in Chrome or Edge with WebGPU." })])]),
        h("label", { class: "opt" }, [rS, h("div", null, [h("b", { text: "My own server" }), h("span", { text: "Ollama, llama.cpp or vLLM running open models on your machine or the school's server." })])]),
        brw, srv,
        h("button", { class: "ok", type: "button", text: "Save", onclick: function () {
          cfg.engine = rS.checked ? "server" : "browser"; cfg.model = sel.value; cfg.url = url.value.trim(); cfg.serverModel = sm.value.trim(); cfg.key = key.value; cfg.agreed = true; S.set(cfg);
          box.hidden = true; first.hidden = true; status(); panel.querySelector(".foot").textContent = "Free open-source AI · " + (cfg.engine === "browser" ? "runs on your computer" : "your own server");
          if (pending) { var t = pending; pending = null; send(t); }
        } })
      ]);
      function sync() { brw.hidden = !rB.checked; srv.hidden = !rS.checked; }
      rB.addEventListener("change", sync); rS.addEventListener("change", sync);
      (cfg.engine === "server" ? rS : rB).checked = true; sel.value = cfg.model; sync();
      return box;
    }
    return { open: function () { if (panel.hidden) toggle(); }, send: send, host: host };
  }
  window.DSAChat = { mount: mount };
})();
