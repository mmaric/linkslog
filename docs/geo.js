// Course geometry from OpenStreetMap, and distances. Points are [lat, lng]; distances are metres.
const Geo = (() => {
  const RAD = Math.PI / 180, R = 6371008.8;
  const xy = (p, o) => [(p[1] - o[1]) * RAD * R * Math.cos(o[0] * RAD), -(p[0] - o[0]) * RAD * R]; // x east, y south
  const unxy = (q, o) => [o[0] - q[1] / (RAD * R), o[1] + q[0] / (RAD * R * Math.cos(o[0] * RAD))];
  const dist = (a, b) => Math.hypot(...xy(a, b));
  const centre = poly => {
    const o = poly[0]; let A = 0, X = 0, Y = 0;
    const q = poly.map(p => xy(p, o));
    q.forEach((a, i) => { const b = q[(i + 1) % q.length], c = a[0] * b[1] - b[0] * a[1]; A += c; X += (a[0] + b[0]) * c; Y += (a[1] + b[1]) * c; });
    return Math.abs(A) < 1e-6 ? o : unxy([X / (3 * A), Y / (3 * A)], o);
  };
  const inside = (p, poly) => {
    let hit = false; const q = poly.map(v => xy(v, p));
    for (let i = 0, j = q.length - 1; i < q.length; j = i++) {
      const [a, b] = [q[i], q[j]];
      if ((a[1] > 0) !== (b[1] > 0) && 0 < (b[0] - a[0]) * -a[1] / (b[1] - a[1]) + a[0]) hit = !hit;
    }
    return hit;
  };

  // The mapped outline that a point on a green belongs to.
  const outline = (p, polys) => polys.find(poly => inside(p, poly));

  // Front / middle / back of the green along the line from the player through its centre.
  // Edges marked by hand win over an outline.
  function green(from, g) {
    const mid = g.c, m = dist(from, mid);
    if (g.f && g.b) { const [front, back] = [dist(from, g.f), dist(from, g.b)].sort((a, b) => a - b); return { front, mid: m, back }; }
    if (!g.poly || m < 1) return { mid: m };
    const q = g.poly.map(p => xy(p, from)), c = xy(mid, from), u = [c[0] / m, c[1] / m], hits = [];
    q.forEach((a, i) => {
      const b = q[(i + 1) % q.length], sa = u[0] * a[1] - u[1] * a[0], sb = u[0] * b[1] - u[1] * b[0];
      if ((sa > 0) === (sb > 0)) return;
      const t = sa / (sa - sb), d = u[0] * (a[0] + t * (b[0] - a[0])) + u[1] * (a[1] + t * (b[1] - a[1]));
      hits.push(d);
    });
    if (hits.length < 2) return { mid: m };
    return { front: Math.max(0, Math.min(...hits)), mid: m, back: Math.max(...hits) };
  }

  const segDist = (p, line) => {
    const q = line.map(v => xy(v, p)); let best = Infinity;
    for (let i = 0; i < q.length - 1; i++) {
      const [a, b] = [q[i], q[i + 1]], d = [b[0] - a[0], b[1] - a[1]], l = d[0] ** 2 + d[1] ** 2;
      const t = l ? Math.max(0, Math.min(1, -(a[0] * d[0] + a[1] * d[1]) / l)) : 0;
      best = Math.min(best, Math.hypot(a[0] + t * d[0], a[1] + t * d[1]));
    }
    return q.length === 1 ? Math.hypot(...q[0]) : best;
  };

  // Bunkers and water still ahead of the player: distance to reach and to carry.
  function hazards(from, hole) {
    const c = xy(hole.green.c, from), m = Math.hypot(...c) || 1, u = [c[0] / m, c[1] / m];
    return (hole.haz || []).map(h => {
      const q = h.poly.map(p => xy(p, from)), d = q.map(p => Math.hypot(...p));
      const mid = [0, 1].map(k => q.reduce((t, p) => t + p[k], 0) / q.length);
      const ahead = mid[0] * u[0] + mid[1] * u[1], side = u[0] * mid[1] - u[1] * mid[0];
      return { kind: h.kind, reach: Math.min(...d), carry: Math.max(...d), ahead, side: Math.abs(side) < 8 ? 'centre' : side > 0 ? 'right' : 'left' };
    }).filter(h => h.ahead > 0 && h.reach > 10 && h.reach < m + 30).sort((a, b) => a.reach - b.reach);
  }

  const query = ([lat, lng], radius = 2200) =>
    `[out:json][timeout:40];(way["golf"~"^(hole|green|bunker|fairway|tee|water_hazard|lateral_water_hazard)$"](around:${radius},${lat.toFixed(5)},${lng.toFixed(5)});` +
    `relation["golf"~"^(green|fairway|water_hazard|lateral_water_hazard)$"](around:${radius},${lat.toFixed(5)},${lng.toFixed(5)}););out geom;`;

  const round = p => [+p[0].toFixed(6), +p[1].toFixed(6)];
  function shape(el) {
    const g = el.geometry || (el.members || []).filter(m => m.role !== 'inner' && m.geometry).map(m => m.geometry).sort((a, b) => b.length - a.length)[0];
    if (!g) return null;
    const pts = g.filter(Boolean).map(p => round([p.lat, p.lon]));
    const closed = pts.length > 3 && pts[0][0] === pts.at(-1)[0] && pts[0][1] === pts.at(-1)[1];
    return closed ? pts.slice(0, -1) : pts;
  }

  // Turns an Overpass answer into { holes: { 1: {line, green, haz, fair, tees} } } for this course.
  function parse(osm, course) {
    const by = { hole: [], green: [], bunker: [], fairway: [], tee: [], water: [] };
    for (const el of osm.elements || []) {
      const t = el.tags || {}, pts = shape(el), k = /water/.test(t.golf) ? 'water' : t.golf;
      if (pts && pts.length > 1 && by[k]) by[k].push({ t, pts });
    }
    // Two courses can share a site, so several ways can claim the same number. Choose the
    // set with the shortest walk from each green to the next tee, preferring matching pars.
    const cand = course.holes.map(h => by.hole.filter(x => parseInt(x.t.ref, 10) === h.n)
      .map(x => ({ ...x, cost: x.t.par && +x.t.par !== h.par ? 400 : 0 })));
    let prev = null;
    cand.forEach((list, i) => {
      if (!list.length) return;
      list.forEach(x => {
        x.total = x.cost; x.from = null;
        if (!prev) return;
        let best = Infinity;
        prev.forEach(p => { const c = p.total + dist(p.pts.at(-1), x.pts[0]); if (c < best) { best = c; x.from = p; } });
        x.total = best + x.cost;
      });
      list.forEach(x => { x.i = i; });
      prev = list;
    });
    const holes = {};
    let at = prev && prev.reduce((a, b) => b.total < a.total ? b : a);
    for (; at; at = at.from) {
      const line = at.pts, end = line.at(-1);
      const g = by.green.map(x => ({ x, d: inside(end, x.pts) ? 0 : segDist(end, x.pts) })).sort((a, b) => a.d - b.d)[0];
      const poly = g && g.d < 45 ? g.x.pts : null;
      const near = (list, m) => list.filter(x => segDist(centre(x.pts), line) < m || x.pts.some(p => segDist(p, line) < m * 0.7)).map(x => x.pts);
      holes[course.holes[at.i].n] = {
        line, green: poly ? { c: round(centre(poly)), poly } : { c: end },
        haz: [...near(by.bunker, 45).map(p => ({ kind: 'Bunker', poly: p })), ...near(by.water, 50).map(p => ({ kind: 'Water', poly: p }))],
        fair: near(by.fairway, 25), tees: near(by.tee, 20),
      };
    }
    return { holes, greens: by.green.map(x => x.pts).filter(p => p.length > 2), src: 'osm' };
  }

  const pause = ms => { const c = new AbortController(); setTimeout(() => c.abort(), ms); return c.signal; };
  async function fetchCourse(course, at) {
    const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', body: new URLSearchParams({ data: query(at) }), signal: pause(45000) });
    if (!res.ok) throw new Error('map server ' + res.status);
    return parse(await res.json(), course);
  }
  async function find(course) {
    const res = await fetch('https://nominatim.openstreetmap.org/search?' + new URLSearchParams({ format: 'json', limit: '1', q: course.name.replace(/[–-].*$/, '').trim() + ', ' + course.location.split(',').pop().trim() }), { signal: pause(15000) });
    const d = res.ok ? await res.json() : [];
    return d[0] ? [+d[0].lat, +d[0].lon] : null;
  }
  return { xy, unxy, dist, centre, inside, outline, green, hazards, parse, query, fetchCourse, find };
})();
if (typeof module !== 'undefined') module.exports = Geo;
