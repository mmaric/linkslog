<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logo-dark.svg">
    <img src="logo.svg" width="320" alt="Linkslog">
  </picture>
</h1>

A personal golf scoring, handicap and GPS app for iPhone. No accounts, no social feed, no subscriptions. Your rounds stay on your phone.

**Open it:** https://mmaric.github.io/linkslog/

<img src="screenshot.png" width="480" alt="Four Linkslog screens: handicap, scoring a hole, a full scorecard, and stats" />

## Put it on your iPhone

1. Open the address above in Safari.
2. Choose Share, then Add to Home Screen.
3. Open Linkslog from the Home Screen. It works with no signal once it has loaded.

Updates arrive when you close and reopen the app with a connection. Don't delete the app to update it, because that also deletes your rounds. **Make a backup** in Settings saves a copy.

## Features

- One-hole-at-a-time scoring: score, putts, tee shot, penalties and bunkers
- Tap the running total to hide it while you play
- GPS distance from where you stand to the front, middle and back of the green, with scorecard yards when you are too far away
- Hole maps, and a way to place greens on an aerial photo where the map has none, including the front and back edges
- World Handicap System index, with each hole capped at net double bogey
- Scorecards, round history and stats
- Built-in Ontario courses
- Backup and import

## Development

Plain HTML, CSS and JavaScript, with no build step and no dependencies.

```
docs/index.html   app shell
docs/app.js       screens and state
docs/engine.js    handicap calculations
docs/geo.js       distances and hole maps
docs/courses.js   built-in courses
docs/greens.js    green outlines for the built-in courses
docs/store.js     saving on the phone
docs/style.css    styles
docs/sw.js        offline copy and updates
test/             tests
```

Run it with any static file server pointed at `docs/`. Run the tests with `node --test test/engine.test.js`.

GitHub Pages serves the `docs` folder. For each release, raise `CACHE` in `docs/sw.js` and `VERSION` in `docs/app.js` together.

## Desktop version

The original desktop tracker is archived on the [`desktop-archive` branch](https://github.com/mmaric/linkslog/tree/desktop-archive). Its Export JSON file can be imported in this app's Settings.

## Credits

Hole maps and green outlines come from OpenStreetMap contributors (ODbL), the outlines by way of Overture Maps. Aerial photos come from Esri. The typeface is Archivo, under the SIL Open Font License (`docs/archivo-OFL.txt`).

## License

MIT
