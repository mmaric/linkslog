// Saved data. Each record is { t: time saved, v: value } or { t, del: true }.
// Records live in this browser. When the page runs inside Claude, they are also
// kept in the page's private database, so they follow you between devices.
const Store = (() => {
  const PRE = 'linkslog:', mem = {};
  let col = null, failed = false;
  const queue = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith(PRE)) try { mem[k.slice(PRE.length)] = JSON.parse(localStorage.getItem(k)); } catch { /* skip a damaged record */ }
    }
  } catch { failed = true; }

  function local(key, rec) {
    mem[key] = rec;
    try { localStorage.setItem(PRE + key, JSON.stringify(rec)); failed = false; } catch { failed = true; }
  }
  async function push(key) {
    if (!col) return;
    if (queue[key]) { queue[key] = 'again'; return; }
    do {
      queue[key] = 'busy';
      const rec = mem[key];
      try { await col.doc(key).set({ t: rec.t, del: !!rec.del, j: JSON.stringify(rec.v ?? null) }); } catch (e) { console.warn('sync', e); break; }
    } while (queue[key] === 'again');
    delete queue[key];
  }
  const write = (key, rec) => { local(key, rec); push(key); };

  return {
    get: key => mem[key] && !mem[key].del ? mem[key].v : undefined,
    set: (key, v) => write(key, { t: Date.now(), v }),
    del: key => { if (mem[key]) write(key, { t: Date.now(), del: true }); },
    all: kind => Object.keys(mem).filter(k => k.startsWith(kind + '-') && !mem[k].del).map(k => mem[k].v),
    broken: () => failed && !col,
    synced: () => !!col,
    async connect() {
      if (!window.claude || !window.claude.use) return false;
      try {
        const db = await window.claude.use('db');
        if (!db) return false;
        const c = db.collection('kv'), snap = await c.get();
        let changed = false; const seen = {};
        snap.docs.forEach(d => {
          const r = d.data(); seen[d.id] = r.t;
          if (!mem[d.id] || r.t > mem[d.id].t) { local(d.id, r.del ? { t: r.t, del: true } : { t: r.t, v: JSON.parse(r.j) }); changed = true; }
        });
        col = c;
        Object.keys(mem).forEach(k => { if (!(seen[k] >= mem[k].t)) push(k); });
        return changed;
      } catch (e) { console.warn('sync', e); return false; }
    },
  };
})();
