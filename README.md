# ⛳ Linkslog

A personal golf score and handicap tracker that runs locally in your browser. No accounts, no cloud, no subscriptions — your data stays on your machine.

<p float="left">
  <img src="https://raw.githubusercontent.com/mmaric/linkslog/main/screenshot-dashboard.png" width="32%" alt="Dashboard — handicap index with inline trend chart, recent rounds" />
  <img src="https://raw.githubusercontent.com/mmaric/linkslog/main/screenshot-analytics.png" width="32%" alt="Analytics — handicap, score, GIR%, and putts trend charts" />
  <img src="https://raw.githubusercontent.com/mmaric/linkslog/main/screenshot-history.png" width="32%" alt="History — master-detail round list with scorecard and stats" />
</p>

On desktop (≥768px) the app switches to a left sidebar and, in History, a master-detail split view. On mobile it's a single-column layout with a bottom nav bar.

## Features

- **WHS Handicap Index** — calculated using the official World Handicap System sliding scale (3–20 rounds), with an inline trend chart on the dashboard
- **Analytics** — dedicated trend view for handicap index, score, GIR%, and putts per round
- **Record a round** — single scrollable form: search/select a course and tee, pick the date and holes played, then fill in a live hole-by-hole scorecard (score, putts, FIR, penalties) with a running Gross/Putts/FIR%/GIR% summary. The same form is reused for editing an existing round
- **Round history** — month-grouped list with score, differential, and stat chips per round; opens into a full scorecard + stats breakdown (side-by-side on desktop, tabbed on mobile)
- **Course management** — comes with a built-in course list; add your own with custom rating, slope, and par
- **Course stats** — tap any course to see your avg score, best score, avg differential, putts, FIR%, GIR%, scoring distribution, and a score trend chart across all rounds played there
- **Course search** — search by name or location, in both the Courses view and the Record form; recently played courses pinned at the top for quick access
- **Responsive layout** — left sidebar nav and master-detail views on desktop, bottom nav and single-column views on mobile
- **Dark / Light / System theme** — picks up your OS preference or lets you override it
- **Export & Import** — back up your rounds as JSON and restore them on any machine

## iPhone app

`docs/` holds a separate phone version: one-hole-at-a-time scoring, handicap, stats, hole maps and GPS distances. It is plain HTML, CSS and JavaScript with no build step, works offline, and keeps rounds on the phone. It reads the file from Export JSON in the desktop app.

To host it, turn on GitHub Pages for the `docs` folder, open the address in Safari, then choose Share, Add to Home Screen. Run its tests with `node --test test/engine.test.js`.

Its handicap can differ from the desktop app's: it leaves out the old 0.96 multiplier, which the World Handicap System dropped, and it caps each hole at net double bogey.

Hole maps come from OpenStreetMap contributors (ODbL). Aerial photos come from Esri. The typeface is Archivo, under the SIL Open Font License (`docs/archivo-OFL.txt`).

## Tech

Vanilla HTML, CSS, and JavaScript — no build step, no framework, no npm. A minimal Node.js server handles local file persistence. [Chart.js](https://www.chartjs.org/) is loaded via CDN for trend charts.

```
index.html   — app shell, side nav (desktop), and bottom nav (mobile)
app.js       — all UI rendering and state management
engine.js    — pure WHS handicap calculations
courses.js   — built-in course database
style.css    — all styles and theme variables
server.js    — static file server + tiny JSON API (no dependencies)
data/        — auto-created on first run; holds rounds.json and courses.json
```

## Getting Started

**Requirements:** Node.js (any recent version)

```bash
git clone https://github.com/mmaric/linkslog.git
cd linkslog
node server.js
```

Then open [http://localhost:3333](http://localhost:3333) in your browser.

Data is saved automatically to `data/rounds.json` and `data/courses.json`. These files are git-ignored so your personal data is never committed.

## Handicap Calculation

Linkslog uses the [World Handicap System (WHS)](https://www.usga.org/content/usga/home-page/handicapping/world-handicap-system.html):

1. Each round produces a **Score Differential**: `(Gross Score − Course Rating) × 113 ÷ Slope Rating`
2. The best differentials from your last 20 rounds are averaged (sliding scale: 1 of 3, up to 8 of 20)
3. The average is multiplied by **0.96** (the WHS "bonus for excellence" adjustment)
4. A minimum of **3 rounds** is required to establish an index

## Contributing

Contributions are welcome — bug fixes, new courses, UI improvements, or anything in the roadmap below.

1. Fork the repo
2. Make your changes
3. Open a pull request with a short description of what you changed

To add courses to the built-in database, edit `courses.js`.

## Roadmap

- [x] PWA support (install to home screen, offline play)
- [ ] Auto-fill course data (ratings, slope, yardages) from an open course database
- [ ] Community-contributed course database

## License

MIT
