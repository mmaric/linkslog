const test = require('node:test'), assert = require('node:assert');
const E = require('../docs/engine.js'), G = require('../docs/geo.js');
const holes = s => Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1, score: s, putts: 2 }));
const quick = (i, gross, x = {}) => ({ id: 'r' + i, date: `2026-01-${String(i + 1).padStart(2, '0')}`, type: 'full', gross, par: 72, rating: 72, slope: 113, ...x });

test('index needs three scores and applies the short-record adjustment', () => {
  assert.equal(E.compute([quick(0, 90), quick(1, 92)]).index, null);
  assert.equal(E.compute([quick(0, 90), quick(1, 92), quick(2, 95)]).index, 16);
  assert.equal(E.compute([90, 92, 95, 88].map((g, i) => quick(i, g))).index, 15);
  assert.equal(E.compute([90, 92, 95, 88, 99, 86].map((g, i) => quick(i, g))).index, 14);
});
test('twenty scores use the best eight', () => {
  const c = E.compute(Array.from({ length: 20 }, (_, i) => quick(i, 82 + (i % 10))));
  assert.equal(c.used.size, 8); assert.equal(c.index, 11.5);
});
test('soft and hard caps limit a rise from the low index', () => {
  const good = Array.from({ length: 20 }, (_, i) => quick(i, 82));
  const bad = Array.from({ length: 20 }, (_, i) => quick(i, 102, { id: 'b' + i, date: `2026-02-${String(i + 1).padStart(2, '0')}` }));
  assert.equal(E.compute([...good, ...bad]).index, 15);
});
test('exceptional score lowers recent differentials', () => {
  const c = E.compute([...Array.from({ length: 5 }, (_, i) => quick(i, 92)), quick(5, 82)]);
  assert.equal(c.per.r5.exceptional, 2);
});
test('strokes and course handicap', () => {
  assert.equal(E.courseHandicap(10, { slope: 133, rating: 72.5 }, 72), 12);
  const s = E.strokes(20, holes(4)); assert.equal(s[1], 2); assert.equal(s[3], 1);
  const p = E.strokes(-1, holes(4)); assert.equal(p[18], -1); assert.equal(p[1], 0);
});
test('net double bogey caps a blow-up hole', () => {
  const h = holes(4); h[17].score = 12;
  const r = { holes: h, rating: 72, slope: 113, type: 'full' };
  assert.equal(E.adjusted(r, 0), 68 + 6); assert.equal(E.adjusted(r, null), 68 + 9);
});
test('nine-hole score matches the USGA worked example', () => {
  assert.equal(E.r1(7.2 + E.expected9(14)), 15.7);
});
test('two nines join before an index exists', () => {
  const n = i => quick(i, 45, { type: 'front9', par: 36 });
  const c = E.compute([n(0), n(1)]); assert.equal(c.count, 1); assert.equal(c.per.r1.diff, 18);
});
test('desktop Linkslog rounds import', () => {
  const r = E.normalise({ id: 'a', date: '2026-07-31', courseRating: 70.6, slope: 127, roundType: 'full', holes: [{ n: 1, par: 4, si: 1, score: 5, putts: 2, fir: true, penalties: 1 }] });
  assert.equal(r.holes[0].fir, 'H'); assert.equal(r.holes[0].pen, 1); assert.equal(r.rating, 70.6);
});

const O = [43.3, -79.9], at = (x, y) => G.unxy([x, -y], O); // metres east, north
const way = (golf, pts, t = {}) => ({ type: 'way', tags: { golf, ...t }, geometry: pts.map(([x, y]) => { const p = at(x, y); return { lat: p[0], lon: p[1] }; }) });
const box = (x, y, w) => [[x - w, y - w], [x + w, y - w], [x + w, y + w], [x - w, y + w], [x - w, y - w]];
test('front, middle, back and hazards', () => {
  const g = G.parse({ elements: [
    way('hole', [[0, 0], [0, 300]], { ref: '1', par: '4' }), way('hole', [[900, 0], [900, 300]], { ref: '1', par: '3' }),
    way('hole', [[40, 300], [40, 0]], { ref: '2', par: '4' }),
    way('green', box(0, 300, 10)), way('bunker', box(30, 200, 5)), way('bunker', box(400, 200, 5)),
  ] }, { holes: [{ n: 1, par: 4 }, { n: 2, par: 4 }] });
  const d = G.green(at(0, 0), g.holes[1].green);
  assert.deepEqual([d.front, d.mid, d.back].map(Math.round), [290, 300, 310]);
  const hz = G.hazards(at(0, 0), g.holes[1]);
  assert.equal(hz.length, 1); assert.equal(hz[0].side, 'right');
  assert.ok(hz[0].reach > 194 && hz[0].carry < 210);
  assert.ok(!g.holes[2].green.poly);
});
test('edges marked by hand give a front and back from either side', () => {
  const g = { c: at(0, 300), f: at(0, 288), b: at(0, 314) }, r = d => [d.front, d.mid, d.back].map(Math.round);
  assert.deepEqual(r(G.green(at(0, 0), g)), [288, 300, 314]);
  assert.deepEqual(r(G.green(at(0, 600), g)), [286, 300, 312]);
  assert.equal(G.green(at(0, 0), { c: g.c }).front, undefined);
});
test('a point set by hand finds the outline around it', () => {
  const near = box(0, 300, 10).slice(0, 4).map(p => at(...p)), other = box(60, 300, 10).slice(0, 4).map(p => at(...p));
  const poly = G.outline(at(4, 303), [other, near]);
  assert.equal(poly, near); assert.equal(G.outline(at(30, 300), [other, near]), undefined);
  const d = G.green(at(4, 0), { c: at(4, 303), poly });
  assert.deepEqual([d.front, d.back].map(Math.round), [290, 310]);
});
