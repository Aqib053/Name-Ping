// Source 1: Meet captions (works only when captions are on).
let names = "", last = 0;
chrome.storage.local.get("names").then(d => (names = d.names || ""));
chrome.storage.onChanged.addListener(c => { if (c.names) names = c.names.newValue; });

setInterval(() => {
  const box = document.querySelector('[role="region"][aria-label*="aption" i]');
  if (!box || !names) { last = 0; return; }
  const text = box.innerText;
  const n = countNames(text, names);
  if (n > last) chrome.runtime.sendMessage({ type: "heard", source: "captions", text: text.slice(-200) });
  last = n;
}, 700);

// Tell the extension when you join or leave a call.
let inCall = false;
setInterval(() => {
  const now = !!document.querySelector('[aria-label*="Leave call" i]');
  if (now !== inCall) chrome.runtime.sendMessage({ type: now ? "joined" : "left" });
  inCall = now;
}, 1000);
addEventListener("pagehide", () => { if (inCall) chrome.runtime.sendMessage({ type: "left" }); });
