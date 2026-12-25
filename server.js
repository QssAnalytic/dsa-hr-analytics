// Static server for the Data Science Academy Statistics Lab (Railway), served at dsa.az/statisticslab/.
// Only signed-in Statistics & ML students and the staff may open it: every page and file needs a valid
// Lab session (cookie dsa_lab), which the DSA backend issues and checks (team/statslab.py).
const http = require("http"), fs = require("fs"), path = require("path"), zlib = require("zlib");
const ROOT = __dirname, PORT = process.env.PORT || 3000;
const API = (process.env.DSA_API || "https://backend-staging-aff7.up.railway.app/api").replace(/\/$/, "");
const GATE = process.env.LAB_GATE !== "off";  // LAB_GATE=off only for local testing
const COOKIE = "dsa_lab", AGE = 12 * 3600;
const TYPES = { ".wasm": "application/wasm", ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".csv": "text/csv; charset=utf-8",
  ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".pdf": "application/pdf", ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8" };

// ---- access -------------------------------------------------------------------
const seen = new Map();  // token -> { ok, name, session, until }: a backend answer is reused for 5 minutes
async function check(t) {
  if (!t || t.length > 600) return { ok: false };
  const c = seen.get(t);
  if (c && c.until > Date.now()) return c;
  let out = { ok: false };
  try {
    const r = await fetch(API + "/portal/team/stats-lab/check/?t=" + encodeURIComponent(t), { signal: AbortSignal.timeout(8000) });
    if (r.ok) { const d = await r.json(); out = { ok: !!d.ok, name: d.name || "", session: d.session || "" }; }
    else if (r.status >= 500) return c || { ok: false, down: true };
  } catch (e) { return c || { ok: false, down: true }; }
  out.until = Date.now() + 5 * 60 * 1000;
  if (seen.size > 5000) seen.clear();
  seen.set(t, out);
  return out;
}
const cookieOf = (req) => { const m = /(?:^|;\s*)dsa_lab=([^;]+)/.exec(req.headers.cookie || ""); return m ? decodeURIComponent(m[1]) : ""; };
const setCookie = (v, age) => COOKIE + "=" + encodeURIComponent(v) + "; Path=/; Max-Age=" + age + "; HttpOnly; Secure; SameSite=Lax";

function readBody(req) {
  return new Promise((ok) => { let b = ""; req.on("data", (c) => { b += c; if (b.length > 4096) req.destroy(); }); req.on("end", () => ok(b)); req.on("error", () => ok("")); });
}
function json(res, code, obj, extra) { res.writeHead(code, Object.assign({ "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }, extra || {})); res.end(JSON.stringify(obj)); }

const SIGNIN = fs.readFileSync(path.join(ROOT, "signin.html"));
function signinPage(res, code) {
  res.writeHead(code || 200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY" });
  res.end(SIGNIN);
}

// ---- files ----------------------------------------------------------------------
const HIDDEN = new Set(["server.js", "package.json", "signin.html"]);
function serve(req, res, p) {
  if (p.endsWith("/")) p += "index.html";
  const file = path.normalize(path.join(ROOT, p));
  if (!file.startsWith(ROOT) || HIDDEN.has(path.basename(file)) || /(^|\/)\./.test(p)) { res.writeHead(404); return res.end("Not found"); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
    // private: the Lab is behind a sign-in, so no shared cache may keep its files
    const headers = { "Content-Type": type, "Cache-Control": /\.(html|js|css)$/.test(p) ? "private, no-cache" : "private, max-age=3600", "X-Content-Type-Options": "nosniff" };
    if (/gzip/.test(req.headers["accept-encoding"] || "") && /text|javascript|json|svg|csv/.test(type)) {
      return zlib.gzip(data, (e, z) => { res.writeHead(200, Object.assign(headers, { "Content-Encoding": "gzip" })); res.end(z); });
    }
    res.writeHead(200, headers); res.end(data);
  });
}

// ---- web scraping practice (Session 5): fetch a page from an allowed site for the Lab's Web scraper ----------------
// Only listed hosts, http(s), GET, at most 3 redirects (each checked), 15 s, 3 MB, HTML / XML / text; 20 pages a minute
// per signed-in student. No cookies or headers of the student are forwarded.
const SCRAPE_HOSTS = new Set(["books.toscrape.com", "quotes.toscrape.com", "www.scrapethissite.com", "webscraper.io", "en.wikipedia.org", "az.wikipedia.org",
  "www.cbar.az", "cbar.az", "www.stat.gov.az", "stat.gov.az", "data.worldbank.org", "news.ycombinator.com", "dsa.az", "www.dsa.az"]);
const scrapeHits = new Map();
async function scrape(req, res, u, who) {
  const now = Date.now(), k = who || String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "");
  const hits = (scrapeHits.get(k) || []).filter((t) => now - t < 60000); hits.push(now); scrapeHits.set(k, hits);
  if (scrapeHits.size > 5000) scrapeHits.clear();
  if (hits.length > 20) return json(res, 429, { ok: false, error: "Too many pages in a minute: wait a little (be polite to the site)." });
  let target; try { target = new URL(String(u.searchParams.get("url") || "")); } catch (e) { return json(res, 400, { ok: false, error: "Not a valid URL." }); }
  for (let hop = 0; hop < 4; hop++) {
    if (!/^https?:$/.test(target.protocol) || !SCRAPE_HOSTS.has(target.hostname) || (target.port && target.port !== "80" && target.port !== "443"))
      return json(res, 403, { ok: false, error: target.hostname + " is not on the allowed list." });
    let r;
    try { r = await fetch(target.href, { redirect: "manual", headers: { "User-Agent": "DSA-Statistics-Lab/1.0 (student web scraping practice)", "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5" }, signal: AbortSignal.timeout(15000) }); }
    catch (e) { return json(res, 502, { ok: false, error: "The site did not answer." }); }
    if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { target = new URL(r.headers.get("location"), target); continue; }
    if (!r.ok) return json(res, 502, { ok: false, error: "The site answered HTTP " + r.status + "." });
    const type = r.headers.get("content-type") || "";
    if (!/html|xml|text\/plain/.test(type)) return json(res, 415, { ok: false, error: "Not a web page (" + type.split(";")[0] + ")." });
    const reader = r.body.getReader(), chunks = []; let size = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > 3e6) { try { reader.cancel(); } catch (e) {} return json(res, 413, { ok: false, error: "The page is larger than 3 MB." }); } chunks.push(value); }
    const html = Buffer.concat(chunks).toString("utf8");
    return json(res, 200, { ok: true, url: target.href, type: type, html: html });
  }
  return json(res, 508, { ok: false, error: "Too many redirects." });
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  let p; try { p = decodeURIComponent(u.pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (p === "/health") { res.writeHead(200); return res.end("ok"); }
  if (!GATE) return p === "/scrape" ? scrape(req, res, u, "") : serve(req, res, p);

  // sign in with the portal username / phone and password (the page posts here; same origin, no CORS)
  if (p === "/__signin" && req.method === "POST") {
    let body = {}; try { body = JSON.parse(await readBody(req) || "{}"); } catch (e) {}
    try {
      const r = await fetch(API + "/portal/team/stats-lab/signin/", { method: "POST", headers: { "Content-Type": "application/json", "X-Forwarded-For": String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "") },
        body: JSON.stringify({ username: String(body.username || "").slice(0, 120), password: String(body.password || "").slice(0, 200) }), signal: AbortSignal.timeout(15000) });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.session) return json(res, 200, { ok: true, name: d.name || "" }, { "Set-Cookie": setCookie(d.session, AGE) });
      return json(res, r.status === 429 ? 429 : 400, { ok: false, error: d.error || d.detail || "Giriş alınmadı. Bir az sonra yenidən cəhd edin." });
    } catch (e) { return json(res, 503, { ok: false, error: "Server cavab vermir. Bir az sonra yenidən cəhd edin." }); }
  }
  if (p === "/__signout") { res.writeHead(302, { "Set-Cookie": setCookie("", 0), Location: "./" }); return res.end(); }

  // the portal's 📊 button: ?pass=<10-minute entry pass> becomes a 12-hour session cookie
  const pass = u.searchParams.get("pass");
  if (pass) {
    const c = await check(pass);
    if (c.ok && c.session) {
      u.searchParams.delete("pass");
      const rest = u.searchParams.toString();
      res.writeHead(302, { "Set-Cookie": setCookie(c.session, AGE), Location: "./" + (p.endsWith("/") ? "" : path.basename(p)) + (rest ? "?" + rest : ""), "Cache-Control": "no-store" });
      return res.end();
    }
  }

  const c = await check(cookieOf(req));
  if (c.ok) return p === "/scrape" ? scrape(req, res, u, cookieOf(req).slice(0, 40)) : serve(req, res, p);
  if (c.down) { res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8", "Retry-After": "30" }); return res.end("Statistics Lab: server müvəqqəti cavab vermir. Bir az sonra səhifəni yeniləyin."); }
  const page = req.method === "GET" && (p.endsWith("/") || p.endsWith(".html") || /text\/html/.test(req.headers.accept || ""));
  if (page) return signinPage(res, 200);
  res.writeHead(401, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }); res.end("Sign in required");
}).listen(PORT, () => console.log("Statistics Lab on port " + PORT + (GATE ? " (sign-in required)" : " (open)")));
