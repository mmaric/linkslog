// Handicap and stats maths. No DOM, no storage.
// Follows the World Handicap System (2024): best 8 of 20, net double bogey,
// 9-hole scores, soft/hard cap and exceptional scores.
// Not covered: the daily playing-conditions adjustment, which only an official service can publish.
const Engine = (() => {
  const r1 = x => Math.round(x * 10) / 10;
  const sum = (a, f = x => x) => a.reduce((t, x) => t + f(x), 0);
  const avg = a => a.length ? sum(a) / a.length : null;
  const isNine = r => r.type !== 'full';

  // [differentials used, adjustment] by number of scores on record
  function scale(n) {
    if (n < 3) return null;
    if (n === 3) return [1, -2];
    if (n === 4) return [1, -1];
    if (n === 5) return [1, 0];
    if (n === 6) return [2, -1];
    if (n <= 8) return [2, 0];
    if (n <= 11) return [3, 0];
    if (n <= 14) return [4, 0];
    if (n <= 16) return [5, 0];
    if (n <= 18) return [6, 0];
    return n === 19 ? [7, 0] : [8, 0];
  }

  function courseHandicap(index, tee, par, nine = false) {
    if (index == null) return null;
    const k = nine ? 0.5 : 1;
    return Math.round(index * k * tee.slope / 113 + (tee.rating * k - par));
  }

  // Strokes received on each hole, keyed by hole number.
  function strokes(hcp, holes) {
    const out = {}, n = holes.length;
    if (hcp == null || !n) return out;
    const each = Math.floor(hcp / n), extra = hcp - each * n;
    [...holes].sort((a, b) => a.si - b.si).forEach((h, i) => { out[h.n] = each + (i < extra ? 1 : 0); });
    return out;
  }

  const gross = r => r.holes ? sum(r.holes, h => h.score || 0) : r.gross;
  const complete = r => r.holes ? r.holes.length > 0 && r.holes.every(h => h.score) : r.gross > 0;
  const roundPar = r => r.holes ? sum(r.holes.filter(h => h.score), h => h.par) : r.par;

  // Gross score with each hole capped at net double bogey (par + 5 before an index exists).
  function adjusted(r, index) {
    if (!r.holes) return r.gross;
    const st = index == null ? null : strokes(courseHandicap(index, r, roundPar(r), isNine(r)), r.holes);
    return sum(r.holes, h => Math.min(h.score, st ? Math.max(h.par + 2 + st[h.n], 1) : h.par + 5));
  }

  const sortRounds = rs => [...rs].sort((a, b) => a.date.localeCompare(b.date) || (a.ts || 0) - (b.ts || 0));

  // Expected 9-hole differential. The USGA does not publish its table; this linear fit
  // reproduces its worked example (index 14.0 -> 8.5).
  const expected9 = index => 0.52 * index + 1.197;

  function compute(rounds) {
    const recs = [], per = {}, history = [];
    let index = null, waiting = null;

    const current = () => {
      const last = recs.slice(-20), s = scale(last.length);
      if (!s) return null;
      const used = [...last].sort((a, b) => a.diff - b.diff).slice(0, s[0]);
      return { value: r1(avg(used.map(x => x.diff)) + s[1]), used, last };
    };

    for (const r of sortRounds(rounds)) {
      if (!complete(r) || r.excluded) { per[r.id] = { diff: null, why: r.excluded ? 'excluded' : 'incomplete' }; continue; }
      const before = index, k = isNine(r) ? 0.5 : 1;
      const adj = adjusted(r, before);
      let diff = (adj - r.rating * k) * 113 / r.slope, joined = null;
      if (isNine(r)) {
        if (before != null) diff += expected9(before);
        else if (waiting) { diff += waiting.raw; joined = waiting.id; waiting = null; }
        else { waiting = { raw: diff, id: r.id }; per[r.id] = { diff: null, adj, why: 'waiting' }; continue; }
      }
      const rec = { id: r.id, date: r.date, diff: r1(diff) };
      recs.push(rec);
      per[r.id] = { diff: rec.diff, adj, before, joined };
      if (joined) per[joined] = { ...per[joined], diff: null, why: 'joined' };

      if (before != null && before - rec.diff >= 7) {
        const cut = before - rec.diff >= 10 ? 2 : 1;
        recs.slice(-20).forEach(x => { x.diff = r1(x.diff - cut); });
        per[r.id].exceptional = cut;
      }
      const c = current();
      if (!c) continue;
      let v = c.value;
      if (recs.length > 20) {
        const from = shiftYear(r.date), past = history.filter(h => h.count >= 20 && h.date >= from);
        if (past.length) {
          const low = Math.min(...past.map(h => h.index));
          if (v - low > 3) v = r1(low + 3 + (v - low - 3) * 0.5);
          v = Math.min(v, r1(low + 5));
        }
      }
      index = Math.min(v, 54);
      per[r.id].after = index;
      history.push({ id: r.id, date: r.date, index, count: recs.length });
    }
    const c = current();
    return {
      index, history, per, count: recs.length,
      last: c ? c.last : recs, used: new Set(c ? c.used.map(x => x.id) : []),
      low: history.length ? Math.min(...history.map(h => h.index)) : null,
    };
  }
  const shiftYear = d => (+d.slice(0, 4) - 1) + d.slice(4);

  const gir = h => h.score && h.putts != null ? h.score - h.putts <= h.par - 2 : null;

  function stats(rounds) {
    const done = rounds.filter(complete);
    const full = done.filter(r => !isNine(r));
    const holes = rounds.flatMap(r => (r.holes || []).filter(h => h.score));
    const pct = (a, b) => b ? Math.round(a / b * 100) : null;
    const per18 = (list, f) => list.length ? sum(list, f) / list.length * 18 : null;
    const fw = holes.filter(h => h.par > 3 && h.fir);
    const pt = holes.filter(h => h.putts != null);
    const hit = pt.filter(gir), missed = pt.filter(h => !gir(h)), sand = holes.filter(h => h.sand);
    const d = h => h.score - h.par;
    const byPar = p => { const l = holes.filter(h => h.par === p); return l.length ? avg(l.map(h => h.score)) : null; };
    const clubs = {};
    holes.forEach(h => (h.shots || []).forEach(s => (clubs[s.club] ||= []).push(s.m)));
    return {
      rounds: done.length, holes: holes.length,
      avg: avg(full.map(gross)), best: full.length ? Math.min(...full.map(gross)) : null,
      vsPar: per18(holes, d),
      fir: pct(fw.filter(h => h.fir === 'H').length, fw.length), firN: fw.length,
      left: pct(fw.filter(h => h.fir === 'L').length, fw.length),
      right: pct(fw.filter(h => h.fir === 'R').length, fw.length),
      gir: pct(hit.length, pt.length), girN: pt.length,
      putts: per18(pt, h => h.putts), puttsGir: hit.length ? avg(hit.map(h => h.putts)) : null,
      threePutt: pct(pt.filter(h => h.putts >= 3).length, pt.length),
      onePutt: pct(pt.filter(h => h.putts <= 1).length, pt.length),
      scramble: pct(missed.filter(h => d(h) <= 0).length, missed.length), scrambleN: missed.length,
      sand: pct(sand.filter(h => d(h) <= 0).length, sand.length), sandN: sand.length,
      pen: per18(holes, h => h.pen || 0),
      par3: byPar(3), par4: byPar(4), par5: byPar(5),
      dist: [
        ['Eagle or better', holes.filter(h => d(h) <= -2).length], ['Birdie', holes.filter(h => d(h) === -1).length],
        ['Par', holes.filter(h => d(h) === 0).length], ['Bogey', holes.filter(h => d(h) === 1).length],
        ['Double', holes.filter(h => d(h) === 2).length], ['Triple or worse', holes.filter(h => d(h) > 2).length],
      ],
      clubs: Object.entries(clubs).map(([club, l]) => ({ club, n: l.length, avg: avg(l), max: Math.max(...l) })).sort((a, b) => b.avg - a.avg),
    };
  }

  // Accepts this app's rounds and exports from the desktop Linkslog.
  function normalise(r) {
    if (r.rating != null && r.type) return r;
    if (r.courseRating == null || !Array.isArray(r.holes)) return null;
    return {
      id: r.id, date: r.date, ts: 0, courseId: r.courseId, courseName: r.courseName, teeId: r.teeId, teeName: r.teeName,
      rating: r.courseRating, slope: r.slope, type: r.roundType || 'full', par: r.totalPar,
      holes: r.holes.map(h => ({
        n: h.n, par: h.par, si: h.si, yards: h.yards, score: h.score || null, putts: h.putts ?? null,
        fir: h.fir === true ? 'H' : h.fir === false ? 'M' : null, pen: h.penalties || 0, sand: false,
      })),
    };
  }

  return { compute, stats, courseHandicap, strokes, gross, complete, roundPar, adjusted, isNine, gir, sortRounds, normalise, expected9, scale, sum, avg, r1 };
})();
if (typeof module !== 'undefined') module.exports = Engine;
