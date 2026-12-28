// Linkslog mobile: screens and actions. Every screen is a function that returns HTML;
// a tap on [data-a] runs the action of that name with data-v as its value.
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const day = (d, y = true) => { const [a, b, c] = d.split('-'); return `${MON[b - 1]} ${+c}${y ? ', ' + a : ''}`; };
const vs = n => n === 0 ? 'E' : n > 0 ? '+' + n : '−' + -n;
const idx = n => n == null ? '–' : n < 0 ? '+' + (-n).toFixed(1) : n.toFixed(1);
const fx = (n, d = 1, u = '') => n == null ? '–' : n.toFixed(d) + u;
const pc = n => n == null ? '–' : n + '%';
const TYPES = { full: '18 holes', front9: 'Front 9', back9: 'Back 9' };
const CLUBS = ['Driver', '3 wood', '5 wood', 'Hybrid', '3 iron', '4 iron', '5 iron', '6 iron', '7 iron', '8 iron', '9 iron', 'PW', 'GW', 'SW', 'LW'];
const VERSION = 10;
const HOSTED = window.top === window; // the live location and maps need the home-screen version

const I = Object.fromEntries(Object.entries({
  home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', rounds: '<path d="M5 4h14v16H5zM9 8h6M9 12h6M9 16h3"/>',
  play: '<path d="M8 21V3l10 5-10 5"/><path d="M4 21h9"/>', stats: '<path d="M5 20v-7M12 20V5M19 20v-11"/>',
  courses: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  gear: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
}).map(([k, v]) => [k, `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${v}</svg>`]));

/* ---------- data ---------- */
const courses = () => {
  const own = Object.fromEntries(Store.all('course').map(c => [c.id, c]));
  const list = COURSES.map(c => own[c.id] || c);
  Object.values(own).forEach(c => { if (!COURSES.some(x => x.id === c.id)) list.push(c); });
  return list.filter(c => !c.hidden);
};
const course = id => courses().find(c => c.id === id);
const rounds = () => Engine.sortRounds(Store.all('round'));
const prefs = () => ({ unit: 'yd', ...Store.get('prefs') });
const setPref = o => Store.set('prefs', { ...prefs(), ...o });
const active = () => Store.get('active');
let calcFor = null, calcOut = null;
const calc = () => { const rs = rounds(), k = JSON.stringify(rs); if (k !== calcFor) { calcFor = k; calcOut = Engine.compute(rs); } return calcOut; };
const conv = m => prefs().unit === 'm' ? m : m * 1.0936133;
const len = m => m == null ? '–' : Math.round(conv(m));
const far = m => m < 900 ? `${len(m)} ${prefs().unit}` : (m / 1000).toFixed(m < 1e4 ? 1 : 0) + ' km';
const yards = y => y ? (prefs().unit === 'm' ? Math.round(y / 1.0936133) + ' m' : y + ' yd') : '';

/* ---------- screen state ---------- */
const ui = { view: 'home', id: null, stat: '20', q: '', setup: null, form: null, map: null, trail: [] };
const go = (view, id = null) => { if (ui.view !== view || ui.id !== id) ui.trail.push([ui.view, ui.id]); ui.view = view; ui.id = id; ui.map = null; if (view === 'hole') autoGps(); render(); scrollTo(0, 0); };
const back = () => { const [v, id] = ui.trail.pop() || ['home', null]; ui.view = v; ui.id = id; ui.map = null; render(); scrollTo(0, 0); };
let toastTimer;
const toast = t => { const e = $('#toast'); e.textContent = t; e.className = 'on'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { e.className = ''; }, 2600); };
let onYes = null;
const sheet = html => { $('#sheet').innerHTML = `<div role="dialog" aria-modal="true">${html}</div>`; $('#sheet').hidden = false; };
const closeSheet = () => { $('#sheet').hidden = true; onYes = null; };
const confirmSheet = (title, text, yes, fn, warn = true) => {
  sheet(`<h2>${esc(title)}</h2><p class="dim">${esc(text)}</p><button class="btn ${warn ? 'warn' : ''}" data-a="yes">${esc(yes)}</button><button class="btn alt" data-a="closeSheet">Go back</button>`);
  onYes = fn;
};

/* ---------- shared pieces ---------- */
const bar = (title, sub = '', right = '') => `<header class="top"><div class="row"><button class="icon" data-a="back" aria-label="Back">${I.back}</button><div class="grow"><h2>${esc(title)}</h2>${sub ? `<p class="dim sm">${esc(sub)}</p>` : ''}</div>${right}</div></header>`;
const plain = (title, right = '') => `<header class="top"><div class="row"><h1 class="grow">${title}</h1>${right}</div></header>`;
const mark = h => { if (!h.score) return '<span class="m">·</span>'; const d = h.score - h.par; return `<span class="m ${d <= -2 ? 'eagle' : d === -1 ? 'birdie' : d === 1 ? 'bogey' : d >= 2 ? 'double' : ''}">${h.score}</span>`; };
const total = (n, l) => `<div class="total"><b>${n}</b>${l.map(([v, t]) => `<div><b>${v}</b><span>${t}</span></div>`).join('')}</div>`;
const roundRow = (r, c) => {
  const g = Engine.gross(r), p = c.per[r.id] || {};
  const tag = p.diff != null ? 'Diff ' + p.diff.toFixed(1) : p.why === 'joined' ? 'Paired nine' : p.why === 'waiting' ? 'Waiting for another nine' : 'Not counted';
  return `<button data-a="round" data-v="${esc(r.id)}"><span class="grow"><b>${esc(r.courseName)}</b><span class="dim sm">${day(r.date)} · ${r.type === 'full' ? '' : TYPES[r.type] + ' · '}${tag}</span></span><span class="big">${g}<small>${vs(g - Engine.roundPar(r))}</small></span></button>`;
};

// The last round, hole by hole, marked the way a paper card is.
const strip = r => r.holes ? [r.holes.slice(0, 9), r.holes.slice(9)].filter(l => l.length).map(l => `<span class="strip">${l.map(h => `<span><small>${h.n}</small>${mark(h)}</span>`).join('')}</span>`).join('') : '';
// Every score on record as a bar, with the ones that make the index filled in.
const bars20 = c => {
  const v = c.last.map(x => x.diff), lo = Math.min(...v) - 3, hi = Math.max(...v);
  return `<button class="used" data-a="go" data-v="handicap" aria-label="Handicap details"><span class="cols">${c.last.map(x => `<i class="${c.used.has(x.id) ? 'on' : ''}" style="height:${Math.round((x.diff - lo) / (hi - lo) * 100)}%"></i>`).join('')}</span><span class="dim sm">Last ${c.last.length} scores. The <b>${c.used.size === 1 ? 'solid one makes' : c.used.size + ' solid ones make'}</b> your index.</span></button>`;
};

// One line in one colour; touch or drag to read each point.
let charts = [];
function chart(points, fmt, low = false) {
  charts.push({ points, fmt, low });
  return `<div class="chart" data-chart="${charts.length - 1}"><div class="tip dim">Touch the line to see each round</div><svg role="img" aria-label="${esc(points.map(p => day(p.date) + ' ' + fmt(p.v)).join(', '))}"></svg></div>`;
}
function drawCharts() {
  document.querySelectorAll('[data-chart]').forEach(el => {
    const { points, fmt, low } = charts[el.dataset.chart], svg = el.querySelector('svg'), W = svg.clientWidth, H = 150, L = 34, T = 12, B = 24;
    const v = points.map(p => p.v); let lo = Math.min(...v), hi = Math.max(...v); if (hi - lo < 2) { lo -= 1; hi += 1; }
    const X = i => points.length < 2 ? (W + L) / 2 : L + 6 + i * (W - L - 18) / (points.length - 1), Y = n => T + (hi - n) * (H - T - B) / (hi - lo);
    const last = points.length - 1;
    svg.innerHTML = [hi, lo].map(n => `<line x1="${L}" x2="${W}" y1="${Y(n)}" y2="${Y(n)}" stroke="var(--line)"/><text x="0" y="${Y(n) + 4}">${Math.round(n)}</text>`).join('') +
      `<polyline points="${points.map((p, i) => X(i) + ',' + Y(p.v)).join(' ')}" fill="none" stroke="var(--ink)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>` +
      (low && last ? `<circle r="5" cx="${X(v.indexOf(Math.min(...v)))}" cy="${Y(Math.min(...v))}" fill="var(--bg)" stroke="var(--under)" stroke-width="2.5"/>` : '') +
      `<line class="x" y1="${T}" y2="${H - B}" stroke="var(--dim)" visibility="hidden"/><circle class="d" r="5" cx="${X(last)}" cy="${Y(v[last])}" fill="var(--ink)" stroke="var(--bg)" stroke-width="2"/>` +
      `<text x="${L}" y="${H - 4}">${day(points[0].date, false)}</text>${last ? `<text x="${W}" y="${H - 4}" text-anchor="end">${day(points[last].date, false)}</text>` : ''}`;
    const show = e => {
      const x = e.clientX - svg.getBoundingClientRect().left; let i = 0;
      points.forEach((_, k) => { if (Math.abs(X(k) - x) < Math.abs(X(i) - x)) i = k; });
      const d = svg.querySelector('.d'), l = svg.querySelector('.x');
      d.setAttribute('cx', X(i)); d.setAttribute('cy', Y(v[i])); l.setAttribute('x1', X(i)); l.setAttribute('x2', X(i)); l.setAttribute('visibility', 'visible');
      el.querySelector('.tip').textContent = `${day(points[i].date)}: ${fmt(v[i])}`;
    };
    svg.onpointerdown = svg.onpointermove = show;
  });
}

