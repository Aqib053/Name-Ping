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
    if (now) { showPrompt(); pillState.audio = "Not listening"; renderPill(); } else { hidePrompt(); inPage?.stop(); removeBubble(); }   // bubble lives for the whole call
  }
  inCall = now;
}, 1000);
addEventListener("pagehide", () => { try { if (inCall && alive()) chrome.runtime.sendMessage({ type: "left" }).catch(() => {}); } catch {} });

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
      try { await startInPage(); showBanner("Listening for your name.", [], 2500); }
      catch (e) { root.getElementById("t").textContent = e.message; root.querySelector(".go")?.remove(); }
    } },
    { label: "Not now", cls: "no", onClick: hidePrompt }
  ], 30000);
}

// Listen from inside the Meet page: use the meeting's own audio, so there is no tab capture,
// no toolbar click and no helper window.
let inPage = null;
async function startInPage() {
  if (inPage) return;
  const { names = "" } = await chrome.storage.local.get("names");
  const list = names.split(",").map(n => n.trim()).filter(Boolean);
  if (!list.length) throw new Error("Add your name in the Name Ping popup first.");
  const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) throw new Error("This Chrome has no speech recognition.");

  const ctx = new AudioContext(), mix = ctx.createGain(), dest = ctx.createMediaStreamDestination();
  mix.connect(dest);
  ctx.resume().catch(() => {});
  const analyser = ctx.createAnalyser(); analyser.fftSize = 512; mix.connect(analyser);
  const data = new Uint8Array(analyser.fftSize), seen = new Set();
  Object.assign(pillState, { names: list.join(", "), audio: "Waiting for meeting audio", rec: "Starting", heard: "", sent: "", err: "" });
  const show = patch => { Object.assign(pillState, patch); renderPill(); };

  const rec = new Rec();
  rec.lang = "en-IN"; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 3;
  let counts = {}, sent = 0, fatal = false;
  rec.onstart = () => show({ rec: "Running" });
  rec.onspeechstart = () => show({ rec: "Hearing speech" });
  rec.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const text = e.results[i][0].transcript;
      const n = Math.max(...Array.from(e.results[i], a => countNames(a.transcript, names)));
      show({ heard: text.slice(-160) + (n ? "  [name found]" : "") });
      if (n > (counts[i] || 0)) {
        chrome.runtime.sendMessage({ type: "heard", source: "audio", text }).catch(() => {});
        show({ sent: String(++sent) });
      }
      counts[i] = n;
    }
  };
  rec.onerror = e => {
    if (e.error === "no-speech" || e.error === "aborted") return;
    if (/not-allowed|service-not-allowed|language-not-supported|audio-capture/.test(e.error)) fatal = true;
    show({ rec: "Error: " + e.error, err: "Speech recognition error: " + e.error });
  };
  const begin = () => { counts = {}; try { rec.start(dest.stream.getAudioTracks()[0]); } catch (e) { fatal = true; show({ err: "Could not start: " + e.message }); } };
  rec.onend = () => { if (!fatal && inPage) setTimeout(begin, 300); };

  const stop = () => {
    clearInterval(timer);
    const was = inPage; inPage = null;
    if (was) { fatal = true; try { rec.abort(); } catch {} ctx.close().catch(() => {}); }
    for (const k of Object.keys(pillState)) delete pillState[k];
    pillState.audio = "Not listening"; renderPill();
  };
  // Every 1s: pick up meeting audio as people join, and show whether sound is arriving.
  let heardSound = false;
  const timer = setInterval(() => {
    if (!alive()) return stop();
    const els = [...document.querySelectorAll("audio, video")];
    for (const el of els) {
      if (el.muted) continue;
      // Meet usually sets srcObject; fall back to captureStream() for other kinds of media.
      const st = el.srcObject instanceof MediaStream ? el.srcObject : (!el.paused && el.captureStream ? el.captureStream() : null);
      if (!st) continue;
      for (const t of st.getAudioTracks()) {
        if (seen.has(t.id)) continue;
        seen.add(t.id);
        ctx.createMediaStreamSource(new MediaStream([t])).connect(mix);
      }
    }
    pillState.src = `${els.length} media elements, ${seen.size} audio tracks`;
    analyser.getByteTimeDomainData(data);
    let peak = 0; for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
    if (peak > 3 && !heardSound) { heardSound = true; show({ audio: "Receiving sound" }); }
    else if (!heardSound && seen.size) show({ audio: "Connected, waiting for someone to speak" });
  }, 1000);
  inPage = { stop };
  begin();
  renderPill();
}
chrome.runtime.onMessage.addListener((m, _s, reply) => {
  if (m.type === "startInPage") { startInPage().then(() => reply({ ok: true }), e => reply({ ok: false, error: e.message })); return true; }
  if (m.type === "stopInPage") { inPage?.stop(); reply({ ok: true }); }
  if (m.type === "inPageStatus") reply({ on: !!inPage });
});
// After a ping: Yes = quiet for 2 minutes. No answer or No = it keeps ringing on every mention.
chrome.runtime.onMessage.addListener((m, _sender, reply) => {
  if (m.type !== "ask") return;
  reply({ shown: true });
  showBanner("Someone said your name. Are you listening?", [
    { label: "Yes, I'm here", cls: "go", onClick: () => { chrome.runtime.sendMessage({ type: "snooze" }); hidePrompt(); } },
    { label: "No", cls: "no", onClick: hidePrompt }
  ]);
});

