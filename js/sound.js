/* Letters to the Stars – sound.js : everything synthesised, no audio files */
window.Sound = (() => {
  let ac, master, windGain, on = false, timers = [];
  const mf = m => 440 * 2 ** ((m - 69) / 12);
  function noise(sec) {
    const b = ac.createBuffer(1, ac.sampleRate * sec, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b;
  }
  function init() {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    master = ac.createGain(); master.gain.value = 0;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
    const dl = ac.createDelay(); dl.delayTime.value = 0.42; const fb = ac.createGain(); fb.gain.value = 0.38;
    master.connect(lp); lp.connect(ac.destination); lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(ac.destination);
    [45, 52, 57, 64, 69].forEach((m, i) => { // warm pad
      const o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
      o.type = 'sine'; o.frequency.value = mf(m) * (1 + (i - 2) * 0.002); g.gain.value = 0.015;
      lfo.frequency.value = 0.04 + i * 0.027; lg.gain.value = 0.011; lfo.connect(lg).connect(g.gain);
      o.connect(g).connect(master); o.start(); lfo.start();
    });
    const n = ac.createBufferSource(); n.buffer = noise(4); n.loop = true; // soft night wind
    const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 0.6;
    windGain = ac.createGain(); windGain.gain.value = 0.006; n.connect(bp).connect(windGain).connect(master); n.start();
  }
  function bell(f, vol = 0.05, dur = 3, at = ac.currentTime, parts = [[1, 1], [2.01, 0.35], [3.98, 0.12]]) {
    parts.forEach(([h, a]) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f * h;
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol * a, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g).connect(master); o.start(at); o.stop(at + dur + 0.1);
    });
  }
  const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19];
  function sparkle() { if (!on) return; bell(mf(72 + SCALE[(Math.random() * SCALE.length) | 0]), 0.022, 3.5); timers.push(setTimeout(sparkle, 2500 + Math.random() * 6000)); }
  function furin() { if (!on) return; [0, 0.13, 0.3].forEach(d => Math.random() < 0.75 && bell(2300 + Math.random() * 800, 0.012, 1.6, ac.currentTime + d, [[1, 1], [2.76, 0.3]])); timers.push(setTimeout(furin, 9000 + Math.random() * 16000)); }
  return {
    get on() { return on; },
    toggle() {
      if (!ac) init(); on = !on;
      if (on) { ac.resume(); master.gain.setTargetAtTime(0.9, ac.currentTime, 1.5); sparkle(); furin(); }
      else { timers.forEach(clearTimeout); timers = []; master.gain.setTargetAtTime(0, ac.currentTime, 0.4); }
      return on;
    },
    wind(w) { if (on) windGain.gain.setTargetAtTime(0.004 + w * 0.02, ac.currentTime, 2); },
    chime() { if (!on) return; const t = ac.currentTime; [76, 79, 83, 88].forEach((m, i) => bell(mf(m), 0.05, 4, t + i * 0.12)); },
    hang() { if (!on) return; const t = ac.currentTime; bell(mf(81), 0.04, 2.5, t); bell(mf(88), 0.03, 2.5, t + 0.18); bell(2600, 0.015, 1.4, t + 0.05, [[1, 1], [2.76, 0.3]]); },
    whoosh() {
      if (!on) return; const t = ac.currentTime, n = ac.createBufferSource(); n.buffer = noise(2);
      const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(3000, t + 2);
      const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.6); g.gain.linearRampToValueAtTime(0, t + 2);
      n.connect(bp).connect(g).connect(master); n.start(t);
    },
    release() { if (!on) return; const t = ac.currentTime; [64, 67, 71, 74, 79].forEach((m, i) => bell(mf(m), 0.03, 2.5, t + i * 0.09)); },
    tick() { if (on) bell(mf(84 + SCALE[(Math.random() * 5) | 0]), 0.01, 1.2); },
    open() { if (on) bell(mf(69), 0.03, 2.5); },
  };
})();