function scorecard(holes, hcp, tap, hide) {
  const st = Engine.strokes(hcp, holes), yes = '<svg class="tick" viewBox="0 0 14 14" role="img" aria-label="Yes"><path d="M2 7.5l3.5 3.5L12 3.5"/></svg>';
  const miss = { H: yes, L: '<span role="img" aria-label="Missed left">←</span>', R: '<span role="img" aria-label="Missed right">→</span>', M: '<span role="img" aria-label="Missed">✗</span>' };
  const part = (l, name) => {
    if (!l.length) return '';
    const row = (t, f, tot, cls = '') => `<tr class="${cls}"><th scope="row">${t}</th>${l.map(h => `<td>${f(h)}</td>`).join('')}<td>${tot}</td></tr>`, add = f => Engine.sum(l, f);
    return `<table class="sc${tap ? ' tap' : ''}"><tr class="hd"><th scope="col">Hole</th>${l.map(h => `<th scope="col">${tap ? `<button data-a="hole" data-v="${h.n}" aria-label="Hole ${h.n}">${h.n}</button>` : h.n}</th>`).join('')}<th scope="col">${name}</th></tr>
    ${l.some(h => h.yards) ? row(prefs().unit === 'm' ? 'Metres' : 'Yards', h => h.yards ? parseInt(yards(h.yards)) : '', parseInt(yards(add(h => h.yards || 0))), 'lo') : ''}${row('Par', h => h.par, add(h => h.par))}
    ${row('HCP', h => h.si + (st[h.n] > 0 ? `<b class="st" aria-label="${st[h.n]} received">${'•'.repeat(st[h.n])}</b>` : ''), '', 'lo')}${row('Score', mark, hide ? '' : add(h => h.score || 0) || '', 'big')}
    ${row('Putts', h => h.putts ?? '', add(h => h.putts || 0) || '')}${row('Fairway', h => h.par < 4 ? '' : miss[h.fir] || '', l.filter(h => h.fir === 'H').length)}${row('Green', h => Engine.gir(h) ? yes : '', l.filter(Engine.gir).length)}${l.some(h => h.pen) ? row('Penalty', h => h.pen || '', add(h => h.pen || 0)) : ''}</table>`;
  };
  return part(holes.filter(h => h.n < 10), 'Out') + part(holes.filter(h => h.n > 9), 'In');
}

/* ---------- screens ---------- */
const V = {};
V.home = () => {
  const c = calc(), rs = rounds(), a = active(), s = Engine.stats(rs.slice(-20));
  const h = c.history, was = h.length > 1 ? h[h.length - 2].index : null, need = Math.max(0, 3 - c.count), change = was == null ? 0 : Engine.r1(c.index - was);
  const line = c.index == null ? (need === 1 ? 'One more 18-hole score sets your index' : `${need === 3 ? 'Three' : 'Two more'} 18-hole scores set your index`)
    : change ? `<b>${change < 0 ? 'Down' : 'Up'} ${Math.abs(change).toFixed(1)}</b><br>since last round` : `From your last ${c.last.length} scores`;
  const top = rs.at(-1), g = top && Engine.gross(top);
  return `<div class="pad home"><header class="hero"><div><h2>Handicap index</h2><button class="idx${c.index == null ? ' none' : ''}" data-a="go" data-v="handicap" aria-label="Handicap index ${idx(c.index)}, see details">${idx(c.index)}</button></div><div class="side"><button class="icon" data-a="go" data-v="settings" aria-label="Settings">${I.gear}</button><p class="dim">${line}${c.low == null ? '' : `<br>Lowest ${idx(c.low)}`}</p></div></header>
    ${c.index == null ? '' : bars20(c)}
    ${a ? `<div><button class="btn" data-a="go" data-v="hole">${I.play}Resume round, hole ${a.holes[a.at || 0].n}</button><button class="link warn" data-a="discard">${a.editing ? 'Discard changes' : 'Cancel round'}</button></div>` : `<button class="btn" data-a="play">${I.play}Start a round</button>`}
    ${rs.length ? `<section><div class="head"><h2>Last round</h2><button class="link" data-a="round" data-v="${esc(top.id)}">Full card</button></div>
    <button class="last" data-a="round" data-v="${esc(top.id)}"><span class="row"><span class="grow"><b>${esc(top.courseName)}</b><span class="dim sm">${day(top.date, false)}, ${esc(top.teeName)} tees</span></span><span class="dim">${vs(g - Engine.roundPar(top))}</span><span class="n44">${g}</span></span>${strip(top)}</button></section>
    <section><div class="head"><h2>Last ${Math.min(20, rs.length)} rounds</h2><button class="link" data-a="tab" data-v="stats">All stats</button></div>
    <div class="tiles"><div><b>${fx(s.avg)}</b><span>Score</span></div><div><b>${pc(s.fir)}</b><span>Fairways</span></div><div><b>${pc(s.gir)}</b><span>Greens</span></div><div><b>${fx(s.putts)}</b><span>Putts</span></div></div></section>
    ${rs.length > 1 ? `<section><div class="head"><h2>Earlier rounds</h2><button class="link" data-a="tab" data-v="rounds">See all</button></div><div class="list">${rs.slice(-4, -1).reverse().map(r => roundRow(r, c)).join('')}</div></section>` : ''}`
    : `<div class="card empty"><h2>No rounds yet</h2><p class="dim" style="margin:6px 0 16px">Start one on the first tee, add an old score, or bring in your rounds from the desktop Linkslog.</p><div class="stack"><button class="btn alt" data-a="quick">Add an old score</button><button class="btn alt" data-a="go" data-v="settings">Import rounds</button></div></div>`}</div>`;
};

V.rounds = () => {
  const c = calc(), rs = rounds().reverse(); let month = '';
  const groups = [];
  rs.forEach(r => { const m = r.date.slice(0, 7); if (m !== month) { month = m; groups.push([m, []]); } groups.at(-1)[1].push(r); });
  return plain('Rounds', `<button class="chip" data-a="quick">Add score</button>`) + `<div class="pad">${groups.map(([m, l]) => `<div class="head"><h2>${MON[+m.slice(5) - 1]} ${m.slice(0, 4)}</h2></div><div class="list">${l.map(r => roundRow(r, c)).join('')}</div>`).join('') || `<div class="card empty" style="margin-top:20px"><p class="dim">Your finished rounds will be listed here.</p></div>`}</div>`;
};

V.round = id => {
  const r = Store.get('round-' + id); if (!r) return V.rounds();
  const c = calc(), p = c.per[id] || {}, g = Engine.gross(r), s = Engine.stats([r]), nine = Engine.isNine(r);
  const ch = Engine.courseHandicap(p.before, r, Engine.roundPar(r), nine);
  const why = { waiting: 'Counts once you post another nine', joined: 'Paired with your next nine', incomplete: 'Not counted: holes are missing', excluded: 'Not counted: you turned it off' }[p.why];
  return bar(r.courseName, `${day(r.date)} · ${r.teeName} tees · ${TYPES[r.type]}`) + `<div class="pad stack" >
    ${total(g, [[vs(g - Engine.roundPar(r)), 'To par'], [ch == null ? '–' : g - ch, 'Net'], [fx(p.diff), 'Diff']])}
    ${r.holes ? `${scorecard(r.holes, ch)}<p class="dim sm">A circle is under par and a square is over.</p><div class="tiles"><div><b>${pc(s.fir)}</b><span>Fairways</span></div><div><b>${pc(s.gir)}</b><span>Greens</span></div><div><b>${s.girN ? Engine.sum(r.holes, h => h.putts || 0) : '–'}</b><span>Putts</span></div><div><b>${Engine.sum(r.holes, h => h.pen || 0)}</b><span>Penalties</span></div></div>` : ''}
    <div class="card">${[why && ['Handicap', why], p.adj != null && p.adj !== g && ['Adjusted score', p.adj], ch != null && ['Course handicap', vs(ch).replace('+', '').replace('−', '+')], p.exceptional && ['Exceptional score', `−${p.exceptional} on recent scores`], p.after != null && ['Index after this round', idx(p.after)], ['Rating and slope', `${r.rating} / ${r.slope}`]].filter(Boolean).map(([k, v]) => `<div class="kv"><span class="dim">${k}</span><b>${v}</b></div>`).join('')}</div>
    ${r.holes ? `<button class="btn alt" data-a="editRound" data-v="${esc(id)}">Edit scores</button>` : ''}
    <button class="btn alt" data-a="exclude" data-v="${esc(id)}">${r.excluded ? 'Count toward handicap' : 'Leave out of handicap'}</button><button class="btn warn" data-a="delRound" data-v="${esc(id)}">Delete round</button></div>`;
};

