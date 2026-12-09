/* Letters to the Stars – store.js (v7)
   Private (localStorage) or shared (Supabase REST).
   v7:
   - Accepts the project URL with or without "/rest/v1/" at the end.
   - Works with legacy anon keys (eyJ...) and new publishable keys (sb_publishable_...).
   - After the first load, only NEW wishes are downloaded (saves bandwidth on the free plan).
   - Wishes made while the shared sky was unreachable are queued and uploaded later.
   Drop-in replacement: scene.js does not need to change. */
window.Store = (() => {
  const cfg = Object.assign({ maxStars: 400, pollSeconds: 45 }, window.LTS_CONFIG || {});
  const url = String(cfg.supabaseUrl || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/i, '');
  const key = String(cfg.supabaseAnonKey || '').trim();
  const cloud = !!(url && key);
  const LKEY = 'lts-letters', MINE = 'lts-mine', HID = 'lts-hidden';
  const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const strip = ({ pending, born, mine, old, localOnly, h, labelUntil, ...l }) => l;

  const base = url + '/rest/v1/letters';
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = 'Bearer ' + key;          // legacy JWT anon key only
  if (/^sb_secret_/.test(key) || /service_role/.test(jwtBody(key)))
    console.error('[Store] This is a SECRET key. Replace it with the anon / publishable key and rotate the secret.');
  function jwtBody(k) { try { return atob((k.split('.')[1] || '').replace(/-/g, '+').replace(/_/g, '/')); } catch { return ''; } }

  const COLS = 'id,kind,to_name,body,from_name,tint,u,v,created_at';
  const fromRow = r => ({ id: String(r.id), kind: 'star', to: r.to_name || '', body: r.body || '', from: r.from_name || '',
    tint: /^#[0-9a-f]{6}$/i.test(r.tint) ? r.tint : '#ffe3a3', u: r.u, v: r.v,
    date: Date.parse(r.created_at) || Date.now(), created_at: r.created_at });
  const local = () => read(LKEY, []).filter(l => l && l.body).map(l => ({ ...l, kind: 'star', mine: true, localOnly: true }));
  const saveLocal = arr => write(LKEY, arr.map(strip));

  let cache = null;          // shared wishes already downloaded
  let newest = null;         // created_at of the newest shared wish we have

  async function call(u, opt) {
    const res = await fetch(u, opt);
    if (!res.ok) { const t = await res.text().catch(() => ''); throw new Error(res.status + ' ' + t.slice(0, 160)); }
    return res.json();
  }
  async function post(l) {
    const rows = await call(base, { method: 'POST', headers: { ...headers, Prefer: 'return=representation' },
      body: JSON.stringify({ kind: 'star', to_name: l.to || '', body: l.body, from_name: l.from || '', tint: l.tint || '#ffe3a3',
        u: Number.isFinite(l.u) ? l.u : null, v: Number.isFinite(l.v) ? l.v : null }) });
    const saved = fromRow(rows[0]);
    write(MINE, [...read(MINE, []), saved.id]);
    remember([saved]);
    return saved;
  }
  function remember(rows) {
    cache = cache || [];
    const ids = new Set(cache.map(r => r.id));
    for (const r of rows) {
      if (!ids.has(r.id)) { cache.push(r); ids.add(r.id); }
      if (!newest || r.created_at > newest) newest = r.created_at;
    }
  }
  async function flushQueue() {           // send wishes that were kept while offline
    const all = read(LKEY, []);
    if (!all.some(l => l.queued)) return;
    const keep = [];
    for (const l of all) {
      if (!l.queued) { keep.push(l); continue; }
      try { await post(l); } catch { keep.push(l); }
    }
    write(LKEY, keep);
  }

  const api = {
    cloud, cfg, online: cloud, lastError: '',
    async load() {
      const mine = local().filter(l => !l.queued || !cloud);
      if (!cloud) return mine;
      try {
        if (!cache) {                                   // first load: newest N wishes
          remember((await call(`${base}?select=${COLS}&order=created_at.desc&limit=${cfg.maxStars}`, { headers })).map(fromRow));
        } else {                                        // later: only wishes newer than what we have
          const q = newest ? `&created_at=gt.${encodeURIComponent(newest)}` : '';
          remember((await call(`${base}?select=${COLS}&order=created_at.desc&limit=50${q}`, { headers })).map(fromRow));
        }
        await flushQueue();
        api.online = true; api.lastError = '';
        const own = new Set(read(MINE, [])), hid = new Set(read(HID, []));
        return cache.filter(r => !hid.has(r.id)).map(r => ({ ...r, mine: own.has(r.id) }))
          .concat(local().filter(l => !l.queued)).sort((x, y) => x.date - y.date);
      } catch (e) {
        console.warn('[Store] shared sky unreachable:', e.message);
        api.online = false; api.lastError = e.message;
        return (cache || []).concat(local()).sort((x, y) => x.date - y.date);
      }
    },
    async add(l) {
      if (cloud) {
        try { const saved = await post(l); api.online = true; return { letter: { ...saved, mine: true }, offline: false }; }
        catch (e) { console.warn('[Store] could not send, queued locally:', e.message); api.online = false; api.lastError = e.message; }
      }
      const letter = { ...l, kind: 'star', id: 'l' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        queued: cloud, mine: true, localOnly: true };
      saveLocal([...read(LKEY, []), letter]);
      return { letter, offline: cloud };
    },
    remove(l) {
      if (l.localOnly) saveLocal(read(LKEY, []).filter(x => x.id !== l.id));
      else write(HID, [...read(HID, []), l.id]);        // shared wishes are hidden from this sky only
    },
    importLetters(arr) { saveLocal([...read(LKEY, []), ...arr]); },
    mineForExport() { return local().map(strip); },
  };
  return api;
})();
