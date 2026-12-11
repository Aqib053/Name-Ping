function beep() {
  const ctx = new AudioContext();
  [0, 0.3, 0.6].forEach(t => {
    const o = ctx.createOscillator();
    o.frequency.value = 1000;
    o.connect(ctx.destination);
    o.start(ctx.currentTime + t);
    o.stop(ctx.currentTime + t + 0.2);
  });
  setTimeout(() => ctx.close(), 1200);
}
chrome.runtime.onMessage.addListener(m => { if (m.type === "beep") beep(); });
// The first message can arrive before this page is listening, so beep on load too.
beep();
