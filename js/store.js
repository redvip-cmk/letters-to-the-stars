/* Letters to the Stars – store.js : local (localStorage) or shared (Supabase REST) storage */
window.Store = (() => {
  const cfg = Object.assign({ maxStars: 400, pollSeconds: 45 }, window.LTS_CONFIG || {});
  const cloud = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  const LKEY = 'lts-letters', MINE = 'lts-mine', HID = 'lts-hidden';
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const strip = ({ pending, born, mine, old, localOnly, ...l }) => l;
  const base = cloud ? cfg.supabaseUrl.replace(/\/+$/, '') + '/rest/v1/letters' : '';
  const headers = cloud ? { apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + cfg.supabaseAnonKey, 'Content-Type': 'application/json' } : {};
  const COLS = 'id,kind,to_name,body,from_name,tint,u,v,slot,created_at';
  const fromRow = r => ({ id: String(r.id), kind: r.kind === 'card' ? 'card' : 'star', to: r.to_name || '', body: r.body || '', from: r.from_name || '',
    tint: /^#[0-9a-f]{6}$/i.test(r.tint) ? r.tint : '#ffe3a3', u: r.u, v: r.v, slot: r.slot, date: Date.parse(r.created_at) || Date.now() });

  // letters kept in this browser (private mode, v1 letters, or letters saved while offline)
  const local = () => read(LKEY, []).filter(l => l && l.body).map(l => ({ kind: 'star', ...l, mine: true, localOnly: true }));
  const saveLocal = arr => write(LKEY, arr.map(strip));

  async function fetchCloud() {
    const res = await fetch(`${base}?select=${COLS}&order=created_at.desc&limit=${cfg.maxStars}`, { headers });
    if (!res.ok) throw new Error('Supabase ' + res.status);
    return (await res.json()).map(fromRow);
  }

  return {
    cloud, cfg, online: cloud,
    async load() {
      const mine = local();
      if (!cloud) return mine;
      try {
        const rows = await fetchCloud(), own = new Set(read(MINE, [])), hid = new Set(read(HID, []));
        this.online = true;
        return rows.filter(r => !hid.has(r.id)).map(r => ({ ...r, mine: own.has(r.id) })).concat(mine).sort((x, y) => x.date - y.date);
      } catch (e) { console.warn('[Store] shared sky unreachable, showing local letters', e); this.online = false; return mine; }
    },
    async add(l) {
      if (cloud) {
        try {
          const res = await fetch(base, { method: 'POST', headers: { ...headers, Prefer: 'return=representation' },
            body: JSON.stringify({ kind: l.kind, to_name: l.to, body: l.body, from_name: l.from, tint: l.tint, u: l.u ?? null, v: l.v ?? null, slot: l.slot ?? null }) });
          if (!res.ok) throw new Error('Supabase ' + res.status + ' ' + await res.text());
          const saved = fromRow((await res.json())[0]);
          write(MINE, [...read(MINE, []), saved.id]);
          return { letter: { ...saved, mine: true }, offline: false };
        } catch (e) { console.warn('[Store] could not send, keeping it locally', e); }
      }
      const letter = { ...l, id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), mine: true, localOnly: true };
      saveLocal([...local(), letter]);
      return { letter, offline: cloud };
    },
    remove(l) {
      if (l.localOnly) saveLocal(local().filter(x => x.id !== l.id));
      else write(HID, [...read(HID, []), l.id]); // shared letters are hidden from this sky only
    },
    importLetters(arr) { saveLocal([...local(), ...arr]); },
    mineForExport() { return local().map(strip); },
  };
})();
