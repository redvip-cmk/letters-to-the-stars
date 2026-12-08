/* Letters to the Stars – scene.js (v3)
   2D layer over the WebGL sky: two pixel-art friends kneel by a small pixel fire on a hill and kindle each wish into the sky,
   wish stars (halo, rotating spikes, orbits, glints, threads), comets, meteor showers,
   glints, fireflies, glowing flowers, rising motes, cursor stardust, UI. */
(() => {
  const $ = s => document.querySelector(s);
  const fx = $('#fx'), ctx = fx.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
  const FPS = mobile || reduce ? 30 : 60;
  const TAU = Math.PI * 2;
  const TINTS = { Gold: '#ffe3a3', Rose: '#ffb3c8', Blue: '#a9c8ff', Violet: '#cfb3ff', Mint: '#b4ffe0', White: '#f4f4ff' };

  // ---------- old stars: original short letters written for this sky ----------
  const OLD = [
    { to: 'whoever finds this', body: 'I was here once, on this same hill, under this same sky.\nI hope the night is kind to you.', from: 'a traveller', u: 0.09, v: 0.34 },
    { to: 'my younger self', body: 'You worried about so many things that never happened.\nThe good things came quietly. Keep the window open.', from: 'you, later', u: 0.31, v: 0.2 },
    { to: 'the sea', body: 'Thank you for every evening you let me sit and say nothing.', from: '', u: 0.47, v: 0.4 },
    { to: 'Mother', body: 'I still make the soup the way you did.\nIt never tastes the same, and that is all right.', from: 'your son', u: 0.2, v: 0.52 },
    { to: 'the one who left', body: 'I forgive you. I am still learning how to forgive myself.', from: '', u: 0.6, v: 0.24 },
    { to: 'tomorrow', body: 'Please be a little gentler than today.', from: 'someone tired', u: 0.38, v: 0.58 },
    { to: 'this tree', body: 'Bloom again next spring.\nI will come back to see you.', from: '', u: 0.86, v: 0.45 },
    { to: 'everyone I love', body: 'Sleep well tonight.\nWake up gently.', from: '', u: 0.72, v: 0.12 },
    { to: 'myself', body: 'Be a little braver this year.', from: '', u: 0.92, v: 0.28 },
  ].map((o, i) => ({ ...o, id: 'old-' + i, old: true, tint: '#ffe3a3', date: null }));

  const S = { W: 0, H: 0, dpr: 1, k: 1, letters: [], hover: null,
    lines: localStorage.getItem('lts-lines') === '1', flights: [], bursts: [], sparks: [], t: 0,
    mouse: [0, 0], sm: [0, 0], wind: 0.3, castT: -99, threads: [], threadsDirty: true };

  // ---------- helpers ----------
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rgba = (h, a) => { const c = hex(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const hash = str => { let x = 2166136261; for (let i = 0; i < str.length; i++) { x ^= str.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return (x % 100003) / 100003; };
  const ease = q => q <= 0 ? 0 : q >= 1 ? 1 : q * q * (3 - 2 * q);
  const lerp = (a, b, q) => a + (b - a) * q;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; };
  const SPR = {}, SPK = {};
  function spr(col) {
    if (SPR[col]) return SPR[col];
    const c = mk(64, 64), g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, rgba(col, 1)); gr.addColorStop(0.18, rgba(col, 0.42)); gr.addColorStop(0.5, rgba(col, 0.1)); gr.addColorStop(1, rgba(col, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return (SPR[col] = c);
  }
  function spike(col) { // pre-rendered tapered 8-point star flare
    if (SPK[col]) return SPK[col];
    const n = 128, c = mk(n, n), g = c.getContext('2d'); g.translate(n / 2, n / 2);
    const ray = (len, w, a) => {
      const gr = g.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, rgba(col, a)); gr.addColorStop(0.35, rgba(col, a * 0.35)); gr.addColorStop(1, rgba(col, 0));
      g.fillStyle = gr; g.beginPath(); g.moveTo(0, -w); g.lineTo(len, 0); g.lineTo(0, w); g.fill();
    };
    for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * Math.PI / 2); ray(n / 2, 1.6, 0.95); g.restore(); }
    for (let i = 0; i < 4; i++) { g.save(); g.rotate(Math.PI / 4 + i * Math.PI / 2); ray(n / 4, 1.1, 0.55); g.restore(); }
    return (SPK[col] = c);
  }
  const glow = (col, x, y, r, a) => { if (a <= 0.003) return; ctx.globalAlpha = Math.min(1, a); ctx.drawImage(spr(col), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; };
  const flare = (col, x, y, r, rot, a) => { if (a <= 0.003) return; ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = Math.min(1, a); ctx.drawImage(spike(col), -r, -r, r * 2, r * 2); ctx.restore(); ctx.globalAlpha = 1; };

  // ---------- geometry ----------
  const narrow = () => S.W < 700;
  const crestX = () => S.W * (narrow() ? 0.5 : 0.64);
  const horizonY = x => S.H * (0.865 - 0.065 * Math.exp(-(((x - crestX()) / S.W) ** 2) / 0.05) - 0.012 * Math.sin(x / S.W * 6 + 1));
  const pos = l => [l.u * S.W - S.sm[0] * 6, l.v * S.H - S.sm[1] * 6];

  let ground, flowers = [], flies = [], motes = [], dust = [];
  function layout() {
    S.dpr = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2);
    S.W = innerWidth; S.H = innerHeight;
    S.k = Math.max(0.8, Math.min(1.35, Math.min(S.W, S.H) / 760));
    fx.width = S.W * S.dpr; fx.height = S.H * S.dpr; ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    S.moon = { x: S.W * (narrow() ? 0.2 : 0.13), y: S.H * (narrow() ? 0.2 : 0.2), r: Math.min(S.W, S.H) * 0.032 };
    S.gal = { x: S.W * (narrow() ? 0.76 : 0.86), y: S.H * (narrow() ? 0.33 : 0.2), r: Math.min(S.W, S.H) * 0.075 };
    const cx = crestX(); S.couple = { x: cx, y: horizonY(cx) + 3 };
    ground = mk(S.W * S.dpr, S.H * S.dpr); const c = ground.getContext('2d'); c.scale(S.dpr, S.dpr); drawHill(c);
    initParticles(); S.threadsDirty = true;
    if (window.SkyGL) SkyGL.resize(S.W, S.H, Math.min(devicePixelRatio || 1, mobile ? 1.25 : 1.5));
  }

  function drawHill(c) {
    const { W, H, k } = S;
    c.fillStyle = '#100e28'; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W; x += 6) c.lineTo(x, H * 0.885 - Math.sin(x / W * 9) * H * 0.013 - Math.sin(x / W * 23 + 2) * H * 0.006);
    c.lineTo(W, H); c.fill();
    const mg = c.createLinearGradient(0, H * 0.8, 0, H * 0.93);
    mg.addColorStop(0, 'rgba(150,120,210,0)'); mg.addColorStop(0.6, 'rgba(150,120,210,0.12)'); mg.addColorStop(1, 'rgba(150,120,210,0)');
    c.fillStyle = mg; c.fillRect(0, H * 0.8, W, H * 0.13);
    const g = c.createLinearGradient(0, H * 0.76, 0, H); g.addColorStop(0, '#0b0922'); g.addColorStop(1, '#03020c');
    c.fillStyle = g; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W; x += 3) c.lineTo(x, horizonY(x));
    c.lineTo(W, H); c.fill();
    c.strokeStyle = 'rgba(185,175,255,0.2)'; c.lineWidth = 1; c.beginPath();
    for (let x = 0; x <= W; x += 3) x ? c.lineTo(x, horizonY(x) + 0.5) : c.moveTo(x, horizonY(x) + 0.5); c.stroke();
    c.strokeStyle = '#08061b'; seed = 9;
    for (let x = 0; x < W; x += 2) {
      const y = horizonY(x); if (rnd() < 0.55) { c.lineWidth = 1; c.beginPath(); c.moveTo(x, y + 2); c.quadraticCurveTo(x + (rnd() - 0.5) * 3, y - 3 * k, x + (rnd() - 0.5) * 6, y - (2 + rnd() * 8) * k); c.stroke(); }
    }
    // small stems for the glowing flowers
    seed = 15; flowers = [];
    for (let i = 0; i < (mobile ? 40 : 80); i++) {
      const x = rnd() * W, y = horizonY(x) + 4 + rnd() * (H - horizonY(x)) * 0.35, hh = (4 + rnd() * 8) * k;
      if (Math.abs(x - S.couple.x) < 75 * k && y < S.couple.y + 10) continue;
      c.strokeStyle = '#0c0a24'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 3, y - hh); c.stroke();
      flowers.push({ x, y: y - hh, ph: rnd() * TAU, sp: 0.4 + rnd() * 0.8, c: ['#9ab8ff', '#cfa8ff', '#9fffe0', '#ffc4e0'][(rnd() * 4) | 0], r: (1 + rnd()) * k });
    }
  }

  function initParticles() {
    const nF = mobile ? 20 : 42;
    flies = Array.from({ length: nF }, () => {
      const x = Math.random() * S.W, y = horizonY(x) - 10 - Math.random() * S.H * 0.18;
      return { x, y, hx: x, hy: y, ph: Math.random() * TAU, sp: 0.5 + Math.random(), r: (1.3 + Math.random()) * S.k };
    });
    motes = Array.from({ length: mobile ? 14 : 30 }, () => newMote(true));
  }
  function newMote(any) {
    const x = Math.random() * S.W, y0 = horizonY(x);
    return { x, y: any ? y0 - Math.random() * S.H * 0.5 : y0, y0, vy: 6 + Math.random() * 10, ph: Math.random() * TAU, c: Math.random() < 0.5 ? '#cfe0ff' : '#e6d4ff' };
  }

  // ---------- letters ----------
  function normalise(l) {
    if (typeof l.u !== 'number' || typeof l.v !== 'number' || isNaN(l.u) || isNaN(l.v)) { l.u = 0.06 + hash(l.id + 'u') * 0.88; l.v = 0.08 + hash(l.id + 'v') * 0.5; }
    l.h = hash(l.id); return l;
  }
  S.letters = OLD.map(normalise);
  const recent = l => l.date && Date.now() - l.date < 864e5;

  function buildThreads() {
    const L = S.letters.filter(l => !l.pending), maxD = Math.min(S.W, S.H) * 0.2, pairs = [];
    for (let i = 0; i < L.length; i++) {
      const near = [];
      for (let j = 0; j < L.length; j++) if (i !== j) {
        const d = Math.hypot((L[i].u - L[j].u) * S.W, (L[i].v - L[j].v) * S.H); if (d < maxD) near.push([d, j]);
      }
      near.sort((a, b) => a[0] - b[0]).slice(0, 2).forEach(([d, j]) => { if (i < j || !pairs.some(p => p.a === L[j] && p.b === L[i])) pairs.push({ a: L[i], b: L[j], d, s: hash(L[i].id + L[j].id) }); });
    }
    S.threads = pairs; S.threadsDirty = false;
  }

  // ---------- sky events ----------
  const meteors = []; let nextMeteor = 4, shower = null, nextShower = 120 + Math.random() * 120;
  let comet = null, nextComet = 35 + Math.random() * 40, glints = [], nextGlint = 0.5;
  let aurora = 0, auroraOn = false, auroraT = 30 + Math.random() * 50;
  const moonPhase = () => { const syn = 29.530588853, age = ((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % syn; return Math.min(TAU - 0.95, Math.max(0.95, age / syn * TAU)); };
  let phase = moonPhase(); setInterval(() => phase = moonPhase(), 600000);
  function spawnMeteor(x, y, a, sp, bright) { meteors.push({ x, y, a, l: 0, s: sp, b: bright, len: 90 + Math.random() * 90 }); }

  function drawSkyEvents(t, dt) {
    const { W, H } = S;
    // meteors + showers
    nextMeteor -= dt; nextShower -= dt;
    if (nextMeteor < 0) { spawnMeteor(W * (0.1 + Math.random() * 0.6), H * (0.04 + Math.random() * 0.25), 0.3 + Math.random() * 0.5, 0.6 + Math.random() * 0.7, 1); nextMeteor = 6 + Math.random() * 14; }
    if (nextShower < 0 && !shower) { shower = { t: 0, rx: W * (0.2 + Math.random() * 0.3), ry: H * 0.08, n: 0 }; nextShower = 180 + Math.random() * 200; }
    if (shower) {
      shower.t += dt;
      if (shower.n < shower.t / 0.32 && shower.t < 8) { shower.n++; const a = 0.35 + Math.random() * 0.9; spawnMeteor(shower.rx + Math.cos(a) * 30, shower.ry + Math.sin(a) * 30, a, 0.8 + Math.random() * 0.8, 0.6 + Math.random() * 0.4); }
      if (shower.t > 9) shower = null;
    }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i]; m.l += dt * m.s; const q = m.l, dx = Math.cos(m.a), dy = Math.sin(m.a);
      const x = m.x + dx * q * W * 0.32, y = m.y + dy * q * W * 0.32, al = Math.sin(Math.min(1, q) * Math.PI) * m.b;
      const g = ctx.createLinearGradient(x, y, x - dx * m.len, y - dy * m.len);
      g.addColorStop(0, `rgba(255,255,255,${al})`); g.addColorStop(0.25, `rgba(180,205,255,${al * 0.4})`); g.addColorStop(1, 'rgba(160,120,255,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - dx * m.len, y - dy * m.len); ctx.stroke();
      glow('#dfe8ff', x, y, 10, al * 0.9);
      if (q > 1) meteors.splice(i, 1);
    }
    // comet: slow, long dust tail + blue ion tail
    nextComet -= dt;
    if (!comet && nextComet < 0) { const ltr = Math.random() < 0.5; comet = { t: 0, dur: 55 + Math.random() * 25, ltr, y0: H * (0.12 + Math.random() * 0.2), y1: H * (0.06 + Math.random() * 0.25) }; nextComet = 160 + Math.random() * 160; }
    if (comet) {
      comet.t += dt; const q = comet.t / comet.dur, sgn = comet.ltr ? 1 : -1;
      const x = comet.ltr ? lerp(-0.1 * W, 1.1 * W, q) : lerp(1.1 * W, -0.1 * W, q), y = lerp(comet.y0, comet.y1, q) - Math.sin(q * Math.PI) * H * 0.05;
      const fade = Math.min(1, q * 8, (1 - q) * 8);
      for (let i = 30; i >= 1; i--) { const d = i * 7 * S.k; glow('#fff1d6', x - sgn * d, y - i * i * 0.05 - d * 0.08, 4 + i * 0.9, fade * 0.16 * (1 - i / 32)); }
      const ig = ctx.createLinearGradient(x, y, x - sgn * 320 * S.k, y - 30 * S.k);
      ig.addColorStop(0, `rgba(140,190,255,${0.45 * fade})`); ig.addColorStop(1, 'rgba(140,190,255,0)');
      ctx.strokeStyle = ig; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - sgn * 320 * S.k, y - 30 * S.k); ctx.stroke();
      glow('#d8ecff', x, y, 22 * S.k, fade * 0.7); glow('#ffffff', x, y, 4 * S.k, fade);
      if (q >= 1) comet = null;
    }
    // random diffraction glints across the sky
    nextGlint -= dt;
    if (nextGlint < 0 && glints.length < 4) { const x = Math.random() * W, y = Math.random() * H * 0.7; if (y < horizonY(x) - 40) glints.push({ x, y, t: 0, r: (10 + Math.random() * 16) * S.k, rot: Math.random() * 0.5, c: ['#ffffff', '#cfe0ff', '#ffe6cf', '#e6d4ff'][(Math.random() * 4) | 0] }); nextGlint = 0.4 + Math.random() * 1.2; }
    for (let i = glints.length - 1; i >= 0; i--) { const gl = glints[i]; gl.t += dt / 1.1; const a = Math.sin(Math.min(1, gl.t) * Math.PI) ** 2; flare(gl.c, gl.x, gl.y, gl.r, gl.rot, a * 0.8); glow(gl.c, gl.x, gl.y, 3, a); if (gl.t >= 1) glints.splice(i, 1); }
  }

  // ---------- wish stars ----------
  function drawWish(l, t) {
    const [x, y] = pos(l), hov = S.hover === l, now = performance.now();
    const born = l.born ? Math.min(1, (now - l.born) / 2200) : 1, bs = l.born ? 1 + Math.max(0, 1 - born) * 1.2 : 1;
    const pulse = 0.82 + 0.18 * Math.sin(t * (0.8 + l.h) + l.h * 40);
    const base = (l.old ? 0.8 : 1) * pulse * born, r = (l.old ? 2.2 : 3.1) * (hov ? 1.4 : 1) * bs * S.k;
    glow(l.tint, x, y, r * 18, base * 0.3);                              // wide halo
    glow(l.tint, x, y, r * 6, base * 0.9); glow('#ffffff', x, y, r * 2.2, base * 0.8);                               // inner halo
    flare(l.tint, x, y, r * 11 * (0.9 + 0.1 * pulse), t * 0.06 * (l.h > 0.5 ? 1 : -1) + l.h * 3, base * 0.85);
    // occasional anamorphic glint
    const gp = (t / (6 + l.h * 8) + l.h) % 1, ga = gp < 0.08 ? Math.sin(gp / 0.08 * Math.PI) : 0;
    if (ga > 0) { ctx.save(); ctx.translate(x, y); ctx.scale(5, 0.35); glow(l.tint, 0, 0, r * 5, ga * 0.6 * born); ctx.restore(); flare('#ffffff', x, y, r * 14, 0, ga * 0.5); }
    // orbit ring with tiny satellites (your stars, new stars, hovered)
    if ((l.mine || recent(l) || hov) && !reduce) {
      const R = r * 6.5, tilt = l.h * 3, sq = 0.35;
      ctx.save(); ctx.translate(x, y); ctx.rotate(tilt);
      ctx.strokeStyle = rgba(l.tint, 0.18 * born); ctx.lineWidth = 0.7; ctx.beginPath(); ctx.ellipse(0, 0, R, R * sq, 0, 0, TAU); ctx.stroke();
      for (let i = 0; i < 2; i++) { const a = t * (0.9 + i * 0.4) + l.h * 9 + i * Math.PI; glow('#ffffff', Math.cos(a) * R, Math.sin(a) * R * sq, 3.5, 0.8 * born); }
      ctx.restore();
    }
    if (hov) { for (let i = 0; i < 2; i++) { const q = ((t * 0.7) + i / 2) % 1; ctx.strokeStyle = rgba(l.tint, (1 - q) * 0.45); ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(x, y, r * 3 + q * 34, 0, TAU); ctx.stroke(); } }
    ctx.fillStyle = `rgba(255,255,255,${Math.min(1, base + 0.1)})`; ctx.beginPath(); ctx.arc(x, y, r * 0.7, 0, TAU); ctx.fill();
  }

  // ---------- two friends by a small fire (pixel art) ----------
  // 20x20 sprites facing right, drawn at an integer scale with smoothing off. Fire-side rim light
  // is generated from the sprite edges. 'L' cells are long hair (only for the second friend).
  const POSES = {
    lean: [
      '....................', '....................', '....................', '....................',
      '..........HHHH......', '.........HHHHHH.....', '........LHHHHSSS....', '........LHHHSSSS....',
      '........LLHHSSS.....', '.......LLCCCSS......', '......CCCCCCCC......', '.....CCCCCCCCCC.....',
      '.....CCCCCCCCCCCC...', '....CCCCCCCCCCCCSS..', '....CCCCCCCC....SS..', '...PPPPPPPPP........',
      '..PPPPPPPPPPPP......', '..PPPPPPPPPPPPP.....', '.BBPPPPPPPPPPPP.....', 'BBBPPPPPPPPPPPP.....'],
    blow: [
      '....................', '....................', '....................', '....................',
      '....................', '..........HHHH......', '.........HHHHHH.....', '........LHHHHHSSS...',
      '........LHHHHSSSS...', '........LLHHHSSS....', '.......LLCCCCSS.....', '......CCCCCCCCC.....',
      '.....CCCCCCCCCCCC...', '....CCCCCCCCCCCCSS..', '....CCCCCCCC....SS..', '...PPPPPPPPP........',
      '..PPPPPPPPPPPP......', '..PPPPPPPPPPPPP.....', '.BBPPPPPPPPPPPP.....', 'BBBPPPPPPPPPPPP.....'],
    lift: [
      '....................', '....................', '................SS..', '...............SSS..',
      '..........HHHH.CC...', '.........HHHHHHCC...', '........LHHHHSSCC...', '........LHHHSSCC....',
      '........LLHHSSC.....', '.......LLCCCCCC.....', '.......CCCCCCC......', '.......CCCCCCC......',
      '.......CCCCCCC......', '.......CCCCCCC......', '......CCCCCCCC......', '...PPPPPPPPPP.......',
      '..PPPPPPPPPPPPP.....', '..PPPPPPPPPPPPP.....', '.BBPPPPPPPPPPPP.....', 'BBBPPPPPPPPPPPP.....'],
    look: [
      '....................', '....................', '....................', '..........HHH.......',
      '.........HHHHHS.....', '........LHHHHSSS....', '........LHHHHSSS....', '........LLHHHSS.....',
      '........LLCCSS......', '.......CCCCCCC......', '.......CCCCCCC......', '.......CCCCCCC......',
      '.......CCCCCCC......', '.......CCCCCCCC.....', '......CCCCCCCCCSS...', '...PPPPPPPPPPPPSS...',
      '..PPPPPPPPPPPPP.....', '..PPPPPPPPPPPPP.....', '.BBPPPPPPPPPPPP.....', 'BBBPPPPPPPPPPPP.....'],
  };
  const PAL = { H: '#17121b', S: '#6e4a3e', P: '#141925', B: '#0a0a0f' };
  const HOOD = ['#2a3448', '#3a2b42'];
  const SPRITES = {};
  function buildSprite(name, who) {
    const g = POSES[name], W = 20, Hh = 20, base = mk(W, Hh), rim = mk(W, Hh);
    const bc = base.getContext('2d'), rc = rim.getContext('2d');
    const on = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= Hh) return false; const ch = g[y][x]; return ch !== '.' && !(ch === 'L' && who === 0); };
    for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
      if (!on(x, y)) continue;
      const ch = g[y][x];
      bc.fillStyle = ch === 'C' ? HOOD[who] : ch === 'L' ? PAL.H : PAL[ch]; bc.fillRect(x, y, 1, 1);
      if (!on(x + 1, y) && (ch === 'S' || ch === 'C' || ch === 'H')) { rc.fillStyle = ch === 'S' ? 'rgba(255,190,130,0.9)' : 'rgba(220,120,60,0.55)'; rc.fillRect(x, y, 1, 1); }
    }
    return { base, rim };
  }
  function sprite(name, who) { const k = name + who; return SPRITES[k] || (SPRITES[k] = buildSprite(name, who)); }

  function castState(t) {
    const e = S.freezeE ?? (t - S.castT);
    const lift = e >= 0 && e < 0.9 ? ease(e / 0.9) : -1;
    const lap = e < 0 ? 1 : e < 0.9 ? 1 + ease(e / 0.9) * 0.9 : Math.min(1, 0.25 + (e - 0.9) / 4.5);
    const pose = e < 0 || e >= 7.5 ? 'lean' : e < 0.12 ? 'lean' : e < 1.5 ? 'lift' : 'look';
    return { e, lift, lap, pose };
  }
  // small value noise for the fire
  const vn = (x, y) => { const h = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    return lerp(lerp(h(xi, yi), h(xi + 1, yi), u), lerp(h(xi, yi + 1), h(xi + 1, yi + 1), u), v); };
  const fireCv = mk(12, 16), fctx = fireCv.getContext('2d');
  const embers = [];
  function drawFirePixels(t, lvl) {
    const W = 12, H = 16; fctx.clearRect(0, 0, W, H);
    const hgt = 0.32 + 0.22 * Math.min(1.9, lvl);
    const lit = new Uint8Array(W * H);
    for (let y = H - 1; y >= 0; y--) for (let x = 0; x < W; x++) {
      if (y < H - 1 && !(lit[(y + 1) * W + x] || (x > 0 && lit[(y + 1) * W + x - 1]) || (x < W - 1 && lit[(y + 1) * W + x + 1]))) continue;
      const fy = (H - 1 - y) / H, fx = Math.abs(x - 5.5) / 6;
      const n = vn(x * 0.7, y * 0.55 + t * 6) * 0.55 + vn(x * 1.6 + 9, y * 1.2 + t * 9) * 0.3;
      const I = (1 - fx * 1.55) * 1.15 - fy / hgt + n * 0.6 - 0.25 + (S.wind - 0.5) * 0.05 * (x - 5.5);
      const c = I > 0.82 ? '#fff4c8' : I > 0.58 ? '#ffd050' : I > 0.36 ? '#ff8a24' : I > 0.18 ? '#d6401c' : I > 0.08 ? '#7a1e14' : null;
      if (c) { lit[y * W + x] = 1; fctx.fillStyle = c; fctx.fillRect(x, y, 1, 1); }
    }
  }
  function drawCouple(t) {
    const P = Math.max(3, Math.round(3.6 * S.k)), { x: cx0, y: cy0 } = S.couple, st = castState(t);
    const cx = Math.round(cx0), cy = Math.round(cy0) + P;
    const lvl = st.lap, fl = 0.9 + Math.sin(t * 9.1) * 0.06 + Math.sin(t * 15.7) * 0.04 + Math.random() * 0.05;
    const top = [cx, cy - 22 * P]; S.hands = top;
    // warm light around the fire
    ctx.globalCompositeOperation = 'lighter';
    glow('#ff9a4a', cx, cy - 5 * P, 52 * P * fl * (0.45 + 0.4 * Math.min(1.8, lvl)), 0.2 * Math.min(1.8, lvl) + 0.04);
    ctx.save(); ctx.translate(cx, cy); ctx.scale(3.4, 0.5); glow('#ffb066', 0, 0, 9 * P, 0.4 * Math.min(1.6, lvl)); ctx.restore();
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = false;
    const rimA = Math.min(1, 0.3 + 0.45 * Math.min(1.3, lvl) * fl);
    const pose = (who) => {
      if (st.pose !== 'lean') return st.pose;
      const ph = who ? 2.7 : 0; return Math.sin(t * 0.45 + ph) > 0.93 ? 'blow' : 'lean';   // now and then one leans in to blow
    };
    const bob = (who) => (st.pose === 'lean' && Math.sin(t * 1.3 + who * 2) > 0.6 ? 1 : 0) * P;  // slow breathing, 1px
    [[0, cx - 23 * P], [1, cx + 23 * P]].forEach(([who, x]) => {
      const sp = sprite(pose(who), who), y = cy - 20 * P + bob(who) * (st.pose === 'lean' ? 1 : 0);
      ctx.save(); ctx.translate(x, y); if (who) ctx.scale(-1, 1);
      ctx.drawImage(sp.base, 0, 0, 20 * P, 20 * P);
      ctx.globalAlpha = rimA; ctx.drawImage(sp.rim, 0, 0, 20 * P, 20 * P); ctx.globalAlpha = 1;
      ctx.restore();
    });
    // stones + logs (pixel)
    const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(cx + x * P, cy + y * P, w * P, h * P); };
    [-6, -4, 4, 6].forEach((x, i) => px(x - 1, -2, 2, 2, i % 2 ? '#2a2630' : '#3a3540'));
    px(-4, -2, 8, 1, '#3b2414'); px(-3, -3, 2, 1, '#4a2e18'); px(1, -3, 2, 1, '#4a2e18'); px(-1, -2, 2, 1, '#ff6a20');
    // fire
    drawFirePixels(t, lvl);
    ctx.drawImage(fireCv, cx - 6 * P, cy - 18 * P, 12 * P, 16 * P);
    ctx.imageSmoothingEnabled = true;
    ctx.globalCompositeOperation = 'lighter';
    glow('#ffd28a', cx, cy - 6 * P, 9 * P * fl, 0.45 * Math.min(1.5, lvl));
    ctx.globalCompositeOperation = 'source-over';
    // pixel embers
    const rate = st.lift >= 0 ? 0.9 : 0.1;
    if (Math.random() < rate) embers.push({ x: cx + (Math.random() - 0.5) * 4 * P, y: cy - 12 * P, vx: (Math.random() - 0.5) * 8 + (S.wind - 0.5) * 10, vy: -12 - Math.random() * 18, life: 0.6 + Math.random() * 0.7 });
    for (let i = embers.length - 1; i >= 0; i--) {
      const e = embers[i]; e.life -= 1 / 60; e.x += e.vx / 60 + Math.sin(t * 3 + i) * 0.15; e.y += e.vy / 60;
      if (e.life <= 0) { embers.splice(i, 1); continue; }
      ctx.fillStyle = e.life > 0.6 ? '#ffe08a' : e.life > 0.3 ? '#ff9a3a' : '#b4401c';
      ctx.fillRect(Math.round(e.x / P) * P, Math.round(e.y / P) * P, P, P);
    }
    if (embers.length > 120) embers.splice(0, embers.length - 120);
    // the wish lifting out of the fire, between their raised hands
    if (st.lift >= 0) {
      const ox = lerp(cx, top[0], st.lift), oy = lerp(cy - 10 * P, top[1], st.lift);
      ctx.globalCompositeOperation = 'lighter';
      glow('#ffd9a0', ox, oy, 14 * P, 0.75); glow('#ffffff', ox, oy, 2 * P, 1);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#fffbe8'; ctx.fillRect(Math.round(ox / P) * P - P, Math.round(oy / P) * P - P, 2 * P, 2 * P);
    }
  }

  // ---------- frame ----------
  function render(t, dt) {
    const { W, H, k } = S; S.t = t;
    S.wind = 0.5 + 0.35 * Math.sin(t * 0.13) * Math.sin(t * 0.051 + 1);
    S.sm[0] += (S.mouse[0] - S.sm[0]) * Math.min(1, dt * 2); S.sm[1] += (S.mouse[1] - S.sm[1]) * Math.min(1, dt * 2);
    auroraT -= dt; if (auroraT < 0) { auroraOn = !auroraOn; auroraT = auroraOn ? 50 + Math.random() * 40 : 80 + Math.random() * 140; }
    aurora += ((auroraOn ? 1 : 0) - aurora) * Math.min(1, dt * 0.22);
    if (window.SkyGL) SkyGL.draw(t, S.sm[0], S.sm[1], aurora, phase, S.moon, S.gal);
    ctx.clearRect(0, 0, W, H);

    ctx.globalCompositeOperation = 'lighter';
    drawSkyEvents(t, dt);
    // threads between neighbouring wishes, with light travelling along them
    if (S.threadsDirty) buildThreads();
    for (const p of S.threads) {
      const [x1, y1] = pos(p.a), [x2, y2] = pos(p.b), fade = Math.min(p.a.born ? Math.min(1, (performance.now() - p.a.born) / 3000) : 1, p.b.born ? Math.min(1, (performance.now() - p.b.born) / 3000) : 1);
      ctx.strokeStyle = `rgba(190,200,255,${0.07 * fade})`; ctx.lineWidth = 0.6; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      const q = (t * (0.04 + p.s * 0.05) + p.s) % 1; glow(p.a.tint, lerp(x1, x2, q), lerp(y1, y2, q), 5, 0.5 * fade * Math.sin(q * Math.PI));
    }
    // your own constellation
    const mine = S.letters.filter(l => l.mine && !l.pending);
    if (S.lines && mine.length > 1) {
      ctx.strokeStyle = 'rgba(255,230,200,0.35)'; ctx.lineWidth = 0.9; ctx.setLineDash([2, 5]); ctx.beginPath();
      mine.forEach((l, i) => { const [x, y] = pos(l); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); ctx.setLineDash([]);
    }
    for (const l of S.letters) if (!l.pending) drawWish(l, t);
    ctx.globalCompositeOperation = 'source-over';

    // hill
    ctx.drawImage(ground, 0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    for (const f of flowers) { const a = 0.35 + 0.65 * Math.max(0, Math.sin(t * f.sp + f.ph)) ** 2; glow(f.c, f.x, f.y, 7 * f.r, a * 0.6); glow('#ffffff', f.x, f.y, 1.6 * f.r, a * 0.8); }
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i]; m.y -= m.vy * dt; m.x += Math.sin(t * 0.6 + m.ph) * 6 * dt;
      const q = (m.y0 - m.y) / (S.H * 0.55); if (q > 1) { motes[i] = newMote(false); continue; }
      glow(m.c, m.x, m.y, 5 * k, Math.sin(Math.min(1, q) * Math.PI) * 0.45);
    }
    for (const f of flies) {
      f.x += (Math.cos(t * 0.3 * f.sp + f.ph) * 14 + Math.sin(t * 0.71 + f.ph * 2) * 8) * dt + (f.hx - f.x) * 0.03 * dt;
      f.y += Math.sin(t * 0.4 * f.sp + f.ph * 1.3) * 9 * dt + (f.hy - f.y) * 0.03 * dt;
      const a = (0.5 + 0.5 * Math.sin(t * f.sp * 1.6 + f.ph)) ** 3;
      glow('#c8ff78', f.x, f.y, 12 * f.r, a * 0.7); glow('#f4ffd0', f.x, f.y, 2.2 * f.r, a);
    }
    ctx.globalCompositeOperation = 'source-over';
    drawCouple(t);

    // wishes in flight
    ctx.globalCompositeOperation = 'lighter';
    for (let i = S.flights.length - 1; i >= 0; i--) {
      const f = S.flights[i];
      if (t < f.startAt) continue;
      if (f.ox === undefined) { [f.ox, f.oy] = S.hands; Sound.release(); }
      f.p += dt / f.dur; const q = Math.min(1, f.p), e = q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2;
      const [tx, ty] = pos(f.l), cx = lerp(f.ox, tx, 0.25) + (f.ox < tx ? -1 : 1) * W * 0.06, cy = Math.min(f.oy, ty) - H * 0.12;
      const x = (1 - e) ** 2 * f.ox + 2 * (1 - e) * e * cx + e * e * tx, y = (1 - e) ** 2 * f.oy + 2 * (1 - e) * e * cy + e * e * ty;
      f.trail.push([x, y]); if (f.trail.length > 50) f.trail.shift();
      f.trail.forEach(([px, py], j) => { const al = j / f.trail.length; glow(f.l.tint, px + Math.sin(j * 0.8 + t * 6) * 2.5 * al, py, 7 * al + 1, al * 0.5); });
      if (Math.random() < 0.6) S.sparks.push({ x, y, vx: (Math.random() - 0.5) * 30, vy: 10 + Math.random() * 25, life: 1, c: Math.random() < 0.5 ? f.l.tint : '#ffffff', drag: 0.98 });
      for (let j = 0; j < 3; j++) { const a = t * 4 + j * TAU / 3; glow('#ffffff', x + Math.cos(a) * 8, y + Math.sin(a) * 8, 3, 0.7); }
      glow(f.l.tint, x, y, 26, 0.9); glow('#ffffff', x, y, 5, 1);
      if (q >= 1) {
        S.flights.splice(i, 1); f.l.pending = false; f.l.born = performance.now(); f.l.labelUntil = performance.now() + 4500; S.threadsDirty = true;
        S.bursts.push({ x: tx, y: ty, c: f.l.tint, a: 0 });
        for (let j = 0; j < 36; j++) { const a = Math.random() * TAU, v = 30 + Math.random() * 110; S.sparks.push({ x: tx, y: ty, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: j % 3 ? f.l.tint : '#ffffff', drag: 0.94 }); }
        Sound.chime();
      }
    }
    for (let i = S.bursts.length - 1; i >= 0; i--) {
      const b = S.bursts[i]; b.a += dt / 2.4;
      glow(b.c, b.x, b.y, 80 * (1 - b.a) + 20, (1 - b.a) ** 2 * 0.9);
      ctx.strokeStyle = rgba(b.c, (1 - b.a) * 0.7); ctx.lineWidth = 1.4; ctx.beginPath(); ctx.arc(b.x, b.y, 4 + ease(b.a) * 90, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba('#ffffff', (1 - b.a) * 0.35); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(b.x, b.y, 4 + ease(b.a) * 50, 0, TAU); ctx.stroke();
      if (b.a >= 1) S.bursts.splice(i, 1);
    }
    for (let i = S.sparks.length - 1; i >= 0; i--) {
      const p = S.sparks[i]; p.life -= dt * 0.7; p.vx *= p.drag; p.vy = p.vy * p.drag + 4 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.life <= 0) { S.sparks.splice(i, 1); continue; }
      glow(p.c, p.x, p.y, 4 * p.life + 1, p.life * (0.6 + 0.4 * Math.sin(t * 20 + i)));
    }
    if (S.sparks.length > 500) S.sparks.splice(0, S.sparks.length - 500);
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i]; d.life -= dt * 0.9; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 6 * dt;
      if (d.life <= 0) { dust.splice(i, 1); continue; }
      glow(d.c, d.x, d.y, 5 * d.life + 1, d.life * 0.8);
    }
    ctx.globalCompositeOperation = 'source-over';

    // labels: hovered star, and a newly born star introduces itself
    const now = performance.now();
    ctx.textAlign = 'center'; ctx.shadowColor = '#000'; ctx.shadowBlur = 6;
    for (const l of S.letters) {
      const show = S.hover === l ? 1 : l.labelUntil && now < l.labelUntil ? Math.min(1, (l.labelUntil - now) / 1200) : 0;
      if (!show) continue;
      const [x, y] = pos(l);
      ctx.font = 'italic 16px "Cormorant Garamond", serif'; ctx.fillStyle = `rgba(244,240,255,${0.92 * show})`; ctx.fillText('to ' + (l.to || 'no one'), x, y - 22);
      if (l.from) { ctx.font = 'italic 13px "Cormorant Garamond", serif'; ctx.fillStyle = `rgba(244,240,255,${0.5 * show})`; ctx.fillText('— ' + l.from, x, y + 30); }
    }
    ctx.shadowBlur = 0;
  }

  // ---------- loop ----------
  let last = performance.now(), acc = 0, raf = 0;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000); acc += dt;
    if (acc < 1 / FPS - 0.002) return;
    last = now; const step = acc; acc = 0; render(now / 1000, step);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(raf); else { last = performance.now(); raf = requestAnimationFrame(frame); } });
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(layout, 150); });
  layout(); raf = requestAnimationFrame(frame);
  window.__LTS = S;
  setInterval(() => Sound.wind(S.wind), 2000);

  // ---------- picking ----------
  function pick(mx, my) {
    let best = null, bd = mobile ? 26 : 18;
    for (const l of S.letters) { if (l.pending) continue; const [x, y] = pos(l), d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = l; } }
    return best;
  }
  fx.addEventListener('mousemove', e => {
    S.mouse = [e.clientX / S.W * 2 - 1, e.clientY / S.H * 2 - 1];
    if (!reduce && dust.length < 140) for (let i = 0; i < 2; i++) dust.push({ x: e.clientX + (Math.random() - 0.5) * 6, y: e.clientY + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 18, vy: (Math.random() - 0.5) * 18, life: 1, c: Math.random() < 0.5 ? '#e8e0ff' : '#ffe6c8' });
    const h = pick(e.clientX, e.clientY);
    if (h !== S.hover) { S.hover = h; fx.classList.toggle('pointer', !!h); if (h) Sound.tick(); }
  });
  fx.addEventListener('mouseleave', () => { S.hover = null; S.mouse = [0, 0]; });
  fx.addEventListener('click', e => { const l = pick(e.clientX, e.clientY); if (l) openLetter(l); });

  function freeSpot() {
    const taken = S.letters.map(l => [l.u * S.W, l.v * S.H]);
    let best = null, bd = -1;
    for (let i = 0; i < 80; i++) {
      const x = S.W * (0.05 + Math.random() * 0.9), y = S.H * (0.08 + Math.random() * 0.55);
      if (y > horizonY(x) - 70 || Math.hypot(x - S.moon.x, y - S.moon.y) < S.moon.r * 3 || Math.hypot(x - S.gal.x, y - S.gal.y) < S.gal.r * 2) continue;
      if (Math.abs(x - S.couple.x) < 80 && y > S.couple.y - 140) continue;
      const d = taken.length ? Math.min(...taken.map(([a, b]) => Math.hypot(a - x, b - y))) : 1e9;
      if (d > bd) { bd = d; best = [x / S.W, y / S.H]; }
    }
    return best || [0.3, 0.3];
  }

  // ---------- UI ----------
  const modals = ['#writer', '#reader', '#about'];
  const closeAll = () => modals.forEach(m => $(m).hidden = true);
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = closeAll);
  modals.forEach(m => $(m).addEventListener('click', e => { if (e.target === $(m)) closeAll(); }));
  addEventListener('keydown', e => { if (e.key === 'Escape') { closeAll(); $('#menu').hidden = true; } });
  const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 3000); };

  let tint = TINTS.Gold; const tw = $('.tints');
  Object.entries(TINTS).forEach(([name, c], i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tint'; b.style.setProperty('--c', c);
    b.setAttribute('role', 'radio'); b.setAttribute('aria-label', name); b.setAttribute('aria-checked', i === 0);
    b.onclick = () => { tint = c; tw.querySelectorAll('.tint').forEach(x => x.setAttribute('aria-checked', x === b)); };
    tw.appendChild(b);
  });
  $('#privacy').textContent = Store.cloud ? 'This sky is shared — everyone who visits can read what you send.' : 'Your wishes stay only in this browser.';
  $('#mode').textContent = Store.cloud ? 'Shared sky' : 'Private sky';
  $('#btnWrite').onclick = () => { $('#writer').hidden = false; $('#fBody').focus(); dimTitle(); };
  $('#fBody').oninput = e => $('#count').textContent = `${e.target.value.length} / 1200`;
  let lastSend = 0;
  $('#form').addEventListener('submit', async e => {
    e.preventDefault();
    const body = $('#fBody').value.trim(); if (!body) return;
    if (Date.now() - lastSend < (Store.cloud ? 15000 : 4000)) { toast('Let the last wish settle first…'); return; }
    lastSend = Date.now();
    const l = { kind: 'star', to: $('#fTo').value.trim(), body, from: $('#fFrom').value.trim(), tint, date: Date.now() };
    [l.u, l.v] = freeSpot();
    $('#form').reset(); $('#count').textContent = '0 / 1200'; closeAll();
    S.castT = S.t; const startAt = S.t + (reduce ? 0.2 : 0.9); Sound.whoosh();
    const { letter, offline } = await Store.add(l);
    normalise(letter); letter.pending = true; S.letters.push(letter);
    S.flights.push({ l: letter, p: 0, dur: reduce ? 0.8 : 4.4, trail: [], startAt: Math.max(startAt, S.t) });
    if (offline) toast('The shared sky is out of reach — kept in this browser for now.');
    setTimeout(() => toast('Your wish is now a star.'), reduce ? 1200 : 5400);
    showHint();
  });
  let current = null;
  function openLetter(l) {
    current = l; dimTitle();
    $('#rTo').textContent = 'To ' + (l.to || 'no one in particular');
    $('#rBody').textContent = l.body;
    $('#rFrom').textContent = l.from ? '— ' + l.from : '';
    $('#rMeta').textContent = l.old ? 'an old star · written long ago' : 'sent to the sky · ' + new Date(l.date).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
    const p = $('#reader .paper'); p.classList.toggle('old', !!l.old); p.style.setProperty('--tint', l.tint);
    $('#rRelease').hidden = !!l.old || !l.mine;
    $('#reader').hidden = false; Sound.open();
  }
  $('#rRelease').onclick = () => {
    if (!current || current.old) return;
    Store.remove(current); S.letters = S.letters.filter(x => x !== current); S.threadsDirty = true; closeAll();
    toast(current.localOnly ? 'The star has gone quiet.' : 'Hidden from your sky.');
  };
  const lb = $('#btnConst'); lb.classList.toggle('on', S.lines);
  lb.onclick = () => { S.lines = !S.lines; localStorage.setItem('lts-lines', S.lines ? '1' : '0'); lb.classList.toggle('on', S.lines); if (S.lines && S.letters.filter(l => l.mine).length < 2) toast('Send two wishes to draw your constellation.'); };
  $('#btnMore').onclick = e => { e.stopPropagation(); $('#menu').hidden = !$('#menu').hidden; };
  document.addEventListener('click', e => { if (!e.target.closest('#menu') && e.target.id !== 'btnMore') $('#menu').hidden = true; });
  $('#btnAurora').onclick = () => { auroraOn = true; auroraT = 60; $('#menu').hidden = true; toast('The sky begins to stir…'); };
  $('#btnShower').onclick = () => { if (!shower) shower = { t: 0, rx: S.W * (0.2 + Math.random() * 0.3), ry: S.H * 0.08, n: 0 }; $('#menu').hidden = true; toast('Look up — a meteor shower.'); };
  $('#btnAbout').onclick = () => { $('#about').hidden = false; $('#menu').hidden = true; };
  $('#btnExport').onclick = () => {
    const data = JSON.stringify({ app: 'letters-to-the-stars', v: 3, letters: S.letters.filter(l => l.mine).map(({ pending, born, mine, localOnly, h, labelUntil, ...l }) => l) }, null, 2);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = 'my-sky-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  $('#btnImport').onclick = () => $('#file').click();
  $('#file').onchange = async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text()), ids = new Set(S.letters.map(l => l.id));
      const add = (d.letters || []).filter(l => l && l.body && !ids.has(String(l.id))).map(l => ({
        id: String(l.id), kind: 'star', to: String(l.to || '').slice(0, 40), body: String(l.body).slice(0, 1200), from: String(l.from || '').slice(0, 30),
        tint: /^#[0-9a-f]{6}$/i.test(l.tint) ? l.tint : TINTS.Gold, u: +l.u, v: +l.v, date: +l.date || Date.now() }));
      Store.importLetters(add); add.forEach(l => S.letters.push(normalise({ ...l, mine: true, localOnly: true, born: performance.now() })));
      S.threadsDirty = true; toast(`${add.length} wish${add.length === 1 ? '' : 'es'} returned to the sky.`);
    } catch { toast('That file is not a saved sky.'); }
    e.target.value = '';
  };
  $('#btnClear').onclick = () => {
    if (!confirm('Let every star you wrote go from this sky?')) return;
    S.letters.filter(l => l.mine).forEach(l => Store.remove(l)); S.letters = S.letters.filter(l => !l.mine); S.threadsDirty = true; toast('The sky is quiet again.');
  };
  $('#btnSound').onclick = e => e.target.textContent = 'Sound: ' + (Sound.toggle() ? 'on' : 'off');
  $('#ver').textContent = V;
  function dimTitle() { $('#title').classList.add('dim'); }
  function showHint() { const h = $('#hint'); h.classList.add('show'); setTimeout(() => h.classList.remove('show'), 7000); }
  setTimeout(dimTitle, 12000); setTimeout(showHint, 2500);

  // ---------- load + listen for others ----------
  async function sync(first) {
    const list = await Store.load(), have = new Set(S.letters.map(l => l.id));
    let fresh = 0;
    for (const l of list) if (!have.has(l.id)) {
      normalise(l); if (!first) { l.born = performance.now(); l.labelUntil = performance.now() + 4500; const [x, y] = pos(l); S.bursts.push({ x, y, c: l.tint, a: 0 }); }
      S.letters.push(l); fresh++;
    }
    if (fresh) S.threadsDirty = true;
    if (!first && fresh) toast(fresh === 1 ? 'Someone just made a wish.' : `${fresh} new wishes appeared.`);
    if (first && Store.cloud && !Store.online) toast('The shared sky is out of reach — showing wishes from this browser.');
  }
  sync(true);
  if (Store.cloud) setInterval(() => { if (!document.hidden) sync(false); }, Store.cfg.pollSeconds * 1000);
})();
