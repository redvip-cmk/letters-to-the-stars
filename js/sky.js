/* Letters to the Stars – sky.js
   Night sky, Milky Way, a hill with a lone figure and a lantern.
   Each letter rises from the lantern and becomes a star. Stored in localStorage. */
(() => {
  const $ = s => document.querySelector(s);
  const cv = $('#sky'), ctx = cv.getContext('2d');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mobile = matchMedia('(pointer: coarse)').matches || innerWidth < 640;
  const FPS = mobile || reduce ? 30 : 60;
  const TAU = Math.PI * 2;
  const KEY = 'lts-letters';
  const TINTS = { Gold: '#ffe3a3', Rose: '#ffb3c8', Blue: '#a9c8ff', Violet: '#cfb3ff', White: '#f4f4ff' };

  // ---------- old stars: original short letters written for this sky ----------
  const OLD = [
    { to: 'whoever finds this', body: 'I was here once, on this same hill, under this same sky.\nI hope the night is kind to you.', from: 'a traveller' },
    { to: 'my younger self', body: 'You worried about so many things that never happened.\nThe good things came quietly. Keep the window open.', from: 'you, later' },
    { to: 'the sea', body: 'Thank you for every evening you let me sit and say nothing.', from: '' },
    { to: 'Mother', body: 'I still make the soup the way you did.\nIt never tastes the same, and that is all right.', from: 'your son' },
    { to: 'the one who left', body: 'I forgive you. I am still learning how to forgive myself.', from: '' },
    { to: 'tomorrow', body: 'Please be a little gentler than today.', from: 'someone tired' },
  ];

  const S = { W: 0, H: 0, dpr: 1, letters: [], hover: null, lines: localStorage.getItem('lts-lines') === '1', flights: [], bursts: [], t: 0 };

  // ---------- storage ----------
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
  const save = () => localStorage.setItem(KEY, JSON.stringify(S.letters.filter(l => !l.old)));
  function seedOld() {
    let seed = 20; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return OLD.map((o, i) => ({ ...o, id: 'old' + i, old: true, tint: '#ffe3a3', u: 0.08 + r() * 0.84, v: 0.1 + r() * 0.42, date: null }));
  }
  S.letters = seedOld().concat(load());

  // ---------- helpers ----------
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rgba = (h, a) => { const c = hex(h); return `rgba(${c[0]},${c[1]},${c[2]},${a})`; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // horizon (fraction of H) at x
  const horizonY = x => S.H * (0.8 - 0.07 * Math.exp(-(((x / S.W) - 0.7) ** 2) / 0.03) - 0.03 * Math.sin(x / S.W * 5 + 1));
  const figure = () => { const x = S.W * 0.7; return { x, y: horizonY(x) }; };

  // sky drift: a very slow sway around a pole above the screen
  const pole = () => ({ x: S.W * 0.5, y: -S.H * 0.6 });
  const swayAngle = t => reduce ? 0 : Math.sin(t / 240) * 0.035;
  function toScreen(u, v, t) {
    const p = pole(), x = u * S.W - p.x, y = v * S.H - p.y, a = swayAngle(t);
    return [p.x + x * Math.cos(a) - y * Math.sin(a), p.y + x * Math.sin(a) + y * Math.cos(a)];
  }
  function toSky(sx, sy, t) {
    const p = pole(), x = sx - p.x, y = sy - p.y, a = -swayAngle(t);
    return [(p.x + x * Math.cos(a) - y * Math.sin(a)) / S.W, (p.y + x * Math.sin(a) + y * Math.cos(a)) / S.H];
  }

  // ---------- static layers ----------
  let bgCv, fieldCv, hillCv, twinkle = [];
  function layout() {
    S.dpr = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2);
    S.W = innerWidth; S.H = innerHeight;
    cv.width = S.W * S.dpr; cv.height = S.H * S.dpr;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    buildBackground(); buildField(); buildHill();
  }
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  function buildBackground() {
    const { W, H } = S; bgCv = mk(W * S.dpr, H * S.dpr); const c = bgCv.getContext('2d'); c.scale(S.dpr, S.dpr);
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#02030b'); g.addColorStop(0.45, '#070b22'); g.addColorStop(0.72, '#141a3e'); g.addColorStop(0.86, '#2a2550'); g.addColorStop(1, '#1a1430');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // horizon glow
    const hg = c.createRadialGradient(W * 0.45, H * 0.86, 0, W * 0.45, H * 0.86, W * 0.7);
    hg.addColorStop(0, 'rgba(120,90,170,0.28)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = hg; c.fillRect(0, 0, W, H);
  }
  // Milky Way + thousands of faint stars, drawn larger than the screen so it can sway
  function buildField() {
    const { W, H } = S, pad = 0.25, FW = W * (1 + pad * 2), FH = H * (1 + pad * 2);
    fieldCv = mk(FW * S.dpr, FH * S.dpr); const c = fieldCv.getContext('2d'); c.scale(S.dpr, S.dpr);
    S.fieldPad = [W * pad, H * pad];
    seed = 3;
    const band = x => FH * 0.75 - (x / FW) * FH * 0.55 + Math.sin(x / FW * 6) * FH * 0.03; // diagonal band
    // nebula clouds
    c.globalCompositeOperation = 'lighter';
    const cols = ['rgba(150,120,220,', 'rgba(110,150,230,', 'rgba(230,170,200,', 'rgba(200,190,255,'];
    for (let i = 0; i < (mobile ? 70 : 140); i++) {
      const x = rnd() * FW, y = band(x) + (rnd() - 0.5) * FH * 0.16, r = 30 + rnd() * 110;
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, cols[i % 4] + (0.025 + rnd() * 0.03) + ')'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // dust lane
    c.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 60; i++) {
      const x = rnd() * FW, y = band(x) + (rnd() - 0.5) * FH * 0.03, r = 20 + rnd() * 60;
      const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(3,4,12,0.22)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // stars: denser near the band
    const n = (FW * FH) / (mobile ? 900 : 520);
    for (let i = 0; i < n; i++) {
      const x = rnd() * FW; let y = rnd() * FH;
      if (rnd() < 0.45) y = band(x) + (rnd() + rnd() + rnd() - 1.5) * FH * 0.12;
      const b = rnd() ** 3, s = 0.4 + b * 1.3;
      const tint = rnd() < 0.15 ? '255,220,190' : rnd() < 0.3 ? '190,210,255' : '255,255,255';
      c.fillStyle = `rgba(${tint},${0.25 + b * 0.7})`; c.fillRect(x, y, s, s);
    }
    // a few twinkling ones are drawn live
    twinkle = Array.from({ length: mobile ? 50 : 110 }, () => [rnd(), rnd() * 0.78, 0.6 + rnd() * 1.2, rnd() * TAU, 0.6 + rnd() * 1.6]);
  }
  function buildHill() {
    const { W, H } = S; hillCv = mk(W * S.dpr, H * S.dpr); const c = hillCv.getContext('2d'); c.scale(S.dpr, S.dpr);
    // far ridge
    c.fillStyle = '#0d0c22'; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) c.lineTo(x, H * 0.83 - Math.sin(x / W * 9) * H * 0.015 - Math.sin(x / W * 23) * H * 0.006);
    c.lineTo(W, H); c.fill();
    // near hill
    const g = c.createLinearGradient(0, H * 0.7, 0, H); g.addColorStop(0, '#07061a'); g.addColorStop(1, '#030210');
    c.fillStyle = g; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) c.lineTo(x, horizonY(x));
    c.lineTo(W, H); c.fill();
    // grass tufts
    c.strokeStyle = '#07061a'; c.lineWidth = 1; seed = 9;
    for (let x = 0; x < W; x += 3) { const y = horizonY(x); if (rnd() < 0.5) { c.beginPath(); c.moveTo(x, y + 1); c.lineTo(x + (rnd() - 0.5) * 4, y - 2 - rnd() * 5); c.stroke(); } }
    // a lone tree
    const tx = W * 0.86, ty = horizonY(tx); c.strokeStyle = '#05041a'; c.lineCap = 'round'; seed = 4;
    const br = (x, y, a, l, w, d) => { const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke(); if (d) { br(x2, y2, a - 0.35 - rnd() * 0.3, l * 0.72, w * 0.65, d - 1); br(x2, y2, a + 0.3 + rnd() * 0.3, l * 0.7, w * 0.65, d - 1); } };
    br(tx, ty + 2, -Math.PI / 2 - 0.08, H * 0.06, 4, 6);
    // the figure, sitting, looking up
    const f = figure(), k = Math.max(0.8, Math.min(1.4, H / 800));
    c.fillStyle = '#04030f';
    c.beginPath(); c.ellipse(f.x - 4 * k, f.y - 9 * k, 6 * k, 9 * k, -0.25, 0, TAU); c.fill();          // body
    c.beginPath(); c.arc(f.x - 1 * k, f.y - 21 * k, 4.2 * k, 0, TAU); c.fill();                          // head (tilted up)
    c.beginPath(); c.ellipse(f.x + 6 * k, f.y - 2 * k, 8 * k, 2.6 * k, 0.1, 0, TAU); c.fill();           // legs
    S.lantern = { x: f.x + 17 * k, y: f.y - 6 * k, k };
    c.fillRect(S.lantern.x - 3 * k, S.lantern.y - 2 * k, 6 * k, 8 * k);
  }

  // ---------- live effects ----------
  let shoot = null, nextShoot = 6, aurora = 0, auroraT = 40 + Math.random() * 60, auroraOn = false;
  function drawAurora(t, a) {
    if (a <= 0.01) return;
    const { W, H } = S; ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const n = mobile ? 34 : 60;
    for (let i = 0; i < n; i++) {
      const p = i / n, x = W * (0.05 + p * 0.9), base = H * (0.42 + Math.sin(p * 5 + t * 0.15) * 0.06 + Math.sin(p * 13 - t * 0.3) * 0.015);
      const hgt = H * (0.18 + 0.08 * Math.sin(p * 7 + t * 0.4)), w = W / n * 1.8;
      const g = ctx.createLinearGradient(0, base - hgt, 0, base);
      const al = a * (0.10 + 0.06 * Math.sin(p * 20 + t)) * Math.sin(p * Math.PI);
      g.addColorStop(0, 'rgba(150,90,255,0)'); g.addColorStop(0.5, `rgba(120,160,255,${al * 0.6})`); g.addColorStop(1, `rgba(90,255,190,${al})`);
      ctx.fillStyle = g; ctx.fillRect(x, base - hgt, w, hgt);
    }
    ctx.restore();
  }
  function starGlyph(x, y, r, col, a, spikes = true) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 7);
    g.addColorStop(0, rgba(col, 0.7 * a)); g.addColorStop(0.25, rgba(col, 0.2 * a)); g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r * 7, y - r * 7, r * 14, r * 14);
    if (spikes) {
      ctx.strokeStyle = rgba(col, 0.45 * a); ctx.lineWidth = 0.8; ctx.beginPath();
      ctx.moveTo(x - r * 5, y); ctx.lineTo(x + r * 5, y); ctx.moveTo(x, y - r * 5); ctx.lineTo(x, y + r * 5); ctx.stroke();
    }
    ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath(); ctx.arc(x, y, r * 0.75, 0, TAU); ctx.fill();
  }

  function render(t, dt) {
    const { W, H } = S; S.t = t;
    ctx.drawImage(bgCv, 0, 0, W, H);
    // rotated star field
    const p = pole(), a = swayAngle(t);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a); ctx.translate(-p.x, -p.y);
    ctx.drawImage(fieldCv, -S.fieldPad[0], -S.fieldPad[1], W + S.fieldPad[0] * 2, H + S.fieldPad[1] * 2);
    ctx.restore();
    // twinkles
    for (const [u, v, r, ph, sp] of twinkle) {
      const [x, y] = toScreen(u, v, t), al = 0.35 + 0.65 * Math.sin(t * sp + ph) ** 2;
      ctx.fillStyle = `rgba(255,255,255,${al})`; ctx.fillRect(x - r / 2, y - r / 2, r, r);
    }
    // aurora (occasional)
    auroraT -= dt; if (auroraT < 0) { auroraOn = !auroraOn; auroraT = auroraOn ? 45 + Math.random() * 40 : 90 + Math.random() * 150; }
    aurora += ((auroraOn ? 1 : 0) - aurora) * Math.min(1, dt * 0.25);
    drawAurora(t, aurora);
    // shooting star
    nextShoot -= dt;
    if (!shoot && nextShoot < 0) { shoot = { x: W * (0.15 + Math.random() * 0.7), y: H * (0.05 + Math.random() * 0.25), a: 0.5 + Math.random() * 0.5, l: 0, s: 0.6 + Math.random() * 0.6 }; nextShoot = 9 + Math.random() * 22; }
    if (shoot) {
      shoot.l += dt * shoot.s; const q = shoot.l, len = 120, dx = Math.cos(shoot.a), dy = Math.sin(shoot.a);
      const x = shoot.x + dx * q * W * 0.35, y = shoot.y + dy * q * W * 0.35;
      const g = ctx.createLinearGradient(x, y, x - dx * len, y - dy * len);
      g.addColorStop(0, `rgba(255,255,255,${Math.sin(Math.min(1, q) * Math.PI) * 0.9})`); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = g; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - dx * len, y - dy * len); ctx.stroke();
      if (q > 1) shoot = null;
    }
    // constellation lines (your letters, in the order you sent them)
    const mine = S.letters.filter(l => !l.old && !l.pending);
    if (S.lines && mine.length > 1) {
      ctx.strokeStyle = 'rgba(200,210,255,0.22)'; ctx.lineWidth = 0.8; ctx.setLineDash([2, 5]); ctx.beginPath();
      mine.forEach((l, i) => { const [x, y] = toScreen(l.u, l.v, t); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
      ctx.stroke(); ctx.setLineDash([]);
    }
    // letter stars
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const l of S.letters) {
      if (l.pending) continue;
      const [x, y] = toScreen(l.u, l.v, t), hov = S.hover === l;
      const pulse = 0.8 + 0.2 * Math.sin(t * 1.3 + l.u * 40);
      const born = l.born ? Math.min(1, (performance.now() - l.born) / 2500) : 1;
      const r = (l.old ? 1.6 : 3) * (hov ? 1.5 : 1) * (0.6 + born * 0.4);
      starGlyph(x, y, r, l.tint, (l.old ? 0.7 : 1) * pulse * born);
    }
    ctx.restore();
    // hover label
    if (S.hover) {
      const l = S.hover, [x, y] = toScreen(l.u, l.v, t);
      ctx.font = 'italic 16px "Cormorant Garamond", serif'; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(240,236,255,0.85)'; ctx.fillText('to ' + (l.to || 'no one'), x, y - 20);
      if (l.date) { ctx.font = '11px "Cormorant Garamond", serif'; ctx.fillStyle = 'rgba(240,236,255,0.45)'; ctx.fillText(new Date(l.date).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }), x, y + 26); }
    }
    // hill (in front of sky)
    ctx.drawImage(hillCv, 0, 0, W, H);
    // lantern glow
    const L = S.lantern, fl = 0.85 + Math.sin(t * 6) * 0.05 + Math.random() * 0.05;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createRadialGradient(L.x, L.y, 0, L.x, L.y, 60 * L.k * fl);
    lg.addColorStop(0, 'rgba(255,200,120,0.55)'); lg.addColorStop(0.3, 'rgba(255,160,80,0.15)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = lg; ctx.fillRect(L.x - 70, L.y - 70, 140, 140);
    ctx.fillStyle = 'rgba(255,220,150,0.95)'; ctx.fillRect(L.x - 2 * L.k, L.y, 4 * L.k, 4 * L.k);
    // flights: letters rising as lights
    for (let i = S.flights.length - 1; i >= 0; i--) {
      const f = S.flights[i]; f.p += dt / f.dur; const q = Math.min(1, f.p), e = q < 0.5 ? 2 * q * q : 1 - (-2 * q + 2) ** 2 / 2;
      const [tx, ty] = toScreen(f.l.u, f.l.v, t);
      const cx = (L.x + tx) / 2 + (L.x - tx) * 0.35, cy = Math.min(L.y, ty) - S.H * 0.05;
      const x = (1 - e) ** 2 * L.x + 2 * (1 - e) * e * cx + e * e * tx, y = (1 - e) ** 2 * L.y + 2 * (1 - e) * e * cy + e * e * ty;
      f.trail.push([x, y]); if (f.trail.length > 40) f.trail.shift();
      f.trail.forEach(([px, py], k) => { const al = k / f.trail.length; ctx.fillStyle = rgba(f.l.tint, al * 0.35); ctx.beginPath(); ctx.arc(px + (Math.random() - 0.5) * 2, py, 1.6 * al + 0.4, 0, TAU); ctx.fill(); });
      starGlyph(x, y, 2.2 + Math.sin(t * 8) * 0.3, f.l.tint, 1, false);
      if (q >= 1) { S.flights.splice(i, 1); f.l.pending = false; f.l.born = performance.now(); S.bursts.push({ l: f.l, a: 0 }); window.Sound && Sound.chime(); }
    }
    // bursts: a ring when a star is born
    for (let i = S.bursts.length - 1; i >= 0; i--) {
      const b = S.bursts[i]; b.a += dt / 2.2; const [x, y] = toScreen(b.l.u, b.l.v, t);
      ctx.strokeStyle = rgba(b.l.tint, (1 - b.a) * 0.6); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, 4 + b.a * 60, 0, TAU); ctx.stroke();
      if (b.a >= 1) S.bursts.splice(i, 1);
    }
    ctx.restore();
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

  // ---------- interaction ----------
  function pick(mx, my) {
    let best = null, bd = mobile ? 26 : 18;
    for (const l of S.letters) { if (l.pending) continue; const [x, y] = toScreen(l.u, l.v, S.t), d = Math.hypot(x - mx, y - my); if (d < bd) { bd = d; best = l; } }
    return best;
  }
  cv.addEventListener('mousemove', e => { const h = pick(e.clientX, e.clientY); if (h !== S.hover) { S.hover = h; cv.classList.toggle('pointer', !!h); if (h && window.Sound) Sound.tick(); } });
  cv.addEventListener('click', e => { const l = pick(e.clientX, e.clientY); if (l) openLetter(l); });

  function freeSpot() {
    const taken = S.letters.map(l => [l.u, l.v]);
    let best = null, bd = -1;
    for (let i = 0; i < 40; i++) {
      const u = 0.06 + Math.random() * 0.88, v = 0.08 + Math.random() * 0.5;
      const [sx, sy] = toSky(u * S.W, v * S.H, S.t); // place relative to what the viewer sees now
      if (sy * S.H > horizonY(u * S.W) - 60) continue;
      const d = Math.min(...taken.map(([a, b]) => Math.hypot((a - sx) * S.W, (b - sy) * S.H)), 1e9);
      if (d > bd) { bd = d; best = [sx, sy]; }
    }
    return best || [Math.random(), 0.3];
  }

  // ---------- UI ----------
  const modals = ['#writer', '#reader', '#about'];
  const closeAll = () => modals.forEach(m => $(m).hidden = true);
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = closeAll);
  modals.forEach(m => $(m).addEventListener('click', e => { if (e.target === $(m)) closeAll(); }));
  addEventListener('keydown', e => { if (e.key === 'Escape') { closeAll(); $('#menu').hidden = true; } });

  const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2600); };

  // tints
  let tint = TINTS.Gold; const tw = $('.tints');
  Object.entries(TINTS).forEach(([name, c], i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tint'; b.style.setProperty('--c', c);
    b.setAttribute('role', 'radio'); b.setAttribute('aria-label', name); b.setAttribute('aria-checked', i === 0);
    b.onclick = () => { tint = c; tw.querySelectorAll('.tint').forEach(x => x.setAttribute('aria-checked', x === b)); };
    tw.appendChild(b);
  });
  $('#btnWrite').onclick = () => { $('#writer').hidden = false; $('#fBody').focus(); dimTitle(); };
  $('#fBody').oninput = e => $('#count').textContent = `${e.target.value.length} / 1200`;
  $('#form').onsubmit = e => {
    e.preventDefault();
    const body = $('#fBody').value.trim(); if (!body) return;
    const [u, v] = freeSpot();
    const l = { id: Date.now().toString(36), to: $('#fTo').value.trim(), body, from: $('#fFrom').value.trim(), tint, u, v, date: Date.now(), pending: true };
    S.letters.push(l); save();
    S.flights.push({ l, p: 0, dur: reduce ? 0.6 : 4.2, trail: [] });
    window.Sound && Sound.whoosh();
    $('#form').reset(); $('#count').textContent = '0 / 1200'; closeAll();
    setTimeout(() => toast('Your letter is now a star.'), reduce ? 700 : 4400);
    showHint();
  };
  let current = null;
  function openLetter(l) {
    current = l; dimTitle();
    $('#rTo').textContent = 'To ' + (l.to || 'no one in particular');
    $('#rBody').textContent = l.body;
    $('#rFrom').textContent = l.from ? '— ' + l.from : '';
    $('#rMeta').textContent = l.old ? 'an old star · written long ago' : 'sent ' + new Date(l.date).toLocaleString(undefined, { dateStyle: 'long', timeStyle: 'short' });
    $('#reader .paper').classList.toggle('old', !!l.old);
    $('#rRelease').hidden = !!l.old;
    $('#reader').hidden = false; window.Sound && Sound.open();
  }
  $('#rRelease').onclick = () => {
    if (!current || current.old) return;
    S.letters = S.letters.filter(x => x !== current); save(); closeAll(); toast('The star has gone quiet.');
  };
  const lb = $('#btnConst'); lb.classList.toggle('on', S.lines);
  lb.onclick = () => { S.lines = !S.lines; localStorage.setItem('lts-lines', S.lines ? '1' : '0'); lb.classList.toggle('on', S.lines); if (S.lines && S.letters.filter(l => !l.old).length < 2) toast('Send two letters to draw a constellation.'); };
  $('#btnMore').onclick = e => { e.stopPropagation(); $('#menu').hidden = !$('#menu').hidden; };
  document.addEventListener('click', e => { if (!e.target.closest('#menu')) $('#menu').hidden = true; });
  $('#btnAbout').onclick = () => { $('#about').hidden = false; $('#menu').hidden = true; };
  $('#btnExport').onclick = () => {
    const data = JSON.stringify({ app: 'letters-to-the-stars', v: 1, letters: S.letters.filter(l => !l.old).map(({ pending, born, ...l }) => l) }, null, 2);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
    a.download = 'my-sky-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); URL.revokeObjectURL(a.href);
  };
  $('#btnImport').onclick = () => $('#file').click();
  $('#file').onchange = async e => {
    try {
      const d = JSON.parse(await e.target.files[0].text());
      const ids = new Set(S.letters.map(l => l.id));
      const add = (d.letters || []).filter(l => l && l.body && typeof l.u === 'number' && !ids.has(l.id))
        .map(l => ({ id: String(l.id), to: String(l.to || '').slice(0, 40), body: String(l.body).slice(0, 1200), from: String(l.from || '').slice(0, 30), tint: /^#[0-9a-f]{6}$/i.test(l.tint) ? l.tint : TINTS.Gold, u: +l.u, v: +l.v, date: +l.date || Date.now(), born: performance.now() }));
      S.letters.push(...add); save(); toast(`${add.length} star${add.length === 1 ? '' : 's'} returned to the sky.`);
    } catch { toast('That file is not a saved sky.'); }
    e.target.value = '';
  };
  $('#btnClear').onclick = () => {
    if (!confirm('Let every star you wrote go? This cannot be undone.')) return;
    S.letters = S.letters.filter(l => l.old); save(); toast('The sky is quiet again.');
  };
  $('#btnSound').onclick = e => e.target.textContent = 'Sound: ' + (Sound.toggle() ? 'on' : 'off');
  $('#ver').textContent = V;

  function dimTitle() { $('#title').classList.add('dim'); }
  function showHint() { const h = $('#hint'); h.classList.add('show'); setTimeout(() => h.classList.remove('show'), 7000); }
  setTimeout(dimTitle, 12000);
  setTimeout(showHint, 2500);

  // ---------- sound (synthesised) ----------
  window.Sound = (() => {
    let ac, master, on = false, timers = [];
    const mf = m => 440 * 2 ** ((m - 69) / 12);
    function init() {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = 0;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
      // simple feedback echo for space
      const dl = ac.createDelay(); dl.delayTime.value = 0.42; const fb = ac.createGain(); fb.gain.value = 0.38;
      master.connect(lp); lp.connect(ac.destination); lp.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(ac.destination);
      // soft pad drone
      [45, 52, 57, 64].forEach((m, i) => {
        const o = ac.createOscillator(), g = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain();
        o.type = 'sine'; o.frequency.value = mf(m) * (1 + (i - 1.5) * 0.002); g.gain.value = 0.018;
        lfo.frequency.value = 0.05 + i * 0.03; lg.gain.value = 0.012; lfo.connect(lg).connect(g.gain);
        o.connect(g).connect(master); o.start(); lfo.start();
      });
    }
    function bell(f, vol = 0.05, dur = 3, at = ac.currentTime) {
      [[1, 1], [2.01, 0.35], [3.98, 0.12]].forEach(([h, a]) => {
        const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f * h;
        g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol * a, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
        o.connect(g).connect(master); o.start(at); o.stop(at + dur + 0.1);
      });
    }
    const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19];
    function sparkle() { if (!on) return; bell(mf(72 + SCALE[(Math.random() * SCALE.length) | 0]), 0.025, 3.5); timers.push(setTimeout(sparkle, 2500 + Math.random() * 6000)); }
    return {
      toggle() {
        if (!ac) init(); on = !on;
        if (on) { ac.resume(); master.gain.setTargetAtTime(0.9, ac.currentTime, 1.5); sparkle(); }
        else { timers.forEach(clearTimeout); timers = []; master.gain.setTargetAtTime(0, ac.currentTime, 0.4); }
        return on;
      },
      chime() { if (!on) return; const t = ac.currentTime; [76, 79, 83, 88].forEach((m, i) => bell(mf(m), 0.05, 4, t + i * 0.12)); },
      whoosh() {
        if (!on) return; const t = ac.currentTime, n = ac.createBufferSource(), b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; n.buffer = b;
        const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3; bp.frequency.setValueAtTime(300, t); bp.frequency.exponentialRampToValueAtTime(3000, t + 2);
        const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.6); g.gain.linearRampToValueAtTime(0, t + 2);
        n.connect(bp).connect(g).connect(master); n.start(t);
      },
      tick() { if (on) bell(mf(84 + SCALE[(Math.random() * 5) | 0]), 0.012, 1.2); },
      open() { if (on) bell(mf(69), 0.03, 2.5); },
    };
  })();
})();
