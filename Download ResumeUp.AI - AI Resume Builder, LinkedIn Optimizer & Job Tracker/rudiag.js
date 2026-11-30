// Opens the panel, confirms it is really on screen, and otherwise explains why in the popup.
globalThis.__ruOpen = async (tab, showCards) => {
  const api = globalThis.chrome, log = [], start = Date.now();
  const note = m => log.push(((Date.now() - start) / 1000).toFixed(1) + "s " + m);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const limit = (p, ms, what) => Promise.race([p, wait(ms).then(() => { throw new Error(what + " did not answer in " + ms / 1000 + "s"); })]);
  const run = o => limit(api.scripting.executeScript({ target: { tabId: tab.id }, injectImmediately: true, ...o }), 4000, "page");
  const probe = async () => (await run({ func: () => {
    const hosts = [...document.querySelectorAll("plasmo-csui")], out = { hosts: hosts.length, state: "none", ready: document.readyState, size: innerWidth + "x" + innerHeight };
    for (const h of hosts) {
      if (!h.shadowRoot) { out.state = "noroot"; continue; }
      for (const e of h.shadowRoot.querySelectorAll("div")) {
        const q = e.getBoundingClientRect();
        if (q.width < 250 || q.width > 700 || q.height < 120) continue;
        const hidden = getComputedStyle(e).visibility === "hidden" || !e.checkVisibility({ opacityProperty: true });
        if (hidden || q.right < 60 || q.left > innerWidth - 60 || q.bottom < 40 || q.top > innerHeight - 40) { if (out.state === "none") out.state = "hidden"; continue; }
        const tops = [.15, .5, .85].flatMap(x => [.05, .3, .6].map(y => document.elementFromPoint(q.left + q.width * x, q.top + q.height * y))).filter(Boolean);
        if (tops.length && tops.filter(t => t === h).length * 2 >= tops.length) return { ...out, state: "visible" };
        const c = tops.find(t => t !== h);
        out.state = "covered";
        out.by = c ? c.nodeName.toLowerCase() + (c.id ? "#" + c.id : "") + "." + String(c.className).slice(0, 40) : "?";
      }
    }
    return out;
  } }))[0].result;
  let code = "", detail = "", injected = false, answered = false, last = null;
  const left = () => 20000 - (Date.now() - start);
  const busy = document.createElement("div");
  busy.textContent = "Opening ResumeUp...";
  busy.style.cssText = "width:200px;padding:14px;font:13px system-ui,sans-serif;color:#111;background:#fff";
  document.body.prepend(busy);
  // a slow page gets time to finish loading before this is called a failure
  while (!code) try {
    detail = "";
    await probe();
    note("page access ok");
    break;
  } catch (e) {
    if (/did not answer/.test(e.message) && left() > 0) continue;
    code = /did not answer/.test(e.message) ? "PAGE_BUSY" : "NO_ACCESS"; detail = e.message;
  }
  for (let i = 0; !code && i < 30 && (left() > 0 || answered && i < 8); i++) {
    if (!answered) try {
      const r = await limit(api.tabs.sendMessage(tab.id, { type: "SHOW_CUSTOM_POPUP" }, { frameId: 0 }), 2000, "panel script");
      if (r && r.shown) { answered = true; note("panel script answered"); }
      else if (i === 0) note("panel script replied " + JSON.stringify(r === undefined ? null : r));
    } catch (e) {
      detail = e.message;
      if (!injected) {
        injected = true;
        note("panel script missing: " + e.message);
        try {
          await run({ func: () => document.querySelectorAll("plasmo-csui").forEach(e => e.remove()) });
          await run({ files: api.runtime.getManifest().content_scripts[0].js });
          note("panel script loaded again");
        } catch (x) { code = "INJECT_FAILED"; detail = x.message; }
      }
    }
    if (answered) {
      try { last = await probe(); } catch (e) { detail = e.message; }
      if (last && last.state === "visible") { window.close(); return; }
      if (i === 14) { note("not visible yet, asking again"); answered = false; }
    }
    await wait(250);
  }
  busy.remove();
  if (!code) code = !last ? "NO_ANSWER" : { none: "NO_PANEL", noroot: "NO_PANEL", hidden: "PANEL_HIDDEN", covered: "PANEL_COVERED" }[last.state] || "UNKNOWN";
  const say = {
    NO_ACCESS: "Chrome did not let ResumeUp run on this page. Check Details > Site access > On all sites.",
    PAGE_BUSY: "This page is not responding to ResumeUp. Refresh the page and try again.",
    INJECT_FAILED: "ResumeUp could not load its panel on this page.",
    NO_ANSWER: "The panel script is on this page but never became ready.",
    NO_PANEL: "The panel script answered but did not draw the panel.",
    PANEL_HIDDEN: "The panel was drawn but stayed hidden.",
    PANEL_COVERED: "The panel is open, but something on the page covers it. Answer or close that box first (for example a cookie notice).",
    UNKNOWN: "The panel did not open."
  }[code];
  let host = "";
  try { host = new URL(tab.url).hostname; } catch {}
  const box = document.createElement("div");
  box.id = "ru-report";
  box.style.cssText = "width:340px;padding:14px;font:13px/1.45 system-ui,sans-serif;color:#111;background:#fff;box-sizing:border-box;overflow-wrap:anywhere";
  const add = (t, css) => { const d = document.createElement("div"); d.textContent = t; d.style.cssText = css || "margin-top:8px"; box.append(d); };
  add("ResumeUp could not show its panel", "font-weight:700;font-size:15px");
  add("Code: " + code, "margin-top:8px;font-weight:700;color:#b91c1c");
  add(say);
  add(["v" + api.runtime.getManifest().version + " | " + (navigator.userAgent.match(/Chrome\/[\d.]+/) || [""])[0], "site: " + host, detail && "error: " + detail, last && "panel: " + JSON.stringify(last), ...log].filter(Boolean).join("\n"), "margin-top:10px;padding:8px;background:#f3f4f6;font:11px/1.4 monospace;white-space:pre-wrap");
  document.body.prepend(box);
  if (code === "NO_ACCESS") showCards();
};
