// Lantern Depths — synthesized WebAudio, no audio files.
//
// Soft stone footsteps, a rising chime per Sun Shard, a deep gate rumble,
// a breathy wisp warning when one hunts nearby, and a small win arpeggio.
// The context is created lazily on the first user gesture; M mutes.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let lastStep = 0;
  let lastNear = 0;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      return true;
    } catch { return false; }
  }
  window.addEventListener('pointerdown', ensure, { passive: true });
  window.addEventListener('keydown', ensure);

  function tone(freq, dur, type = 'sine', gain = 0.2, slideTo = null, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noise(dur, gain, filterFreq, delay = 0) {
    if (!ensure()) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = filterFreq;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(filter).connect(g).connect(master);
    src.start(t0);
  }

  return {
    setMuted(v) { muted = v; if (master) master.gain.value = v ? 0 : 0.5; },
    start() { tone(392, 0.35, 'triangle', 0.16); tone(587, 0.45, 'triangle', 0.14, null, 0.12); },
    click() { tone(880, 0.07, 'sine', 0.08); },
    flare() { tone(523, 0.55, 'triangle', 0.16, 1047); noise(0.4, 0.06, 2400); },
    step() {
      const now = performance.now();
      if (now - lastStep < 240) return;
      lastStep = now;
      noise(0.07, 0.05, 700);
    },
    shard(n) {
      const base = 660 + n * 110;
      tone(base, 0.5, 'sine', 0.22);
      tone(base * 1.5, 0.65, 'sine', 0.16, null, 0.09);
      tone(base * 2, 0.8, 'triangle', 0.1, null, 0.18);
    },
    gate() {
      tone(98, 1.4, 'sawtooth', 0.12, 196);
      noise(1.1, 0.14, 320);
      tone(523, 0.9, 'triangle', 0.16, null, 0.35);
      tone(784, 1.1, 'triangle', 0.14, null, 0.55);
    },
    wispNear() {
      const now = performance.now();
      if (now - lastNear < 1400) return;
      lastNear = now;
      tone(1175, 0.7, 'sine', 0.045, 1568);
    },
    wispHit() { tone(740, 0.5, 'sine', 0.2, 220); noise(0.35, 0.12, 900); },
    win() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.7, 'triangle', 0.18, null, i * 0.14));
      tone(1319, 1.1, 'sine', 0.14, null, 0.6);
    },
  };
}
