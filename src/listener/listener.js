// Source 2: the meeting tab's audio (works with captions off).
const status = t => (document.getElementById("status").textContent = t);
async function main() {
  const { names = "" } = await chrome.storage.local.get("names");
  if (!names.trim()) return status("Add your name in the popup first.");
  const id = new URLSearchParams(location.search).get("id");
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: id } }
  });
  // Capturing mutes the tab, so play the audio back to you.
  const ctx = new AudioContext();
  ctx.createMediaStreamSource(stream).connect(ctx.destination);
  const track = stream.getAudioTracks()[0];

  const rec = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
  rec.lang = "en-IN";
  rec.continuous = true;
  rec.interimResults = true;
  let counts = {}, fatal = false;
  rec.onresult = e => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const text = e.results[i][0].transcript;
      document.getElementById("heard").textContent = text.slice(-200);
      const n = countNames(text, names);
      if (n > (counts[i] || 0)) chrome.runtime.sendMessage({ type: "heard", source: "audio", text });
      counts[i] = n;
    }
  };
  rec.onerror = e => {
    if (["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"].includes(e.error)) fatal = true;
    if (e.error !== "no-speech") status("Speech error: " + e.error);
  };
  const start = () => { counts = {}; rec.start(track); status("Listening to the meeting audio"); };
  // Chrome stops recognition now and then, so restart while the meeting is open.
  rec.onend = () => { if (!fatal && track.readyState === "live") setTimeout(start, 300); };
  track.onended = () => status("Meeting audio ended.");
  start();
}
main().catch(e => status("Could not start: " + e.message));