// Floating Name Ping bubble (like iPhone AssistiveTouch): small, drag it to either side, click to open details.
let bubble, wrap, panelEl, dotEl, bubbleTimer, isOpen = false, ringTimer;
let pos = { side: "left", top: null };
const pillState = {};
chrome.storage.local.get("bubblePos").then(d => { if (d.bubblePos) { pos = d.bubblePos; place(); } });
const esc = t => String(t || "").replace(/[<>&]/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" }[c]));

function place() {
  if (!wrap) return;
  const top = Math.min(Math.max(pos.top ?? innerHeight - 200, 8), innerHeight - 56);
  wrap.style.top = top + "px";
  wrap.style.left = pos.side === "left" ? "8px" : "auto";
  wrap.style.right = pos.side === "right" ? "8px" : "auto";
  wrap.style.flexDirection = pos.side === "left" ? "row" : "row-reverse";
}
function makeBubble() {
  bubble = document.createElement("div");
  const root = bubble.attachShadow({ mode: "closed" });
  root.innerHTML = `
    <style>
      #w { position: fixed; z-index: 2147483647; display: flex; align-items: flex-start; gap: 8px; font: 12px/1.45 system-ui, sans-serif; }
      #b { width: 44px; height: 44px; border-radius: 50%; border: 0; padding: 0; cursor: grab; position: relative;
        background: #26211c; box-shadow: 0 4px 14px rgba(0,0,0,.45); touch-action: none; flex: none; }
      #b svg { width: 22px; height: 22px; margin: 11px; fill: #f08a4b; }
      #dot { position: absolute; right: 2px; top: 2px; width: 10px; height: 10px; border-radius: 50%; background: #7c746b; border: 2px solid #26211c; }
      #dot.ok { background: #5fbf7a; } #dot.err { background: #ff6b5a; }
      #b.ring { animation: ring .5s ease-in-out 6; }
      @keyframes ring { 0%,100% { transform: scale(1); } 50% { transform: scale(1.18); } }
      #p { display: none; max-width: 300px; padding: 10px 12px; background: #26211c; color: #f4efe9; border-radius: 10px; box-shadow: 0 6px 20px rgba(0,0,0,.4); }
      #p.open { display: block; }
      b { color: #f08a4b; } .e { color: #ff9b8a; }
    </style>
    <div id="w"><button id="b" aria-label="Name Ping"><svg viewBox="0 0 24 24"><rect x="3" y="10" width="2.6" height="4" rx="1.3"/><rect x="7.6" y="6" width="2.6" height="12" rx="1.3"/><rect x="12.2" y="3" width="2.6" height="18" rx="1.3"/><rect x="16.8" y="8" width="2.6" height="8" rx="1.3"/></svg><span id="dot"></span></button><div id="p"></div></div>`;
  wrap = root.getElementById("w"); panelEl = root.getElementById("p"); dotEl = root.getElementById("dot");
  const btn = root.getElementById("b");
  let start = null, dragged = false;
  btn.onpointerdown = e => { start = { x: e.clientX, y: e.clientY }; dragged = false; btn.setPointerCapture(e.pointerId); btn.style.cursor = "grabbing"; };
  btn.onpointermove = e => {
    if (!start) return;
    if (Math.abs(e.clientX - start.x) + Math.abs(e.clientY - start.y) > 6) dragged = true;
    if (!dragged) return;
    wrap.style.left = e.clientX - 22 + "px"; wrap.style.right = "auto"; wrap.style.top = e.clientY - 22 + "px";
  };
  btn.onpointerup = e => {
    btn.style.cursor = "grab";
    if (dragged) {                                   // snap to the nearest side
      pos = { side: e.clientX < innerWidth / 2 ? "left" : "right", top: e.clientY - 22 };
      place(); chrome.storage.local.set({ bubblePos: pos });
    } else { isOpen = !isOpen; panelEl.classList.toggle("open", isOpen); }
    start = null;
  };
  document.documentElement.appendChild(bubble);
  place();
}
function removeBubble() { clearTimeout(bubbleTimer); bubble?.remove(); bubble = null; isOpen = false; for (const k of Object.keys(pillState)) delete pillState[k]; }
function renderPill() {
  if (!bubble) makeBubble();
  const s = pillState, line = (k, v) => (v ? `<br>${k}: ${esc(v)}` : "");
  panelEl.innerHTML = "<b>Name Ping</b>" + line("Listening for", s.names) + line("Audio", s.audio) + line("Found", s.src) +
    line("Speech", s.rec) + line("Heard", s.heard) + line("Alerts requested", s.sent) + line("Last alert", s.note) +
    (s.err ? `<br><span class="e">${esc(s.err)}</span>` : "") +
    `<br><button id="go" style="margin-top:8px;font:inherit;border:0;border-radius:8px;padding:6px 10px;cursor:pointer;background:#f08a4b;color:#1a1612;font-weight:600">${inPage ? "Stop listening" : "Start listening"}</button>`;
  panelEl.querySelector("#go").onclick = () => { if (inPage) inPage.stop(); else startInPage().catch(e => { pillState.err = e.message; renderPill(); }); };
  dotEl.className = s.err ? "err" : (/Receiving|Hearing|Running/.test((s.audio || "") + (s.rec || "")) ? "ok" : "");
  clearTimeout(bubbleTimer);
  // No heartbeat for 7s means the listener stopped: keep the bubble, show "Not listening".
  bubbleTimer = setTimeout(() => { if (inPage) return; for (const k of Object.keys(pillState)) delete pillState[k]; pillState.audio = "Not listening"; renderPill(); }, 7000);
}
function ringBubble() {
  wrap?.querySelector("#b")?.classList.add("ring");
  clearTimeout(ringTimer);
  ringTimer = setTimeout(() => wrap?.querySelector("#b")?.classList.remove("ring"), 3500);
}
chrome.runtime.onMessage.addListener(m => {
  if (m.type === "status") { Object.assign(pillState, m); renderPill(); }
  if (m.type === "note") { pillState.note = m.text; renderPill(); ringBubble(); }
});