V.stats = () => {
  const all = rounds(), n = +ui.stat || all.length, rs = all.slice(-n), s = Engine.stats(rs), c = calc();
  const bars = (list, max, f) => `<div class="bars">${list.map(([k, v]) => `<div><span>${k}</span><i style="width:${v == null ? 0 : Math.max(0, v) / max * 100}%"></i><b>${f(v)}</b></div>`).join('')}</div>`;
  const full = rs.filter(r => r.type === 'full' && Engine.complete(r)), most = Math.max(1, ...s.dist.map(d => d[1]));
  const kv = l => l.map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`).join('');
  return plain('Stats', `<div class="seg">${[['5', 'Last 5'], ['20', 'Last 20'], ['0', 'All']].map(([v, t]) => `<button class="${ui.stat === v ? 'on' : ''}" data-a="stat" data-v="${v}" aria-pressed="${ui.stat === v}">${t}</button>`).join('')}</div>`) + `<div class="pad stats">
  ${!s.rounds ? '<div class="card empty"><h2>Nothing to show yet</h2><p class="dim">Finish a round and your stats appear here.</p></div>' : `
  <section><div class="avg"><div><b>${fx(s.avg)}</b><span>Average score</span></div><div><b>${s.vsPar == null ? '–' : vs(Engine.r1(s.vsPar))}</b><span>To par</span></div><div><b>${s.best ?? '–'}</b><span>Best</span></div></div>${full.length > 1 ? chart(full.map(r => ({ date: r.date, v: Engine.gross(r) })), v => v, true) : ''}</section>
  ${c.history.length > 1 && n > 1 ? `<section><h2>Handicap index</h2>${chart(c.history.slice(-n).map(h => ({ date: h.date, v: h.index })), idx)}</section>` : ''}
  ${s.holes ? `<section><h2>Off the tee</h2>${s.fir != null && !s.left && !s.right ? `<div class="fair" style="grid-template-columns:minmax(116px,${s.fir || 1}fr) minmax(100px,${100 - s.fir || 1}fr)"><div class="c"><b>${pc(s.fir)}</b><span>Fairways hit</span></div><div><b>${pc(100 - s.fir)}</b><span>Missed</span></div></div>`
    : `<div class="fair" style="grid-template-columns:minmax(76px,${s.left || 1}fr) minmax(116px,${s.fir || 1}fr) minmax(76px,${s.right || 1}fr)"><div><b>${pc(s.left)}</b><span>Left</span></div><div class="c"><b>${pc(s.fir)}</b><span>Fairways hit</span></div><div><b>${pc(s.right)}</b><span>Right</span></div></div>`}<p class="dim sm" style="margin-top:6px">From ${s.firN} par 4s and 5s${s.left + s.right && 100 - s.fir - s.left - s.right > 2 ? `. The side was not recorded for ${100 - s.fir - s.left - s.right}%` : ''}</p></section>
  <section><h2>Approach and short game</h2>${kv([['Greens in regulation', pc(s.gir)], [`Saved par after a missed green`, pc(s.scramble)], [`Saved par from sand (${s.sandN})`, pc(s.sand)], ['Penalties a round', fx(s.pen)]])}</section>
  <section><h2>Putting</h2>${kv([['Putts a round', fx(s.putts)], ['Putts on greens hit', fx(s.puttsGir, 2)], ['One putt or fewer', pc(s.onePutt)], ['Three putts or more', pc(s.threePutt)]])}</section>
  <section><h2>Average to par</h2><div class="trio">${[['Par 3s', s.par3, 3], ['Par 4s', s.par4, 4], ['Par 5s', s.par5, 5]].map(([k, v, p]) => `<div><b>${v == null ? '–' : vs(+(v - p).toFixed(2))}</b><span>${k}</span></div>`).join('')}</div></section>
  <section><h2>Score on each hole</h2>${bars(s.dist, most, v => Math.round(v / s.holes * 100) + '%')}</section>` : ''}
  ${s.clubs.length ? `<section><h2>Club distances</h2>${kv(s.clubs.map(k => [`${k.club} <span class="dim sm">(${k.n})</span>`, `${len(k.avg)} ${prefs().unit}`]))}</section>` : ''}`}</div>`;
};

V.handicap = () => {
  const c = calc(), rs = Object.fromEntries(rounds().map(r => [r.id, r]));
  const cs = courses(), cc = course(ui.hc) || (rounds().length && course(rounds().at(-1).courseId)) || cs[0];
  return bar('Handicap') + `<div class="pad stack" ><div class="card tiles" style="grid-template-columns:repeat(3,1fr)"><div><b>${idx(c.index)}</b><span>Index now</span></div><div><b>${idx(c.low)}</b><span>Lowest</span></div><div><b>${c.used.size} of ${c.last.length}</b><span>Scores used</span></div></div>
  ${c.history.length > 1 ? `<div class="card"><h2>Trend</h2>${chart(c.history.map(h => ({ date: h.date, v: h.index })), idx)}</div>` : ''}
  <div class="card stack"><h2>Course handicap</h2><select id="hc" aria-label="Course">${cs.map(k => `<option value="${esc(k.id)}" ${k.id === cc.id ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select><div>${cc.tees.map(t => { const v = Engine.courseHandicap(c.index, t, cc.par); return `<div class="kv"><span class="row"><span class="dot" style="background:${esc(t.color || '#ccc')}"></span>${esc(t.name)} <span class="dim sm">${t.rating} / ${t.slope}</span></span><b>${v == null ? '–' : v < 0 ? '+' + -v : v}</b></div>`; }).join('')}</div></div>
  ${c.last.length ? `<div><div class="head" style="margin-top:8px"><h2>Scores on record</h2></div><div class="list">${[...c.last].reverse().map(x => `<button data-a="round" data-v="${esc(x.id)}"><span class="grow"><b>${esc(rs[x.id]?.courseName)}</b><span class="dim sm">${day(x.date)}${c.used.has(x.id) ? ' · Used in your index' : ''}</span></span><span class="big" ${c.used.has(x.id) ? '' : 'style="color:var(--dim);font-weight:500"'}>${x.diff.toFixed(1)}</span></button>`).join('')}</div></div>` : ''}
  <p class="note">This is your own estimate using World Handicap System rules. It is not an official index from Golf Canada or the USGA, and it leaves out their daily playing-conditions adjustment.</p></div>`;
};

const filtered = () => {
  const last = {}; rounds().forEach(r => { last[r.courseId] = r.date; });
  const q = ui.q.toLowerCase();
  return courses().filter(c => (c.name + ' ' + c.location).toLowerCase().includes(q)).sort((a, b) => (last[b.id] || '').localeCompare(last[a.id] || '') || a.name.localeCompare(b.name));
};
const courseRows = act => filtered().map(c => {
  const l = rounds().filter(r => r.courseId === c.id && r.type === 'full' && Engine.complete(r));
  return `<button data-a="${act}" data-v="${esc(c.id)}"><span class="grow"><b>${esc(c.name)}</b><span class="dim sm">${esc(c.location)} · Par ${c.par}</span></span>${l.length ? `<span class="big">${Math.min(...l.map(Engine.gross))}<small>Best</small></span>` : ''}</button>`;
}).join('') || '<div class="dim">No course matches.</div>';
const search = act => `<input id="q" type="search" placeholder="Search courses" aria-label="Search courses" value="${esc(ui.q)}" data-act="${act}">`;

V.courses = () => plain('Courses', `<button class="chip" data-a="editCourse" data-v="">Add course</button>`) + `<div class="pad stack" >${search('course')}<div class="list" id="found">${courseRows('course')}</div></div>`;

V.course = id => {
  const c = course(id); if (!c) return V.courses();
  const rs = rounds().filter(r => r.courseId === id), s = Engine.stats(rs), k = calc(), geo = Store.get('geo-' + id), n = geo ? Object.keys(geo.holes).length : 0;
  const by = c.holes.map(h => { const l = rs.flatMap(r => (r.holes || []).filter(x => x.n === h.n && x.score)); return { ...h, avg: l.length ? Engine.avg(l.map(x => x.score - x.par)) : null }; });
  const hard = by.filter(h => h.avg != null).sort((a, b) => b.avg - a.avg);
  return bar(c.name, `${c.location} · Par ${c.par}`) + `<div class="pad stack" ><button class="btn" data-a="playAt" data-v="${esc(id)}">${I.play}Play here</button>
  ${s.rounds ? `<div class="card tiles"><div><b>${fx(s.avg)}</b><span>Average</span></div><div><b>${s.best ?? '–'}</b><span>Best</span></div><div><b>${pc(s.gir)}</b><span>Greens</span></div><div><b>${fx(s.putts)}</b><span>Putts</span></div></div>` : ''}
  ${hard.length ? `<div class="card"><h2>Your toughest holes here</h2>${hard.slice(0, 3).map(h => `<div class="kv"><span>Hole ${h.n} <span class="dim sm">Par ${h.par}</span></span><b>${vs(+h.avg.toFixed(1))}</b></div>`).join('')}</div>` : ''}
  <div class="card stack"><h2>GPS map</h2><p class="dim sm">${n ? `${n} of ${c.holes.length} holes have a saved green. They work without a signal.` : HOSTED ? 'Download the greens and hazards before you play. They then work without a signal.' : 'Hole maps and live distances work in the home-screen version of the app.'}</p>${HOSTED ? `<button class="btn alt" data-a="getMap" data-v="${esc(id)}">${n ? 'Update map' : 'Download map'}</button><button class="btn alt" data-a="placeGreens" data-v="${esc(id)}">Place greens on a photo</button>` : ''}</div>
  <div class="card"><h2>Tees</h2>${c.tees.map(t => `<div class="kv"><span class="row"><span class="dot" style="background:${esc(t.color || '#ccc')}"></span>${esc(t.name)}</span><span class="dim">${t.yards ? yards(Engine.sum(t.yards)) + ' · ' : ''}${t.rating} / ${t.slope}</span></div>`).join('')}</div>
  ${rs.length ? `<div class="list">${[...rs].reverse().map(r => roundRow(r, k)).join('')}</div>` : ''}
  <button class="btn alt" data-a="editCourse" data-v="${esc(id)}">Edit course</button></div>`;
};

V.editCourse = () => {
  const f = ui.form;
  return bar(f.isNew ? 'Add course' : 'Edit course') + `<form class="pad stack" id="cf" >
  <label>Name<input id="f-name" data-f="name" value="${esc(f.name)}" autocomplete="off"></label><label>Town and province<input id="f-loc" data-f="location" value="${esc(f.location)}" autocomplete="off"></label>
  <h2>Tees</h2>${f.tees.map((t, i) => `<div class="card stack"><div class="row"><label class="grow">Name<input data-f="tees.${i}.name" value="${esc(t.name)}"></label>${f.tees.length > 1 ? `<button type="button" class="link" data-a="dropTee" data-v="${i}">Remove</button>` : ''}</div><div class="row"><label class="grow">Rating<input inputmode="decimal" data-f="tees.${i}.rating" value="${esc(t.rating)}"></label><label class="grow">Slope<input inputmode="numeric" data-f="tees.${i}.slope" value="${esc(t.slope)}"></label></div><label>Yards for each hole, if you have them<input inputmode="text" data-f="tees.${i}.y" placeholder="298 491 415 …" value="${esc(t.y)}"></label></div>`).join('')}
  <button type="button" class="btn alt" data-a="addTee">Add another tee</button>
  <h2>Holes</h2><p class="dim sm">Par and handicap (HCP) are on the scorecard.</p><div class="card"><table class="sc"><tr><th>Hole</th><th>Par</th><th>HCP</th></tr>${f.holes.map((h, i) => `<tr><td>${h.n}</td><td><div class="seg">${[3, 4, 5].map(p => `<button type="button" class="${h.par === p ? 'on' : ''}" data-a="setPar" data-v="${i},${p}">${p}</button>`).join('')}</div></td><td style="width:84px;padding-inline-start:8px"><input inputmode="numeric" aria-label="Handicap of hole ${h.n}" data-f="holes.${i}.si" value="${esc(h.si)}"></td></tr>`).join('')}</table></div>
  <button type="button" class="btn" data-a="saveCourse">Save course</button>${f.isNew ? '' : `<button type="button" class="btn warn" data-a="hideCourse" data-v="${esc(f.id)}">Remove course</button>`}</form>`;
};

V.play = () => {
  const s = ui.setup;
  if (!s.courseId) return bar(s.quick ? 'Add a score' : 'Start a round', 'Choose a course') + `<div class="pad stack" >${search('setCourse')}<div class="list" id="found">${courseRows('setCourse')}</div><button class="btn alt" data-a="editCourse" data-v="">Add a course</button></div>`;
  const c = course(s.courseId), ix = calc().index;
  return bar(c.name, c.location) + `<div class="pad stack" ><div class="seg">${Object.entries(TYPES).map(([k, t]) => `<button class="${s.type === k ? 'on' : ''}" data-a="setType" data-v="${k}">${t}</button>`).join('')}</div>
  <div class="list">${c.tees.map(t => { const ch = Engine.courseHandicap(ix, t, c.par); return `<button class="${s.teeId === t.id ? 'pick on' : 'pick'}" data-a="setTee" data-v="${esc(t.id)}" aria-pressed="${s.teeId === t.id}"><span class="dot" style="background:${esc(t.color || '#ccc')}"></span><span class="grow"><b>${esc(t.name)}</b><span class="dim sm">${t.yards ? yards(Engine.sum(t.yards)) + ' · ' : ''}${t.rating} / ${t.slope}</span></span>${ch == null ? '' : `<span class="big">${ch < 0 ? '+' + -ch : ch}<small>Strokes</small></span>`}</button>`; }).join('')}</div>
  <label>Date<input type="date" id="date" value="${s.date}" max="${today()}"></label>
  ${s.quick ? `<label>Total score<input id="gross" inputmode="numeric" value="${esc(s.gross)}" placeholder="85"></label><button class="btn" data-a="saveQuick">Save score</button><button class="btn alt" data-a="begin">Enter every hole instead</button>` : `<button class="btn" data-a="begin">${I.play}Tee off</button>`}</div>`;
};

V.hole = () => {
  const a = active(); if (!a) return V.home();
  const i = Math.min(a.at || 0, a.holes.length - 1), h = a.holes[i], played = a.holes.filter(x => x.score), left = a.holes.length - played.length;
  const st = Engine.strokes(a.hcp, a.holes)[h.n], over = Engine.sum(played, x => x.score - x.par);
  const names = { [-3]: 'Albatross', [-2]: 'Eagle', [-1]: 'Birdie', 0: 'Par', 1: 'Bogey', 2: 'Double', 3: 'Triple' };
  const key = (a1, v, on, t, sub = '') => `<button class="${on ? 'on' : ''}" data-a="${a1}" data-v="${v}" aria-pressed="${on}">${t}${sub ? `<small>${sub}</small>` : ''}</button>`;
  const nine = a.holes.slice(Math.floor(i / 9) * 9).slice(0, 9);
  return `<header class="play-top"><div class="row"><button class="icon" data-a="pause" aria-label="Leave or cancel round">${I.close}</button><h2 class="grow">${esc(a.courseName)}</h2><button class="icon" data-a="go" data-v="card">Card</button></div>
  <div class="nine">${nine.map(x => `<button class="${x.n === h.n ? 'on' : ''}" data-a="hole" data-v="${x.n}" aria-label="Hole ${x.n}"><small>${x.n}</small>${mark(x)}</button>`).join('')}</div>
  <div class="at"><div><h1>Hole ${h.n}</h1><p class="dim"><b>Par ${h.par}</b><span id="cardyd">${cardYards()}</span><br>HCP ${h.si}${st > 0 ? `, ${st} stroke${st > 1 ? 's' : ''}` : ''}</p></div><div class="far" id="far">${gpsBig()}</div></div>
  <div class="gps" id="gps">${gpsStrip()}</div></header>
  <div class="pad"><div class="ask"><h2>Score</h2></div><div class="keys k5">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => key('score', n, h.score === n, n, n === 1 ? 'Ace' : names[n - h.par] || vs(n - h.par))).join('')}${key('score', 'more', h.score > 9, h.score > 9 ? h.score : '10+', h.score > 9 ? 'Tap for +1' : 'More')}</div>
  <div class="ask"><h2>Putts</h2><span class="dim sm">${Engine.gir(h) == null ? '' : Engine.gir(h) ? 'Green in regulation' : 'Missed the green'}</span></div><div class="keys k6">${[0, 1, 2, 3, 4, 5].map(n => key('putts', n, h.putts === n, n)).join('')}</div>
  ${h.par > 3 ? `<div class="ask"><h2>Tee shot</h2></div><div class="keys k3">${key('fir', 'L', h.fir === 'L', 'Left')}${key('fir', 'H', h.fir === 'H', 'Fairway')}${key('fir', 'R', h.fir === 'R', 'Right')}</div>` : ''}
  <div class="keys k2" style="margin-top:6px">${key('pen', '', h.pen > 0, h.pen ? `${h.pen} penalt${h.pen > 1 ? 'ies' : 'y'}` : 'Penalty')}${key('sand', '', !!h.sand, 'Greenside bunker')}</div></div>
  <div class="dock"><button class="tot" data-a="total" aria-label="${prefs().hideTotal ? 'Show' : 'Hide'} total score">${prefs().hideTotal ? `<b class="off">Show total</b><span class="dim">${played.length ? 'Thru ' + played.length : 'Hidden'}</span>` : `<b>${played.length ? vs(over) : 'E'}</b><span class="dim">${played.length ? Engine.sum(played, x => x.score) + ' thru ' + played.length : 'To par'}</span>`}</button>${i ? `<button class="icon box" data-a="step" data-v="-1" aria-label="Previous hole">${I.back}</button>` : ''}${i === a.holes.length - 1 || !left ? `<button class="btn" data-a="go" data-v="card">Review round</button>` : `<button class="btn" data-a="step" data-v="1">Hole ${a.holes[i + 1].n}</button>`}</div>`;
};

V.card = () => {
  const a = active(); if (!a) return V.home();
  const left = a.holes.filter(h => !h.score).length, hide = !!prefs().hideTotal && left > 0; // the finished card always adds up
  return bar(a.courseName, `${day(a.date)} · ${a.teeName} tees`) + `<div class="pad stack" >${hide ? '<button class="btn alt" data-a="total">Show total score</button>' : total(Engine.gross(a) || '–', [[vs(Engine.gross(a) - Engine.roundPar(a)), 'To par'], [Engine.sum(a.holes, h => h.putts || 0), 'Putts'], [a.hcp ?? '–', 'Strokes']])}${scorecard(a.holes, a.hcp, true, hide)}<p class="dim sm">Tap a hole number to change it.</p>
  <button class="btn warn" data-a="discard">${a.editing ? 'Discard changes' : 'Cancel round'}</button></div><div class="dock"><button class="btn" data-a="finish">${left ? `Finish with ${left} hole${left > 1 ? 's' : ''} blank` : a.editing ? 'Save changes' : 'Save round'}</button></div>`;
};

V.settings = () => bar('Settings') + `<div class="pad stack" ><div class="card stack"><h2>Distances</h2><div class="seg">${[['yd', 'Yards'], ['m', 'Metres']].map(([v, t]) => `<button class="${prefs().unit === v ? 'on' : ''}" data-a="unit" data-v="${v}">${t}</button>`).join('')}</div></div>
  <div class="card stack"><h2>Your rounds</h2><p class="dim sm">${Store.synced() ? 'Saved privately with this page in your Claude account.' : 'Saved only on this phone. Make a backup now and then, because deleting the app deletes them.'}</p><button class="btn alt" data-a="backup">Make a backup</button><button class="btn alt" data-a="pickFile">Import a file</button><button class="btn alt" data-a="paste">Paste a backup</button><input type="file" id="file" accept=".json,application/json" hidden></div>
  ${HOSTED ? `<div class="card"><h2>GPS check</h2><p class="dim sm" id="gpscheck" style="margin:6px 0 12px">Shows where your phone thinks you are, so you can test it anywhere.</p><button class="btn alt" data-a="gpsCheck">Check GPS now</button></div>` : ''}
  <p class="note">Import also takes the file from Export JSON in the desktop Linkslog. Rounds you already have are skipped.</p><p class="dim sm">Hole maps and green outlines come from OpenStreetMap contributors. Aerial photos come from Esri and its imagery partners. The app downloads a course map when you start a round there. That, and opening aerial view, sends the course's position to those services. Your scores are not.</p><p class="dim sm">Version ${VERSION}</p></div>`;

/* ---------- GPS ---------- */
const gps = { pos: null, acc: null, watch: null, err: '' };
let lock = null;
function startGps() {
  if (!HOSTED) { gps.err = 'Live GPS works in the home-screen version'; return refreshGps(); }
  if (!navigator.geolocation) { gps.err = 'This browser has no GPS'; return refreshGps(); }
  if (gps.watch != null) return;
  gps.err = '';
  gps.watch = navigator.geolocation.watchPosition(p => { if (p.coords.accuracy > 100 && gps.pos && gps.acc < 100) return; gps.pos = [p.coords.latitude, p.coords.longitude]; gps.acc = p.coords.accuracy; gps.err = ''; refreshGps(); },
    e => { gps.err = e.code === 1 ? 'Location is off for this app' : 'Looking for GPS…'; if (e.code === 1) { stopGps(); setPref({ gps: false }); } refreshGps(); }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
  navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {});
}
function stopGps() { if (gps.watch != null) navigator.geolocation.clearWatch(gps.watch); gps.watch = null; gps.pos = null; lock?.release().catch(() => {}); lock = null; }
document.addEventListener('visibilitychange', () => { if (!document.hidden && gps.watch != null) navigator.wakeLock?.request('screen').then(l => { lock = l; }).catch(() => {}); });

const here = () => { const a = active(); return a.holes[Math.min(a.at || 0, a.holes.length - 1)]; };
// A green set by hand is one point. When a mapped outline surrounds that point, use it for the front and back.
const outlines = id => [...(GREENS[id] || []), ...(Store.get('geo-' + id)?.greens || [])];
function greenOf(id, n) {
  const g = Store.get('geo-' + id)?.holes[n];
  if (!g || g.green.poly || g.green.f) return g;
  return { ...g, green: { ...g.green, poly: Geo.outline(g.green.c, outlines(id)) } };
}
const edged = g => !!(g.green.poly || (g.green.f && g.green.b));
const holeGeo = () => { const a = active(); return a && greenOf(a.courseId, here().n); };
// Distances always start from the player. Only the hole picture falls back to the tee,
// because a picture that reached from home to the course would show nothing.
const NEAR = 900;
function origin(g) {
  if (gps.pos && Geo.dist(gps.pos, g.green.c) < NEAR) return { p: gps.pos, live: true };
  return g.line ? { p: g.line[0], live: false } : { p: Geo.unxy([0, 300], g.green.c), live: false };
}
// GPS runs by itself during a round, so distances always start from where the player stands.
const autoGps = () => { if (HOSTED && active() && !active().editing && prefs().gps !== false) startGps(); };
// How far away the player is when that is too far to be playing this hole, otherwise 0.
function away() {
  if (!gps.pos) return 0;
  const g = holeGeo(), at = course(active().courseId)?.at, d = g ? Geo.dist(gps.pos, g.green.c) : at ? Geo.dist(gps.pos, at) : 0;
  return d >= (g ? NEAR : 3000) ? d : 0;
}
// The heading carries the scorecard yardage unless the strip below shows it or a live distance.
const cardYards = () => { const h = here(); return h.yards && !away() && !(gps.pos && holeGeo()) ? `, ${yards(h.yards)} on card` : ''; };
// The big number beside the hole name: live yards, or the card's when the player is too far away.
function gpsBig() {
  if (!HOSTED || gps.watch == null || !gps.pos) return '';
  const g = holeGeo(), y = here().yards, unit = prefs().unit === 'm' ? 'metres' : 'yards';
  if (away()) return y ? `<div><b>${parseInt(yards(y))}</b><span>${unit} on scorecard</span></div>` : '';
  if (!g) return '';
  const d = Geo.green(gps.pos, g.green);
  return `<div><b>${len(d.mid)}</b><span>${unit} from you</span></div><div class="fb"><span>Back</span><b>${len(d.back)}</b><span>Front</span><b>${len(d.front)}</b></div>`;
}
function gpsStrip() {
  if (!HOSTED) return '<span>Live GPS distances work in the home-screen version</span>';
  const g = holeGeo(), btn = g ? '<button data-a="map">Map</button>' : '<button data-a="greenHelp">Set green</button>';
  const say = (msg, b = btn) => `<span>${msg}</span>${b}`;
  if (gps.watch == null) return say(gps.err || 'Turn on GPS to measure from where you stand', '<button data-a="gpsOn">Turn on GPS</button>');
  if (!gps.pos) return say(gps.err || 'Finding where you are…');
  const gone = away();
  if (gone) return say(`You are ${far(gone)} away, too far for GPS.`);
  if (!g) return say('No green saved for this hole. GPS is on.');
  const acc = gps.acc > 15 ? `, ±${len(gps.acc)}` : '';
  if (!edged(g)) return say(`Middle of the green only${acc}`, '<button data-a="edges">Set front and back</button><button data-a="map">Map</button>');
  return say(`Measured from where you stand${acc}`);
}
const put = (e, html) => { if (e.dataset.now !== html) { e.innerHTML = html; e.dataset.now = html; } }; // leave a button alone while it is being tapped
function refreshGps() { const e = $('#gps'); if (e && ui.view === 'hole') { put(e, gpsStrip()); put($('#far'), gpsBig()); $('#cardyd').textContent = cardYards(); } if (ui.map) drawMap(); }

function openMap() { ui.map = { target: null, photo: prefs().photo ?? true, ball: ui.map?.ball }; const e = document.createElement('div'); e.id = 'map'; document.body.append(e); drawMap(); }
function closeMap() { ui.map = null; $('#map')?.remove(); }

function drawMap() {
  if (ui.map?.edit) return drawEditor();
  const g = holeGeo(), el = $('#map'); if (!g || !el) return closeMap();
  const o = origin(g), h = here(), c = g.green.c, tee = g.line ? g.line[0] : o.p;
  const W = innerWidth, H = innerHeight, flat = p => Geo.xy(p, c), t0 = flat(tee), ang = -Math.PI / 2 - Math.atan2(-t0[1], -t0[0]);
  const cos = Math.cos(ang), sin = Math.sin(ang), turn = ([x, y]) => [x * cos - y * sin, x * sin + y * cos], P = p => turn(flat(p));
  // Frame the hole, or only what is left of it once the player has moved up.
  const seen = [...(g.green.poly || [c]), ...(o.live ? [o.p, ...(g.line || []).filter(p => P(p)[1] < P(o.p)[1])] : g.line || [o.p])].map(P);
  const xs = seen.map(p => p[0]), ys = seen.map(p => p[1]), topPx = 90, botPx = 190, bw = Math.max(70, Math.max(...xs) - Math.min(...xs) + 30), bh = Math.max(60, Math.max(...ys) - Math.min(...ys) + 24);
  const k = Math.min(W * 0.92 / bw, (H - topPx - botPx) / bh), cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const S = p => { const [x, y] = P(p); return [(x - cx) * k + W / 2, (y - cy) * k + (topPx + H - botPx) / 2]; };
  ui.map.un = (x, y) => { const a = (x - W / 2) / k + cx, b = (y - (topPx + H - botPx) / 2) / k + cy; return Geo.unxy([a * cos + b * sin, -a * sin + b * cos], c); };
  const poly = (pts, fill) => `<polygon points="${pts.map(p => S(p).map(n => n.toFixed(1)).join()).join(' ')}" fill="${fill}"/>`;
  let art = '';
  if (ui.map.photo) {
    const Z = 18, n = 2 ** Z, tx = p => (p[1] + 180) / 360 * n, ty = p => (1 - Math.asinh(Math.tan(p[0] * Math.PI / 180)) / Math.PI) / 2 * n;
    const corner = [[0, 0], [W, 0], [0, H], [W, H]].map(q => ui.map.un(...q)), X = corner.map(tx), Y = corner.map(ty);
    const ll = (x, y) => [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI, x / n * 360 - 180];
    for (let x = Math.floor(Math.min(...X)); x <= Math.max(...X); x++) for (let y = Math.floor(Math.min(...Y)); y <= Math.max(...Y); y++) {
      const a = S(ll(x, y)), b = S(ll(x + 1, y)), d = S(ll(x, y + 1));
      if (Math.max(a[0], b[0], d[0], b[0] + d[0] - a[0]) < 0 || Math.min(a[0], b[0], d[0], b[0] + d[0] - a[0]) > W || Math.max(a[1], b[1], d[1], b[1] + d[1] - a[1]) < 0 || Math.min(a[1], b[1], d[1], b[1] + d[1] - a[1]) > H) continue;
      art += `<image href="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${Z}/${y}/${x}" width="256.6" height="256.6" preserveAspectRatio="none" transform="matrix(${[(b[0] - a[0]) / 256, (b[1] - a[1]) / 256, (d[0] - a[0]) / 256, (d[1] - a[1]) / 256, a[0], a[1]].join(' ')})"/>`;
    }
    if (g.green.poly) art += poly(g.green.poly, '#ffffff33');
  } else {
    art = (g.fair || []).map(p => poly(p, '#4c9a52')).join('') + (g.tees || []).map(p => poly(p, '#6fbf6a')).join('') + (g.haz || []).map(x => poly(x.poly, x.kind === 'Water' ? '#4a9fd0' : '#ecdcae')).join('') + (g.green.poly ? poly(g.green.poly, '#8fdc84') : '');
  }
  const [px, py] = S(o.p), [gx, gy] = S(c), T = ui.map.target, d = Geo.green(o.p, g.green);
  const tag = (x, y, t) => `<g transform="translate(${Math.max(38, Math.min(W - 38, x))} ${y})"><rect x="-32" y="-15" width="64" height="30" rx="15" fill="#06200f" opacity=".88"/><text text-anchor="middle" y="6" fill="#fff" font-size="17" font-weight="700">${t}</text></g>`;
  if (T) { const [x, y] = S(T); art += `<path d="M${px} ${py}L${x} ${y}L${gx} ${gy}" fill="none" stroke="#fff" stroke-width="2.5"/><circle cx="${x}" cy="${y}" r="20" fill="#ffffff22" stroke="#ffd53d" stroke-width="3"/><circle cx="${x}" cy="${y}" r="2.5" fill="#ffd53d"/>${tag((px + x) / 2, (py + y) / 2, len(Geo.dist(o.p, T)))}${tag((gx + x) / 2, (gy + y) / 2, len(Geo.dist(T, c)))}`; }
  else art += `<path d="M${px} ${py}L${gx} ${gy}" stroke="#fff" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round"/>`;
  art += `<path d="M${gx} ${gy}V${gy - 26}l14 6-14 6" fill="#ffd53d" stroke="#fff" stroke-width="2"/><circle cx="${px}" cy="${py}" r="8" fill="${o.live ? '#2f8cff' : '#fff'}" stroke="#fff" stroke-width="3"/>`;
  const hz = Geo.hazards(o.p, g).slice(0, 8), ball = ui.map.ball;
  if (!el.firstChild) {
    el.innerHTML = `<svg></svg><div class="bar"><button class="icon" data-a="closeMap" aria-label="Close map">${I.close}</button><h2 class="grow"></h2><button class="chip" data-a="photo"></button></div><div class="fmb"></div><div class="foot"></div>`;
    const svg = el.querySelector('svg'), aim = e => { if (e.type === 'pointermove' && !e.buttons) return; ui.map.target = ui.map.un(e.clientX, e.clientY); drawMap(); };
    svg.onpointerdown = e => { svg.setPointerCapture(e.pointerId); aim(e); }; svg.onpointermove = aim;
  }
  const svg = el.querySelector('svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = art;
  el.querySelector('h2').textContent = `Hole ${h.n} · Par ${h.par}`;
  el.querySelector('[data-a=photo]').textContent = ui.map.photo ? 'Drawn' : 'Aerial';
  el.querySelector('.fmb').innerHTML = o.live ? `<div><span>Back</span><b>${len(d.back)}</b></div><div><b class="mid">${len(d.mid)}</b><span>${prefs().unit === 'm' ? 'metres' : 'yards'} from you</span></div><div><b>${len(d.front)}</b><span>Front</span></div>`
    : `<div><b>${gps.pos ? far(Geo.dist(gps.pos, c)) : '–'}</b><span>${gps.pos ? 'from you' : 'GPS off'}</span></div>`;
  el.querySelector('.foot').innerHTML = `${hz.length ? `<div class="row">${hz.map(x => `<span class="chip">${x.kind} ${x.side} ${len(x.reach)}–${len(x.carry)}</span>`).join('')}</div>` : ''}<div class="row">${o.live ? (ball ? `<button class="btn sel" data-a="shotEnd">Save shot: ${len(Geo.dist(ball, o.p))} ${prefs().unit}</button>` : '<button class="btn sel" data-a="shotStart">Track a shot from here</button>') : `<span class="sm">You are not on this hole, so the lines here start at ${g.line ? 'the tee' : 'a point short of the green'}. On the course they start from you.</span>`}</div>${ui.map.photo ? '<span style="font-size:13px;opacity:.8">Imagery: Esri, Maxar, Earthstar Geographics</span>' : '<span style="font-size:13px;opacity:.8">Map data © OpenStreetMap contributors</span>'}`;
}

// Placing greens by hand on an aerial photo, for courses OpenStreetMap has not mapped.
const world = ([a, o], z) => { const n = 256 * 2 ** z; return [(o + 180) / 360 * n, (1 - Math.asinh(Math.tan(a * Math.PI / 180)) / Math.PI) / 2 * n]; };
const unworld = ([x, y], z) => { const n = 256 * 2 ** z; return [Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI, x / n * 360 - 180]; };
async function placeGreens(id, n) {
  const c = course(id), geo = Store.get('geo-' + id) || { holes: {} };
  let at = c.at || Object.values(geo.holes)[0]?.green.c;
  if (!at) { toast('Finding the course…'); at = await Geo.find(c).catch(() => null); }
  if (!at) at = await new Promise(r => navigator.geolocation.getCurrentPosition(p => r([p.coords.latitude, p.coords.longitude]), () => r(null), { timeout: 10000 }));
  if (!at) return toast('Could not find this course. Try again when you are there.');
  const next = c.holes.findIndex(h => n ? h.n === +n : !geo.holes[h.n]);
  ui.map = { edit: true, id, at, z: 16, i: Math.max(0, next) };
  const e = document.createElement('div'); e.id = 'map'; document.body.append(e);
  e.innerHTML = `<div class="tiles-layer"></div><div class="bar"><button class="icon" data-a="edDone" aria-label="Close">${I.close}</button><h2 class="grow"></h2><button class="chip" data-a="edZoom" data-v="-1" aria-label="Zoom out">−</button><button class="chip" data-a="edZoom" data-v="1" aria-label="Zoom in">+</button></div><div class="foot"><p class="ed-tip"></p><div class="seg" hidden></div><div class="row"><button class="btn alt" data-a="edStep" data-v="-1">Previous</button><button class="btn alt" data-a="edStep" data-v="1">Next</button></div><span style="font-size:13px;opacity:.8">Imagery: Esri, Maxar, Earthstar Geographics</span></div>`;
  const layer = e.firstChild; let from = null, moved = false;
  layer.onpointerdown = v => { layer.setPointerCapture(v.pointerId); from = { x: v.clientX, y: v.clientY, w: world(ui.map.at, ui.map.z) }; moved = false; };
  layer.onpointermove = v => { if (!from) return; const dx = v.clientX - from.x, dy = v.clientY - from.y; if (Math.hypot(dx, dy) > 8) moved = true; if (moved) { ui.map.at = unworld([from.w[0] - dx, from.w[1] - dy], ui.map.z); drawEditor(); } };
  layer.onpointercancel = () => { from = null; };
  layer.onpointerup = v => {
    if (!from) return; from = null; if (moved) return;
    const m = ui.map, w = world(m.at, m.z), h = c.holes[m.i], g = Store.get('geo-' + id) || { holes: {} };
    const p = unworld([w[0] + v.clientX - innerWidth / 2, w[1] + v.clientY - innerHeight / 2], m.z), was = g.holes[h.n];
    // Moving the middle starts the green again, so old edges cannot belong to another green.
    g.holes[h.n] = { ...was, green: m.step === 'c' ? { c: p } : { c: was.green.c, f: was.green.f, b: was.green.b, [m.step]: p }, mine: true };
    Store.set('geo-' + id, g);
    const now = greenOf(id, h.n);
    if (edged(now)) { if (m.i < c.holes.length - 1) edGo(m.i + 1); else { toast('That is the last hole. Close to finish.'); drawEditor(); } } else edAim(now.green.f ? 'b' : 'f');
  };
  edGo(ui.map.i);
}
// Which point the next tap sets: c is the middle, f the front edge, b the back edge.
// Edges need a close view, so step in for them and back out for the next hole.
function edAim(step) {
  const m = ui.map, g = greenOf(m.id, course(m.id).holes[m.i].n);
  m.step = step;
  if (step !== 'c') { m.wide ??= m.z; m.z = 19; m.at = g.green.c; }
  drawEditor();
}
function edGo(i) {
  const m = ui.map; m.i = i; if (m.wide) { m.z = m.wide; m.wide = null; }
  const g = greenOf(m.id, course(m.id).holes[i].n);
  if (g) m.at = g.green.c;
  edAim(!g || edged(g) ? 'c' : g.green.f ? 'b' : 'f');
}
function drawEditor() {
  const m = ui.map, el = $('#map'), c = course(m.id), g = Store.get('geo-' + m.id) || { holes: {} }, W = innerWidth, H = innerHeight, w = world(m.at, m.z), x0 = w[0] - W / 2, y0 = w[1] - H / 2, layer = el.firstChild, keep = {};
  layer.querySelectorAll('img').forEach(i => { keep[i.dataset.k] = i; });
  const want = new Set();
  for (let x = Math.floor(x0 / 256); x * 256 < x0 + W; x++) for (let y = Math.floor(y0 / 256); y * 256 < y0 + H; y++) {
    const k = `${m.z}/${y}/${x}`; want.add(k); let i = keep[k];
    if (!i) { i = new Image(256, 256); i.dataset.k = k; i.alt = ''; i.draggable = false; i.src = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/' + k; layer.prepend(i); }
    i.style.transform = `translate(${Math.round(x * 256 - x0)}px,${Math.round(y * 256 - y0)}px)`;
  }
  Object.entries(keep).forEach(([k, i]) => { if (!want.has(k)) i.remove(); });
  layer.querySelectorAll('b,svg').forEach(b => b.remove());
  layer.insertAdjacentHTML('beforeend', `<svg>${outlines(m.id).map(p => `<polygon points="${p.map(q => { const [x, y] = world(q, m.z); return `${(x - x0).toFixed(1)},${(y - y0).toFixed(1)}`; }).join(' ')}" fill="#ffffff22" stroke="#fff" stroke-width="1.5"/>`).join('')}</svg>`);
  Object.entries(g.holes).forEach(([n, h]) => { const p = world(h.green.c, m.z), b = document.createElement('b'); b.textContent = n; b.style.transform = `translate(${p[0] - x0 - 14}px,${p[1] - y0 - 14}px)`; layer.append(b); });
  const h = c.holes[m.i], set = greenOf(m.id, h.n), dot = (p, t) => { const [x, y] = world(p, m.z), b = document.createElement('b'); b.className = 'edge'; b.textContent = t; b.style.transform = `translate(${x - x0 - 14}px,${y - y0 - 14}px)`; layer.append(b); };
  if (m.z > 17 && set?.green.f) dot(set.green.f, 'F');
  if (m.z > 17 && set?.green.b) dot(set.green.b, 'B');
  const seg = el.querySelector('.seg'); seg.hidden = !set || !!set.green.poly;
  seg.innerHTML = [['c', 'Middle'], ['f', 'Front'], ['b', 'Back']].map(([v, t]) => `<button class="${m.step === v ? 'on' : ''}" data-a="edAim" data-v="${v}" aria-pressed="${m.step === v}">${t}</button>`).join('');
  el.querySelector('h2').textContent = `Green ${h.n}`;
  el.querySelector('.ed-tip').textContent = `${m.step === 'f' ? `Tap the front edge of green ${h.n}, the side you play from.` : m.step === 'b' ? `Tap the back edge of green ${h.n}.` : !set ? `Tap the middle of green ${h.n} (par ${h.par}).` : edged(set) ? 'Front, middle and back are saved. Tap a new middle to move it.' : 'Tap a new middle to move it.'} Drag to move the photo.`;
}

async function getMap(id) {
  const c = course(id), old = Store.get('geo-' + id);
  toast('Downloading the course map…');
  try {
    let at = c.at || await Geo.find(c);
    let geo = at ? await Geo.fetchCourse(c, at) : { holes: {} };
    if (!Object.keys(geo.holes).length && navigator.geolocation) {
      const p = await new Promise(r => navigator.geolocation.getCurrentPosition(r, () => r(null), { enableHighAccuracy: true, timeout: 15000 }));
      if (p) geo = await Geo.fetchCourse(c, [p.coords.latitude, p.coords.longitude]);
    }
    const n = Object.keys(geo.holes).length;
    if (!n) { if (geo.greens?.length) Store.set('geo-' + id, { ...old, holes: old?.holes || {}, greens: geo.greens }); return toast('No hole map exists for this course yet. Place the greens on a photo instead.'); }
    Object.entries(old?.holes || {}).forEach(([k, v]) => { if (v.mine) geo.holes[k] = { ...geo.holes[k], green: v.green, mine: true }; });
    Store.set('geo-' + id, geo); render(); toast(`Map saved for ${n} hole${n > 1 ? 's' : ''}`);
  } catch (e) { console.warn(e); toast('The map server did not answer. Try again, or place the greens on a photo.'); }
}

/* ---------- actions ---------- */
const editHole = f => { const a = active(); f(a.holes[Math.min(a.at || 0, a.holes.length - 1)], a); Store.set('active', a); render(); };
const begin = () => {
  const s = ui.setup, c = course(s.courseId), t = c.tees.find(x => x.id === s.teeId);
  if (active()) return toast('Finish or cancel the round in progress first');
  const pick = c.holes.map((h, i) => ({ n: h.n, par: h.par, si: h.si, yards: t.yards?.[i] ?? null, score: null, putts: null, fir: null, pen: 0, sand: false, shots: [] })).filter(h => s.type === 'full' || (s.type === 'front9' ? h.n < 10 : h.n > 9));
  if (!pick.length) return toast('This course has no back nine');
  Store.set('active', { id: uid(), ts: Date.now(), date: s.date, courseId: c.id, courseName: c.name, teeId: t.id, teeName: t.name, rating: t.rating, slope: t.slope, type: s.type, holes: pick, at: 0, hcp: Engine.courseHandicap(calc().index, t, Engine.sum(pick, h => h.par), s.type !== 'full') });
  ui.trail = []; go('hole');
  if (HOSTED && !Store.get('geo-' + c.id)) getMap(c.id);
};
const saveRound = () => {
  const { at, hcp, editing, ...r } = active();
  if (r.type === 'full' && r.holes.slice(0, 9).every(h => h.score) && r.holes.slice(9).every(h => !h.score)) { r.type = 'front9'; r.holes = r.holes.slice(0, 9); }
  const before = calc().index;
  Store.set('round-' + r.id, r); Store.del('active'); stopGps(); ui.trail = [['rounds', null]]; ui.view = 'round'; ui.id = r.id; render(); scrollTo(0, 0);
  const now = calc().index; toast(now != null && now !== before ? `Round saved. Your index is now ${idx(now)}` : 'Round saved');
};
function importData(text) {
  try {
    const d = JSON.parse(text), have = new Set(rounds().map(r => r.id)); let n = 0;
    (d.rounds || []).map(Engine.normalise).filter(r => r && r.id && /^\d{4}-\d\d-\d\d$/.test(r.date) && !have.has(r.id)).forEach(r => { Store.set('round-' + r.id, r); n++; });
    // Added courses, and edits to built-in ones, unless this phone already has its own version.
    [...(d.customCourses || []), ...Object.values(d.courseOverrides || {}), ...(d.courses || [])].forEach(c => {
      if (!c || !c.id || !Array.isArray(c.holes) || !Array.isArray(c.tees) || Store.get('course-' + c.id)) return;
      const base = COURSES.find(x => x.id === c.id), core = x => JSON.stringify([x.name, x.holes, x.tees]);
      if (!base || core(base) !== core(c)) Store.set('course-' + c.id, { ...(base?.at && { at: base.at }), ...c });
    });
    closeSheet(); render(); toast(n ? `Imported ${n} round${n > 1 ? 's' : ''}` : 'No new rounds in that backup');
  } catch { toast('That is not a Linkslog backup'); }
}
const backupText = () => JSON.stringify({ app: 'linkslog-mobile', exportedAt: new Date().toISOString(), rounds: rounds(), courses: Store.all('course') });

const A = {
  back, closeSheet, go: v => go(v), tab: v => { ui.trail = []; ui.view = v; ui.id = null; render(); scrollTo(0, 0); }, yes: () => { const f = onYes; closeSheet(); f && f(); },
  play: () => { if (active()) return go('hole'); ui.setup = { courseId: null, type: 'full', date: today() }; ui.q = ''; go('play'); },
  quick: () => { ui.setup = { courseId: null, type: 'full', date: today(), quick: true, gross: '' }; ui.q = ''; go('play'); },
  playAt: v => { if (active()) return go('hole'); ui.setup = { type: 'full', date: today() }; ui.trail.push([ui.view, ui.id]); ui.view = 'play'; A.setCourse(v); },
  setCourse: v => { const last = rounds().filter(r => r.courseId === v).at(-1), c = course(v); ui.setup.courseId = v; ui.setup.teeId = c.tees.find(t => t.id === last?.teeId)?.id || c.tees[Math.floor((c.tees.length - 1) / 2)].id; render(); scrollTo(0, 0); },
  setTee: v => { ui.setup.teeId = v; render(); }, setType: v => { ui.setup.type = v; render(); }, begin,
  saveQuick: () => {
    const s = ui.setup, g = +s.gross, c = course(s.courseId), t = c.tees.find(x => x.id === s.teeId), par = Engine.sum(c.holes.filter(h => s.type === 'full' || (s.type === 'front9' ? h.n < 10 : h.n > 9)), h => h.par);
    if (!(Number.isInteger(g) && g >= (s.type === 'full' ? 50 : 25) && g <= 200)) return toast('Enter the total score');
    const id = uid(); Store.set('round-' + id, { id, ts: Date.now(), date: s.date, courseId: c.id, courseName: c.name, teeId: t.id, teeName: t.name, rating: t.rating, slope: t.slope, type: s.type, par, gross: g });
    ui.trail = [['rounds', null]]; ui.view = 'round'; ui.id = id; render(); toast('Score saved');
  },
  round: v => go('round', v), course: v => go('course', v), stat: v => { ui.stat = v; render(); }, unit: v => { setPref({ unit: v }); render(); },
  hole: v => { const a = active(); a.at = a.holes.findIndex(h => h.n === +v); Store.set('active', a); go('hole'); },
  step: v => { const a = active(); a.at = Math.max(0, Math.min(a.holes.length - 1, (a.at || 0) + +v)); Store.set('active', a); render(); scrollTo(0, 0); },
  total: () => { setPref({ hideTotal: !prefs().hideTotal }); render(); },
  leave: () => { stopGps(); ui.trail = []; ui.view = 'home'; render(); scrollTo(0, 0); },
  score: v => editHole(h => { h.score = v === 'more' ? Math.max(10, (h.score || 0) + 1) : h.score === +v ? null : +v; }),
  putts: v => editHole(h => { h.putts = h.putts === +v ? null : +v; }), fir: v => editHole(h => { h.fir = h.fir === v ? null : v; }),
  pen: () => editHole(h => { h.pen = ((h.pen || 0) + 1) % 5; }), sand: () => editHole(h => { h.sand = !h.sand; }),
  finish: () => {
    const a = active(), left = a.holes.filter(h => !h.score).length, bad = a.holes.find(h => h.score && h.putts >= h.score);
    if (left === a.holes.length) return toast('Enter a score first');
    if (bad) return toast(`Hole ${bad.n} has as many putts as strokes`);
    const front = a.type === 'full' && a.holes.slice(0, 9).every(h => h.score) && a.holes.slice(9).every(h => !h.score);
    if (left && front) return confirmSheet('Save as a front nine?', 'You scored the first nine holes. The round will count as a 9-hole score.', 'Save front nine', saveRound, false);
    if (left) return confirmSheet('Save with blank holes?', 'The round will be in your history and stats, but it will not count toward your handicap.', 'Save round', saveRound, false);
    saveRound();
  },
  pause: () => {
    const a = active(), n = a.holes.filter(h => h.score).length;
    sheet(`<h2>${a.editing ? 'Stop editing?' : 'Leave this round?'}</h2><p class="dim">${a.editing ? 'You can come back to your changes, or drop them and keep the round as it was.' : n ? `You have scored ${n} hole${n > 1 ? 's' : ''}. You can come back and finish, or cancel the round and delete those scores.` : 'You can come back and play it later, or cancel it.'}</p><button class="btn" data-a="closeSheet">Keep ${a.editing ? 'editing' : 'playing'}</button><button class="btn alt" data-a="leaveLater">Finish it later</button><button class="btn warn" data-a="discard">${a.editing ? 'Discard changes' : 'Cancel round'}</button>`);
  },
  leaveLater: () => { closeSheet(); A.leave(); },
  discard: () => { const e = active().editing, drop = () => { Store.del('active'); stopGps(); closeSheet(); A.leave(); toast(e ? 'Changes discarded' : 'Round cancelled'); }; if (!e && !active().holes.some(h => h.score)) return drop(); confirmSheet(e ? 'Discard your changes?' : 'Cancel this round?', e ? 'The saved round stays as it was.' : 'The scores you entered will be deleted.', e ? 'Discard changes' : 'Cancel round', drop); },
  editRound: v => { if (active()) return toast('Finish or cancel the round in progress first'); const r = Store.get('round-' + v), per = calc().per[v]; Store.set('active', { ...structuredClone(r), at: 0, editing: true, hcp: Engine.courseHandicap(per?.before, r, Engine.roundPar(r), Engine.isNine(r)) }); go('card'); },
  exclude: v => { const r = Store.get('round-' + v); Store.set('round-' + v, { ...r, excluded: !r.excluded }); render(); },
  delRound: v => confirmSheet('Delete this round?', 'Your handicap and stats will be worked out again without it.', 'Delete round', () => { Store.del('round-' + v); back(); toast('Round deleted'); }),
  editCourse: v => {
    const c = v && course(v);
    ui.form = c ? { ...structuredClone(c), tees: c.tees.map(t => ({ ...t, y: (t.yards || []).join(' ') })) } : { isNew: true, id: 'c' + uid(), name: '', location: '', holes: Array.from({ length: 18 }, (_, i) => ({ n: i + 1, par: 4, si: i + 1 })), tees: [{ id: 't' + uid(), name: 'White', color: '#d1d5db', rating: '', slope: '', y: '' }] };
    go('editCourse');
  },
  addTee: () => { ui.form.tees.push({ id: 't' + uid(), name: '', color: '#94a3b8', rating: '', slope: '', y: '' }); render(); }, dropTee: v => { ui.form.tees.splice(+v, 1); render(); },
  setPar: v => { const [i, p] = v.split(',').map(Number); ui.form.holes[i].par = p; render(); },
  saveCourse: () => {
    const { isNew, ...f } = structuredClone(ui.form);
    if (!f.name.trim()) return toast('Give the course a name');
    for (const t of f.tees) {
      t.rating = parseFloat(String(t.rating).replace(',', '.')); t.slope = parseInt(t.slope, 10);
      if (!t.name.trim()) return toast('Give every tee a name');
      if (!(t.rating > 50 && t.rating < 85)) return toast(`Check the rating for ${t.name}`);
      if (!(t.slope >= 55 && t.slope <= 155)) return toast(`The slope for ${t.name} must be 55 to 155`);
      const y = (t.y || '').split(/[^\d]+/).filter(Boolean).map(Number); delete t.y;
      if (y.length && y.length !== f.holes.length) return toast(`${t.name} has ${y.length} yardages. It needs ${f.holes.length}`);
      if (y.length) t.yards = y; else delete t.yards;
    }
    f.holes.forEach(h => { h.si = parseInt(h.si, 10); });
    if (new Set(f.holes.map(h => h.si)).size !== f.holes.length || f.holes.some(h => !(h.si >= 1 && h.si <= f.holes.length))) return toast('Each hole needs its own HCP number, 1 to 18');
    f.par = Engine.sum(f.holes, h => h.par);
    Store.set('course-' + f.id, f); back(); toast('Course saved');
  },
  hideCourse: v => confirmSheet('Remove this course?', 'Rounds you played there stay in your history.', 'Remove course', () => { Store.set('course-' + v, { ...course(v), hidden: true }); A.tab('courses'); }),
  gpsCheck: () => {
    const out = $('#gpscheck'); out.textContent = 'Finding where you are…';
    navigator.geolocation.getCurrentPosition(p => {
      const at = [p.coords.latitude, p.coords.longitude], n = courses().filter(c => c.at).map(c => [c.name, Geo.dist(at, c.at)]).sort((a, b) => a[1] - b[1])[0];
      out.textContent = `GPS works, accurate to about ${far(p.coords.accuracy)}.${n ? ` The nearest course in the app is ${n[0]}, ${far(n[1])} away.` : ''}`; setPref({ gps: true });
    }, e => { out.textContent = e.code === 1 ? 'Location is blocked. On your iPhone, open Settings, Privacy & Security, Location Services, Safari Websites, and choose While Using the App.' : 'No position yet. Go near a window or outside and try again.'; }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  },
  getMap, placeGreens, edDone: () => { ui.map = null; render(); }, edStep: v => { const n = course(ui.map.id).holes.length; edGo((ui.map.i + +v + n) % n); }, edAim, edZoom: v => { ui.map.z = Math.max(14, Math.min(19, ui.map.z + +v)); drawEditor(); },
  gpsOn: () => { setPref({ gps: true }); startGps(); refreshGps(); }, map: openMap, closeMap, photo: () => { ui.map.photo = !ui.map.photo; setPref({ photo: ui.map.photo }); drawMap(); },
  greenHelp: () => sheet(`<h2>Set this green</h2><p class="dim">GPS measures from you to the green, so the app needs to know where the green is. You only do this once.</p><button class="btn" data-a="mapNow">Download course map</button><button class="btn alt" data-a="placeNow">Place greens on a photo</button><button class="btn alt" data-a="markGreen">Save where I am standing</button><button class="btn alt" data-a="closeSheet">Cancel</button>`),
  placeNow: () => { closeSheet(); placeGreens(active().courseId); },
  edges: () => placeGreens(active().courseId, here().n),
  mapNow: () => { closeSheet(); getMap(active().courseId); },
  markGreen: () => { if (!gps.pos || gps.acc > 25) return toast('GPS is not accurate enough yet. Wait a moment.'); const a = active(), g = Store.get('geo-' + a.courseId) || { holes: {} }; g.holes[here().n] = { ...g.holes[here().n], green: { c: gps.pos }, mine: true }; Store.set('geo-' + a.courseId, g); closeSheet(); refreshGps(); toast('Green saved'); },
  shotStart: () => { ui.map.ball = gps.pos; drawMap(); toast('Walk to your ball, then save the shot'); },
  shotEnd: () => { if (!gps.pos) return toast('Waiting for GPS'); ui.shot = Geo.dist(ui.map.ball, gps.pos); sheet(`<h2>${len(ui.shot)} ${prefs().unit}. Which club?</h2><div class="keys k3">${CLUBS.map(c => `<button data-a="club" data-v="${c}">${c}</button>`).join('')}</div><button class="btn alt" data-a="dropShot">Don't save</button>`); },
  club: v => { const a = active(), h = a.holes[a.at || 0]; (h.shots ||= []).push({ club: v, m: ui.shot }); Store.set('active', a); A.dropShot(); toast(`${v}: ${len(ui.shot)} ${prefs().unit} saved`); }, dropShot: () => { ui.map.ball = ui.map.target = null; closeSheet(); drawMap(); },
  backup: async () => {
    const text = backupText(), file = new File([text], `linkslog-${today()}.json`, { type: 'application/json' });
    if (HOSTED && navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file] }).catch(() => {});
    try { await navigator.clipboard.writeText(text); toast('Backup copied. Paste it into a note to keep it.'); } catch { sheet(`<h2>Copy your backup</h2><textarea rows="8" readonly>${esc(text)}</textarea><button class="btn alt" data-a="closeSheet">Done</button>`); }
  },
  pickFile: () => $('#file').click(), paste: () => sheet('<h2>Paste a backup</h2><textarea id="pasted" rows="8" aria-label="Backup text"></textarea><button class="btn" data-a="pasteGo">Import</button><button class="btn alt" data-a="closeSheet">Cancel</button>'), pasteGo: () => importData($('#pasted').value),
};

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a](b.dataset.v); else if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('submit', e => e.preventDefault());
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { ui.q = t.value; $('#found').innerHTML = courseRows(t.dataset.act); }
  if (t.id === 'date' && t.value) ui.setup.date = t.value;
  if (t.id === 'gross') ui.setup.gross = t.value.trim();
  if (t.dataset.f) { const k = t.dataset.f.split('.'), last = k.pop(); k.reduce((o, x) => o[x], ui.form)[last] = t.value; }
});
document.addEventListener('change', e => { if (e.target.id === 'hc') { ui.hc = e.target.value; render(); } if (e.target.id === 'file' && e.target.files[0]) e.target.files[0].text().then(importData); });
addEventListener('resize', () => { drawCharts(); if (ui.map) drawMap(); });

function render() {
  charts = [];
  if (!ui.map) $('#map')?.remove();
  const full = ui.view === 'hole' || ui.view === 'card';
  $('#app').className = full ? 'full' : '';
  $('#app').innerHTML = (Store.broken() ? '<p class="note" style="margin:16px">This browser is not letting the app save. Turn off Private Browsing.</p>' : '') + V[ui.view](ui.id);
  $('#nav').hidden = full;
  $('#nav').innerHTML = [['home', 'Home'], ['rounds', 'Rounds'], ['play', active() ? 'Resume' : 'Play'], ['stats', 'Stats'], ['courses', 'Courses']].map(([k, t]) => k === 'play' ? `<button class="play" data-a="play"><i>${I.play}</i>${t}</button>` : `<button class="${ui.view === k ? 'on' : ''}" data-a="tab" data-v="${k}">${I[k]}${t}</button>`).join('');
  drawCharts();
}

render();
if (active()) { ui.view = 'hole'; autoGps(); render(); }
Store.connect().then(changed => { if (changed && !ui.form && $('#sheet').hidden) render(); });
if (HOSTED) { navigator.serviceWorker?.register('sw.js').catch(() => {}); navigator.storage?.persist?.(); }
