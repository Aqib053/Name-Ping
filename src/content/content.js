// After the extension is reloaded, an already-open page keeps this old script. Go quiet instead of erroring.
const alive = () => !!chrome.runtime?.id;
const every = (fn, ms) => { const t = setInterval(() => { if (!alive()) return clearInterval(t); try { fn(); } catch {} }, ms); };

// Source 1: Meet captions (works only when captions are on).
let names = "", last = 0;
chrome.storage.local.get("names").then(d => (names = d.names || ""));
chrome.storage.onChanged.addListener(c => { if (c.names) names = c.names.newValue; });

// A hit is "new" when that exact phrase shows up more times than we saw before,
// so "Hi Varun. Hi Varun." rings twice, not once.
const seen = new Map();
let baseline = true;           // first look at the captions only records history, it does not ring
every(() => {
  const box = document.querySelector('[role="region"][aria-label*="aption" i]');
  if (!box || !names) { baseline = true; seen.clear(); return; }
  const text = box.innerText;
  const now = new Map();
  for (const h of findNames(text, names)) {
    const key = h.ctx + "|" + h.word;
    now.set(key, (now.get(key) || 0) + 1);
  }
  let fresh = false;
  for (const [key, n] of now) if (n > (seen.get(key) || 0)) fresh = true;
  seen.clear();
  for (const [key, n] of now) seen.set(key, n);
  if (fresh && !baseline) chrome.runtime.sendMessage({ type: "heard", source: "captions", text: text.slice(-200) });
  baseline = false;
}, 700);

// Tell the extension when you join or leave a call.
let inCall = false;
every(() => {
  const now = !!document.querySelector('[aria-label*="Leave call" i]');
  if (now !== inCall) {
    chrome.runtime.sendMessage({ type: now ? "joined" : "left" });
    if (now) showPrompt(); else hidePrompt();
  }
  inCall = now;
}, 1000);
addEventListener("pagehide", () => { if (inCall) chrome.runtime.sendMessage({ type: "left" }); });

// In-page banner with buttons: used on join ("Start listening?") and after a ping ("Are you listening?").
let promptHost, promptTimer;
function hidePrompt() { clearTimeout(promptTimer); promptHost?.remove(); promptHost = null; }
function showBanner(text, buttons, autoHideMs) {
  hidePrompt();
  promptHost = document.createElement("div");
  const root = promptHost.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>
      .box { position: fixed; top: 16px; left: 50%; transform: translateX(-50%); z-index: 2147483647;
        display: flex; align-items: center; gap: 12px; padding: 10px 12px 10px 16px;
        background: #26211c; color: #f4efe9; border-radius: 12px; font: 14px/1.3 system-ui, sans-serif;
        box-shadow: 0 8px 24px rgba(0,0,0,.4); }
      b { font-weight: 600; }
      button { font: inherit; border: 0; border-radius: 8px; padding: 7px 12px; cursor: pointer; }
      .go { background: #f08a4b; color: #1a1612; font-weight: 600; }
      .no { background: transparent; color: #c9c0b6; }
    </style>
    <div class="box" role="dialog" aria-label="Name Ping"><span><b>Name Ping:</b> <span id="t"></span></span></div>`;
  root.getElementById("t").textContent = text;
  for (const b of buttons) {
    const btn = document.createElement("button");
    btn.className = b.cls; btn.textContent = b.label;
    btn.onclick = () => b.onClick(root);
    root.querySelector(".box").appendChild(btn);
  }
  document.documentElement.appendChild(promptHost);
  if (autoHideMs) promptTimer = setTimeout(hidePrompt, autoHideMs);
}
function showPrompt() {
  showBanner("Meeting started. Listen for your name?", [
    { label: "Start listening", cls: "go", onClick: async root => {
      const r = await chrome.runtime.sendMessage({ type: "openPopup" }).catch(() => null);
      if (r?.ok) return hidePrompt();
      root.getElementById("t").textContent = "Click the Name Ping icon in the toolbar, then Start listening.";
      root.querySelector(".go").remove();
    } },
    { label: "Not now", cls: "no", onClick: hidePrompt }
  ], 30000);
}
// After a ping: Yes = quiet for 2 minutes. No answer or No = it keeps ringing on every mention.
chrome.runtime.onMessage.addListener((m, _sender, reply) => {
  if (m.type !== "ask") return;
  reply({ shown: true });
  showBanner("Someone said your name. Are you listening?", [
    { label: "Yes, I'm here", cls: "go", onClick: () => { chrome.runtime.sendMessage({ type: "snooze" }); hidePrompt(); } },
    { label: "No", cls: "no", onClick: hidePrompt }
  ]);
});

// Small status box: shows what audio mode hears and what happened to each alert.
let pill, pillBody, pillTimer;
const pillState = {};
const esc = t => String(t || "").replace(/[<>&]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
function renderPill() {
  if (!pill) {
    pill = document.createElement("div");
    const root = pill.attachShadow({ mode: "closed" });
    root.innerHTML = `
      <style>#d { position: fixed; left: 16px; bottom: 96px; z-index: 2147483647; max-width: 340px;
        padding: 10px 12px; background: #26211c; color: #f4efe9; border-radius: 10px;
        font: 12px/1.45 system-ui, sans-serif; box-shadow: 0 6px 20px rgba(0,0,0,.4); }
        b { color: #f08a4b; } .e { color: #ff9b8a; }</style><div id="d"></div>`;
    pillBody = root.getElementById("d");
    document.documentElement.appendChild(pill);
  }
  const s = pillState, line = (k, v) => (v ? `<br>${k}: ${esc(v)}` : "");
  pillBody.innerHTML = "<b>Name Ping</b>" + line("Listening for", s.names) + line("Audio", s.audio) +
    line("Speech", s.rec) + line("Heard", s.heard) + line("Alerts requested", s.sent) + line("Last alert", s.note) +
    (s.err ? `<br><span class="e">${esc(s.err)}</span>` : "");
  clearTimeout(pillTimer);
  pillTimer = setTimeout(() => { pill?.remove(); pill = null; }, 7000);   // nothing new: hide
}
chrome.runtime.onMessage.addListener(m => {
  if (m.type === "status") { Object.assign(pillState, m); renderPill(); }
  if (m.type === "note") { pillState.note = m.text; renderPill(); }
});
