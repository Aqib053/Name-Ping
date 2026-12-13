// Source 2: the meeting tab's audio (works with captions off).
// This page shows each stage so a failure is easy to find:
// 1) is audio arriving?  2) is speech recognition running?  3) what did it hear?
const $ = id => document.getElementById(id);
const state = { sent: "", names: "", audio: "Starting", rec: "Waiting", heard: "", err: "" };
const say = (id, text) => { $(id).textContent = text; state[id] = text; send(); };
const fail = text => { $("err").textContent = text; state.err = text; send(); };
// Mirror the state onto the Meet tab, and repeat every 2s so the tab knows we are alive.
const send = () => chrome.runtime.sendMessage({ type: "status", ...state }).catch(() => {});
setInterval(send, 2000);

const ERRORS = {
  "not-allowed": "Chrome blocked speech recognition. If it asks for the microphone, click Allow.",
  "service-not-allowed": "Chrome blocked speech recognition for this page.",
  "network": "Chrome could not reach its speech service. Check your internet connection.",
  "language-not-supported": "Chrome does not support this language for speech recognition.",
  "audio-capture": "Chrome could not read the meeting audio."
};
const FATAL = ["not-allowed", "service-not-allowed", "language-not-supported", "audio-capture"];

function watchLevel(ctx, source) {
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  const started = Date.now();
  let heardSound = false;
  setInterval(() => {
    analyser.getByteTimeDomainData(data);
    let peak = 0;
    for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
    $("level").style.width = Math.min(100, peak * 2.2) + "%";
    if (peak > 3 && !heardSound) { heardSound = true; say("audio", "Receiving sound"); }
    if (!heardSound && Date.now() - started > 8000) say("audio", "Connected, but no sound yet. Is anyone speaking?");
  }, 120);
}

// Close this window when the meeting tab is gone, so no helper windows are left behind.
const closeSelf = () => chrome.windows.getCurrent().then(w => chrome.windows.remove(w.id)).catch(() => window.close());
const meetTab = +new URLSearchParams(location.search).get("tab");
if (meetTab) setInterval(() => chrome.tabs.get(meetTab).catch(closeSelf), 3000);

async function main() {
  const { names = "" } = await chrome.storage.local.get("names");
  if (!names.trim()) return fail("Add your name in the Name Ping popup first.");

  state.names = names;
  let id = new URLSearchParams(location.search).get("id"), stream;
  // Right after a reload or a restart, Chrome may still hold the tab for a few seconds. Wait and try again.
  for (let i = 0; ; i++) {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: id } } });
      break;
    } catch (e) {
      if (i >= 7) throw e;
      say("audio", "Waiting for Chrome to free the tab");
      await new Promise(r => setTimeout(r, 1000));
      const r = await chrome.runtime.sendMessage({ type: "newStreamId", tabId: meetTab }).catch(() => null);
      if (r?.id) id = r.id;                            // each try needs a fresh id
    }
  }
  say("audio", "Connected to the meeting tab");

  // Capturing mutes the tab, so play the audio back to you.
  const ctx = new AudioContext();
  const source = ctx.createMediaStreamSource(stream);
  source.connect(ctx.destination);
  await ctx.resume();
  watchLevel(ctx, source);
  const track = stream.getAudioTracks()[0];

  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) return fail("This Chrome has no speech recognition. Update Chrome to 139 or newer.");
  const rec = new Recognition();
  rec.lang = "en-IN";
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 5;          // also check the other guesses for your name
  // Ask Chrome to favour your names, where this version supports it (it is ignored otherwise).
  try {
    if (window.SpeechRecognitionPhrase && "phrases" in rec)
      rec.phrases = names.split(",").map(n => n.trim()).filter(Boolean).map(n => new SpeechRecognitionPhrase(n, 3.0));
  } catch {}

  let counts = {}, fatal = false;
  rec.onstart = () => say("rec", "Running");
  rec.onspeechstart = () => say("rec", "Hearing speech");
  rec.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const text = e.results[i][0].transcript;
      const n = Math.max(...Array.from(e.results[i], a => countNames(a.transcript, names)));
      say("heard", text.slice(-160) + (n ? "  [name found]" : ""));
      if (n > (counts[i] || 0)) {
        chrome.runtime.sendMessage({ type: "heard", source: "audio", text, tabId: meetTab }).catch(() => {});
        state.sent = (+state.sent || 0) + 1; send();
      }
      counts[i] = n;
    }
  };
  rec.onerror = e => {
    if (e.error === "no-speech" || e.error === "aborted") return;   // normal quiet moments
    if (FATAL.includes(e.error)) fatal = true;
    say("rec", "Error: " + e.error);
    fail(ERRORS[e.error] || "Speech recognition error: " + e.error);
  };
  const start = () => {
    counts = {};
    try { rec.start(track); }
    catch (e) { fatal = true; say("rec", "Could not start"); fail("start() failed: " + e.message + ". Chrome 139 or newer is needed."); }
  };
  // Chrome ends recognition now and then, so restart while the meeting is open.
  rec.onend = () => {
    if (fatal || track.readyState !== "live") return;
    say("rec", "Restarting");
    setTimeout(start, 300);
  };
  track.onended = () => { say("audio", "Meeting audio ended"); setTimeout(closeSelf, 1500); };
  say("rec", "Starting");
  start();
}
main().catch(e => {
  setTimeout(closeSelf, 8000);                         // do not leave a failed window behind
  say("audio", "Could not start");
  fail(/tab capture/i.test(e.message) ? "Chrome still holds an old capture of this tab. Refresh the Meet tab (Cmd+R) once, then press Start listening." : e.message);
});
