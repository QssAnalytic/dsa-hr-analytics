/* DSA Assistant · page toolkit.
 * Lists what a person can see and use on the page (buttons, links, fields, tabs, list items) as numbered refs,
 * and acts on a ref (click, fill, tick options, read text, scroll). Used by the Statistics Lab chat directly and
 * by the Chrome extension as a content script in every frame (refs then carry a frame prefix, and every rect is
 * given in top-window coordinates so the extension can send real mouse and keyboard input there). */
(function () {
  if (window.DSADom) return;
  var SEL = "button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=tab], [role=link], [role=menuitem], [role=menuitemcheckbox], [role=option], [role=checkbox], [role=radio], [role=switch], [role=treeitem], [role=combobox], [role=textbox], [role=gridcell], [role=columnheader], [contenteditable=''], [contenteditable=true], [draggable=true], [tabindex]:not([tabindex='-1'])";
  var off = { x: 0, y: 0 }, prefix = "", n = 0;

  // ---- frame offsets (extension): each frame tells its child frames where they sit -----------------
  window.addEventListener("message", function (e) {
    var d = e.data; if (!d || d.__dsa !== "offset" || e.source !== window.parent) return;
    off = { x: d.x, y: d.y }; announce();
  });
  function announce() {
    var fr = document.querySelectorAll("iframe, frame");
    for (var i = 0; i < fr.length; i++) {
      try { var r = fr[i].getBoundingClientRect(); fr[i].contentWindow.postMessage({ __dsa: "offset", x: off.x + r.left + fr[i].clientLeft, y: off.y + r.top + fr[i].clientTop }, "*"); } catch (e) {}
    }
  }

  function clean(s, max) { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > (max || 80) ? s.slice(0, (max || 80) - 1) + "…" : s; }
  function labelOf(el) {
    var t = el.getAttribute("aria-label");
    if (!t && el.getAttribute("aria-labelledby")) t = el.getAttribute("aria-labelledby").split(/\s+/).map(function (id) { var x = document.getElementById(id); return x ? x.innerText || x.textContent : ""; }).join(" ");
    if (!t && el.id && el.labels && el.labels.length && !el.labels[0].contains(el)) t = el.labels[0].innerText;
    if (!t && /^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) { var l = el.closest("label"); if (l) { var cl = l.cloneNode(true); cl.querySelectorAll("select, input, textarea, option").forEach(function (x) { x.remove(); }); t = cl.textContent; } }
    if (!t && el.tagName !== "SELECT" && el.tagName !== "TEXTAREA") t = el.innerText || el.textContent;
    if (!t) t = el.getAttribute("placeholder") || el.getAttribute("title") || el.getAttribute("alt") || el.getAttribute("name") || "";
    if (!t) { var img = el.querySelector && el.querySelector("img[alt], svg title"); if (img) t = img.getAttribute("alt") || img.textContent; }
    return clean(t);
  }
  function roleOf(el) {
    var r = el.getAttribute("role"); if (r) return r;
    var tg = el.tagName.toLowerCase();
    if (tg === "a") return "link"; if (tg === "select") return "select"; if (tg === "textarea") return "textbox";
    if (tg === "input") { var ty = (el.type || "text").toLowerCase(); return ty === "checkbox" || ty === "radio" ? ty : ty === "button" || ty === "submit" ? "button" : ty === "file" ? "file" : "textbox"; }
    if (el.isContentEditable) return "textbox"; if (el.getAttribute("draggable") === "true") return "draggable";
    return tg === "summary" ? "button" : tg;
  }
  function visible(el, skip) {
    if (skip && skip.contains(el)) return false;
    if (el.closest("[hidden], [aria-hidden=true], [inert]")) return false;
    if (el.checkVisibility && !el.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true })) return false;
    var r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1;
  }
  function find(ref) {
    var el = document.querySelector("[data-dsa-ref='" + String(ref).replace(/'/g, "") + "']");
    if (!el && /^[A-Za-z][\w-]*$/.test(String(ref))) el = document.getElementById(ref);  // a page element id works too
    if (!el) throw new Error("No element " + ref + " on the page now. Call look again: the page may have changed.");
    return el;
  }

  // ---- look: numbered list of usable elements -------------------------------------------------------
  function snapshot(o) {
    o = o || {}; prefix = o.prefix || "";
    if (o.reset !== false) { n = 0; document.querySelectorAll("[data-dsa-ref]").forEach(function (e) { e.removeAttribute("data-dsa-ref"); }); }
    var skip = o.skip ? document.querySelector(o.skip) : null, q = clean(o.filter || "", 200).toLowerCase();
    var within = o.within ? (document.getElementById(o.within) || (function () { try { return find(o.within); } catch (e) { return null; } })()) : null;
    var root = within || document, els = root.querySelectorAll(SEL), seen = new Set(), out = [];
    var vw = window.innerWidth, vh = window.innerHeight;
    for (var i = 0; i < els.length; i++) {
      var el = els[i]; if (seen.has(el) || !visible(el, skip)) continue; seen.add(el);
      // a label wrapping a checkbox counts once, as the checkbox
      if (el.tagName === "LABEL") continue;
      var lab = labelOf(el), role = roleOf(el);
      if (!lab && !el.id && role !== "textbox" && role !== "checkbox") continue;
      if (q && (lab + " " + (el.id || "") + " " + role).toLowerCase().indexOf(q) < 0) continue;
      var r = el.getBoundingClientRect(), it = { role: role, label: lab };
      if (el.id) it.id = el.id;
      if (el.type === "checkbox" || el.type === "radio" || el.getAttribute("aria-checked")) it.checked = el.type === "checkbox" || el.type === "radio" ? el.checked : el.getAttribute("aria-checked") === "true";
      if (el.getAttribute("aria-selected") === "true" || el.getAttribute("aria-pressed") === "true") it.on = true;
      if (el.getAttribute("aria-expanded")) it.expanded = el.getAttribute("aria-expanded") === "true";
      if (el.disabled || el.getAttribute("aria-disabled") === "true") it.disabled = true;
      if (el.tagName === "SELECT") { it.value = el.value; it.options = Array.prototype.slice.call(el.options, 0, 30).map(function (x) { return clean(x.textContent, 40); }); }
      else if ("value" in el && role === "textbox") it.value = clean(el.value, 60);
      else if (el.isContentEditable) it.value = clean(el.innerText, 60);
      if (el.tagName === "A" && o.links) it.href = el.href;
      it.inView = r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
      it.x = Math.round(off.x + r.left + r.width / 2); it.y = Math.round(off.y + r.top + r.height / 2);
      it._el = el; out.push(it);
    }
    out.sort(function (a, b) { return (b.inView ? 1 : 0) - (a.inView ? 1 : 0); });
    var max = o.max || 90, more = Math.max(0, out.length - max); out = out.slice(0, max);
    out.forEach(function (it) { n++; it.ref = prefix + n; it._el.setAttribute("data-dsa-ref", it.ref); delete it._el; });
    if (o.announce) announce();
    return { title: document.title, url: location.href, top: window === window.top, scrollY: Math.round(window.scrollY), items: out, more: more };
  }
  // compact one-line-per-element text for the model
  function format(s) {
    return s.items.map(function (it) {
      var bits = ["[" + it.ref + "]", it.role, JSON.stringify(it.label)];
      if (it.id) bits.push("#" + it.id);
      if (it.checked != null) bits.push(it.checked ? "checked" : "unchecked");
      if (it.on) bits.push("selected"); if (it.expanded != null) bits.push(it.expanded ? "open" : "closed"); if (it.disabled) bits.push("disabled");
      if (it.value != null && it.value !== "") bits.push("value=" + JSON.stringify(it.value));
      if (it.options) bits.push("options=" + JSON.stringify(it.options));
      if (!it.inView) bits.push("(below/above view)");
      return bits.join(" ");
    }).join("\n") + (s.more ? "\n… " + s.more + " more (use look with a filter word)" : "");
  }

  // ---- act ------------------------------------------------------------------------------------------
  function setValue(el, v) {
    if (el.isContentEditable) { el.focus(); el.innerText = v; el.dispatchEvent(new InputEvent("input", { bubbles: true })); return; }
    var proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    var d = Object.getOwnPropertyDescriptor(proto, "value"); el.focus();
    if (el.tagName === "SELECT") {
      var want = String(v).toLowerCase(), opt = Array.prototype.find.call(el.options, function (x) { return x.value.toLowerCase() === want || clean(x.textContent).toLowerCase() === want; })
        || Array.prototype.find.call(el.options, function (x) { return clean(x.textContent).toLowerCase().indexOf(want) >= 0; });
      if (!opt) throw new Error("No option " + JSON.stringify(v) + ". Options: " + Array.prototype.map.call(el.options, function (x) { return clean(x.textContent, 40); }).join(", "));
      v = opt.value;
    }
    d.set.call(el, v); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function act(c) {
    var el, r;
    switch (c.op) {
      case "rect": el = find(c.ref); el.scrollIntoView({ block: "center", inline: "center" }); r = el.getBoundingClientRect();
        return { x: Math.round(off.x + r.left + r.width / 2), y: Math.round(off.y + r.top + r.height / 2), label: labelOf(el), tag: el.tagName, type: el.type || "", editable: !!el.isContentEditable };
      case "focus": el = find(c.ref); el.scrollIntoView({ block: "center" }); el.focus(); return { focused: labelOf(el) };
      case "click": el = find(c.ref); if (el.disabled) throw new Error("That control is disabled right now.");
        el.scrollIntoView({ block: "center", behavior: "instant" });
        if (el.type === "file") throw new Error("File inputs need the person: ask the user to choose the file.");
        el.click(); return { clicked: labelOf(el) || el.id };
      case "fill": el = find(c.ref);
        if (el.type === "checkbox" || el.type === "radio") { var want = c.value === true || /^(true|yes|on|1|checked)$/i.test(String(c.value)); if (el.checked !== want) el.click(); return { ref: c.ref, checked: el.checked }; }
        setValue(el, c.value == null ? "" : String(c.value)); return { ref: c.ref, value: el.isContentEditable ? el.innerText : el.value };
      case "choose": {  // tick checkboxes/radios inside a container by their labels
        el = find(c.ref); var boxes = el.querySelectorAll("input[type=checkbox], input[type=radio], [role=checkbox], [role=option]"), names = (c.values || []).map(function (x) { return String(x).toLowerCase().trim(); }), hit = [], all = [];
        boxes.forEach(function (b) {
          var nm = (labelOf(b) || b.value || "").toLowerCase(), val = (b.value || "").toLowerCase(); all.push(labelOf(b) || b.value);
          var on = names.indexOf(nm) >= 0 || names.indexOf(val) >= 0 || names.indexOf(nm.split(/\s+/)[0]) >= 0 || (c.values || []).indexOf("*") >= 0, cur = b.type ? b.checked : b.getAttribute("aria-checked") === "true" || b.getAttribute("aria-selected") === "true";
          if (on) hit.push(labelOf(b) || b.value);
          if (on !== cur && (on || c.only !== false)) b.click();
        });
        if (!hit.length) throw new Error("None of those options found. Options here: " + all.slice(0, 80).join(", "));
        return { ticked: hit, missing: names.filter(function (x) { return !hit.some(function (h) { return String(h).toLowerCase() === x; }); }) };
      }
      case "read": el = c.ref ? find(c.ref) : (document.querySelector("main, [role=main]") || document.body);
        var t = el.innerText || el.textContent || ""; if (el.tagName === "TABLE" || el.querySelector("table")) t = tableText(el) || t;
        return { text: clean(t.replace(/\n{3,}/g, "\n\n"), c.max || 3000).replace(/ \| /g, " | ") , ref: c.ref || "page" };
      case "findText": {  // any element whose own visible text matches (for apps whose items are plain divs)
        var want2 = clean(c.text, 200).toLowerCase(), hits = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
        while (walker.nextNode() && hits.length < 12) {
          var e2 = walker.currentNode; if (e2.children.length > 3) continue;
          var tx = clean(e2.innerText || e2.getAttribute("aria-label") || "", 200).toLowerCase();
          if (!tx || (c.exact ? tx !== want2 : tx.indexOf(want2) < 0) || tx.length > want2.length + 40) continue;
          if (!visible(e2, c.skip ? document.querySelector(c.skip) : null)) continue;
          if (hits.some(function (h) { return h._el.contains(e2); })) hits = hits.filter(function (h) { return !h._el.contains(e2); });
          var r2 = e2.getBoundingClientRect(); n++;
          hits.push({ _el: e2, ref: (c.prefix || prefix) + n, text: clean(e2.innerText || e2.getAttribute("aria-label"), 60), x: Math.round(off.x + r2.left + r2.width / 2), y: Math.round(off.y + r2.top + r2.height / 2) });
        }
        hits.forEach(function (h) { h._el.setAttribute("data-dsa-ref", h.ref); delete h._el; });
        return hits;
      }
      case "scroll": if (c.ref) { find(c.ref).scrollIntoView({ block: "start", behavior: "instant" }); return { scrolledTo: c.ref }; }
        window.scrollBy(0, (c.dir === "up" ? -1 : 1) * window.innerHeight * 0.8); return { scrollY: Math.round(window.scrollY) };
      default: throw new Error("Unknown op " + c.op);
    }
  }
  function tableText(el) {
    var tb = el.tagName === "TABLE" ? [el] : Array.prototype.slice.call(el.querySelectorAll("table"), 0, 4);
    return tb.map(function (t) { return Array.prototype.slice.call(t.rows, 0, 60).map(function (r) { return Array.prototype.map.call(r.cells, function (c) { return clean(c.innerText, 30); }).join(" | "); }).join("\n"); }).join("\n\n");
  }
  window.DSADom = { snapshot: snapshot, format: format, act: act, announce: announce, labelOf: labelOf, offset: function () { return off; }, visible: visible };
})();
