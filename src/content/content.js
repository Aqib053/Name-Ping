// Source 1: Meet captions (works only when captions are on).
let names = "", last = 0;
chrome.storage.local.get("names").then(d => (names = d.names || ""));
chrome.storage.onChanged.addListener(c => { if (c.names) names = c.names.newValue; });

// A hit is "new" when that exact phrase shows up more times than we saw before,
// so "Hi Varun. Hi Varun." rings twice, not once.
const seen = new Map();
let baseline = true;           // first look at the captions only records history, it does not ring
setInterval(() => {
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
setInterval(() => {
  const now = !!document.querySelector('[aria-label*="Leave call" i]');
  if (now !== inCall) {
    chrome.runtime.sendMessage({ type: now ? "joined" : "left" });
    if (now) showPrompt(); else hidePrompt();
  }
  inCall = now;
}, 1000);
addEventListener("pagehide", () => { if (inCall) chrome.runtime.sendMessage({ type: "left" }); });

// In-page prompt shown when you join: asks if you want Name Ping to listen.
let promptHost;
function hidePrompt() { promptHost?.remove(); promptHost = null; }
function showPrompt() {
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
    <div class="box" role="dialog" aria-label="Name Ping">
      <span><b>Name Ping:</b> <span id="t">Meeting started. Listen for your name?</span></span>
      <button class="go" id="go">Start listening</button>
      <button class="no" id="no">Not now</button>
    </div>`;
  root.getElementById("no").onclick = hidePrompt;
  root.getElementById("go").onclick = async () => {
    const r = await chrome.runtime.sendMessage({ type: "openPopup" }).catch(() => null);
    if (r?.ok) return hidePrompt();
    root.getElementById("t").textContent = "Click the Name Ping icon in the toolbar, then Start listening.";
    root.getElementById("go").remove();
  };
  document.documentElement.appendChild(promptHost);
  setTimeout(hidePrompt, 30000);
}

// Small status pill while audio mode runs, so you can see what it hears.
let pill, pillBody, pillTimer;
const esc = t => String(t || "").replace(/[<>&]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));
chrome.runtime.onMessage.addListener(m => {
  if (m.type !== "status") return;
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
  pillBody.innerHTML = `<b>Name Ping audio</b><br>Audio: ${esc(m.audio)}<br>Speech: ${esc(m.rec)}<br>Heard: ${esc(m.heard) || "nothing yet"}` +
    (m.err ? `<br><span class="e">${esc(m.err)}</span>` : "");
  clearTimeout(pillTimer);
  pillTimer = setTimeout(() => { pill?.remove(); pill = null; }, 7000);   // listener stopped
});
