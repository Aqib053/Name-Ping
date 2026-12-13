// Runs inside the Meet page itself (page world), so it can see Meet's call connection.
// It collects the remote audio tracks (what other people say), mixes them, and runs
// speech recognition on the mix. content.js starts and stops it and shows the status.
(() => {
  // A newer copy (after an extension reload) takes over from an older one in the same page.
  const me = {};
  window.__namePingActive = me;
  const mine = () => window.__namePingActive === me;

  const tracks = window.__namePingTracks || (window.__namePingTracks = []);   // every remote audio track Meet has received
  const onTrack = new Set();
  const receivers = window.__namePingRecv || (window.__namePingRecv = new Map());   // track -> RTCRtpReceiver
  const addTrack = (t, receiver) => {
    if (!t || t.kind !== "audio") return;
    if (receiver) receivers.set(t, receiver);
    if (tracks.includes(t)) return;
    tracks.push(t);
    onTrack.forEach(f => f(t));
  };
  if (!window.__namePingPatched) {
    window.__namePingPatched = true;
    for (const key of ["RTCPeerConnection", "webkitRTCPeerConnection"]) {
      const Orig = window[key];
      if (!Orig) continue;
      const Patched = function (...args) {
        const pc = new Orig(...args);
        pc.addEventListener("track", e => window.__namePingAdd && window.__namePingAdd(e.track, e.receiver));
        return pc;
      };
      Patched.prototype = Orig.prototype;
      Object.setPrototypeOf(Patched, Orig);
      window[key] = Patched;
    }
  }
  window.__namePingAdd = (t, r) => { if (mine()) addTrack(t, r); };

  const emit = (type, obj) => window.dispatchEvent(new CustomEvent("np-" + type, { detail: JSON.stringify(obj) }));
  let eng = null;
  addEventListener("np-start", e => { if (mine()) start(String(e.detail || "")); });
  addEventListener("np-stop", () => { if (mine()) eng?.stop(); });

  function start(names) {
    emit("started", {});
    if (eng) return;
    const st = { names: names.split(",").map(n => n.trim()).filter(Boolean).join(", "), audio: "Waiting for meeting audio", rec: "Starting", heard: "", sent: "", src: "", lvl: "", rtp: "", peak: "", err: "" };
    const push = p => { Object.assign(st, p); emit("status", st); };
    const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Rec) return push({ rec: "", err: "This Chrome has no speech recognition." });

    const ctx = new AudioContext(), mix = ctx.createGain(), dest = ctx.createMediaStreamDestination();
    mix.connect(dest);
    ctx.resume().catch(() => {});
    const analyser = ctx.createAnalyser(); analyser.fftSize = 512; mix.connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    const meters = [];
    let maxLevel = 0, maxEnergy = 0;
    let connected = 0, heardSound = false, fatal = false, sent = 0, counts = {};

    const connect = t => {
      if (t.readyState === "ended") return;
      try {
        const stream = new MediaStream([t]);
        const a = new Audio(); a.volume = 0; a.srcObject = stream; a.play().catch(() => {});   // Chrome only feeds Web Audio from a remote stream that is attached to an element
        const src = ctx.createMediaStreamSource(stream);
        src.connect(mix);
        const an = ctx.createAnalyser(); an.fftSize = 512; src.connect(an);   // one meter per track, to see which one carries sound
        meters.push({ t, an, data: new Uint8Array(an.fftSize) });
        connected++;
      } catch {}
    };
    tracks.forEach(connect);
    onTrack.add(connect);

    const rec = new Rec();
    rec.lang = "en-IN"; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 3;
    rec.onstart = () => push({ rec: "Running" });
    rec.onspeechstart = () => push({ rec: "Hearing speech" });
    rec.onresult = e => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript;
        const n = Math.max(...Array.from(e.results[i], a => countNames(a.transcript, names)));
        push({ heard: text.slice(-160) + (n ? "  [name found]" : "") });
        if (n > (counts[i] || 0)) { emit("heard", { text }); push({ sent: String(++sent) }); }
        counts[i] = n;
      }
    };
    rec.onerror = e => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      if (/not-allowed|service-not-allowed|language-not-supported|audio-capture/.test(e.error)) fatal = true;
      push({ rec: "Error: " + e.error, err: "Speech recognition error: " + e.error });
    };
    const begin = () => { counts = {}; try { rec.start(dest.stream.getAudioTracks()[0]); } catch (err) { fatal = true; push({ err: "Could not start: " + err.message }); } };
    rec.onend = () => { if (!fatal && eng) setTimeout(begin, 300); };

    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(data);
      let peak = 0; for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
      if (ctx.state !== "running") ctx.resume().catch(() => {});
      const lvl = meters.map((m, i) => {
        m.an.getByteTimeDomainData(m.data);
        let pk = 0; for (const v of m.data) pk = Math.max(pk, Math.abs(v - 128));
        return `#${i + 1} ${m.t.readyState}${m.t.muted ? " muted" : ""} ${pk}`;
      }).join(" | ");
      Promise.all([...tracks.entries()].map(async ([i, t]) => {
        const r = receivers.get(t);
        if (!r) return `#${i + 1} no receiver`;
        try {
          const rep = await r.getStats();
          let line = `#${i + 1} no stats`;
          rep.forEach(x => { if (x.type === "inbound-rtp") line = `#${i + 1} pkts ${x.packetsReceived} level ${(x.audioLevel ?? 0).toFixed(3)} energy ${(x.totalAudioEnergy ?? 0).toFixed(3)}`; });
          return line;
        } catch { return `#${i + 1} stats error`; }
      })).then(rows => push({ rtp: rows.join(" | ") }));
      const p = { peak: `highest level so far ${maxLevel}`, src: `${tracks.length} meeting audio tracks seen, ${connected} connected, audio engine ${ctx.state}`, lvl };
      maxLevel = Math.max(maxLevel, peak, ...meters.map(m => { m.an.getByteTimeDomainData(m.data); let q = 0; for (const v of m.data) q = Math.max(q, Math.abs(v - 128)); return q; }));
      if (peak > 3 && !heardSound) { heardSound = true; p.audio = "Receiving sound"; }
      else if (!heardSound && connected) p.audio = "Connected, waiting for someone to speak";
      push(p);
    }, 1000);

    eng = {
      stop() {
        fatal = true; clearInterval(timer); onTrack.delete(connect); eng = null;
        try { rec.abort(); } catch {}
        ctx.close().catch(() => {});
        emit("status", { names: "", audio: "Not listening", rec: "", heard: "", sent: "", src: "", err: "" });
      }
    };
    begin();
    push({});
  }
})();
