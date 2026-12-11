// Source 1: Meet captions (works only when captions are on).
let names = "", last = 0;
chrome.storage.local.get("names").then(d => (names = d.names || ""));
chrome.storage.onChanged.addListener(c => { if (c.names) names = c.names.newValue; });

// A hit is "new" if we have not seen the same words around it before.
const seen = new Set();
let baseline = true;           // first look at the captions only records history, it does not ring
setInterval(() => {
  const box = document.querySelector('[role="region"][aria-label*="aption" i]');
  if (!box || !names) { baseline = true; seen.clear(); return; }
  const text = box.innerText;
  let fresh = false;
  for (const h of findNames(text, names)) {
    const key = h.ctx + "|" + h.word;
    if (seen.has(key)) continue;
    seen.add(key);
    fresh = true;
  }
  if (fresh && !baseline) chrome.runtime.sendMessage({ type: "heard", source: "captions", text: text.slice(-200) });
  baseline = false;
  if (seen.size > 200) seen.clear();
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
