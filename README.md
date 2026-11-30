# Where Is Football — The Map

Every football pitch on earth, and the places Where Is Football has been.

The amber glow and dots are the pitches OpenStreetMap tags for football, over 650,000 of
them. Zoom in and the glow resolves into dots, then into each pitch's own outline. The
rings and photo pins are Where Is Football's own stories; open one to read it. Click any
pitch for everything the open data holds on it, with each source credited. Move the cursor
across the map and it turns into characters.

## Run it

```bash
npm ci
npm run dev
```

A fresh clone has no pitch data. The data is rebuilt each month from the OpenStreetMap
planet file and served from `/data`, and the build tools and the data itself are not part of
this repository. Without it the map shows its base, with no pitches on it.

The end-to-end suite (`npm test`) serves every page a small slice of Los Angeles from
`tests/fixtures`, so it always runs on the same pitches. It also reads the story data
(`public/data/stories.json` and the photographs in `public/img`), which is not in this
repository, so run it from the full project, where that data is.

## Data and credits

- Pitches © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available
  under the Open Database License.
- Pitch details are combined from OpenStreetMap, [Overture Maps](https://overturemaps.org)
  places (CDLA-Permissive 2.0), the French national census of sports facilities, *Recensement
  des équipements sportifs*, from France Data ES (Licence Ouverte 2.0), and
  [Wikidata](https://www.wikidata.org) (CC0). Where two sources disagree, the card shows both.
  A pitch's photograph, where it has one, comes from Wikimedia Commons, credited to its
  author and license on the card.
- The clock under the map's center uses the [tz-lookup](https://github.com/darkskyapp/tz-lookup) zone table, built from [timezone-boundary-builder](https://github.com/evansiroky/timezone-boundary-builder) (OpenStreetMap data, ODbL), all on your device.
- Basemap tiles by [OpenFreeMap](https://openfreemap.org). Fonts are Newsreader and IBM Plex
  Mono, under the SIL Open Font License.
- Story photographs belong to the people credited on each one.

## What leaves your browser

- Looking at the map fetches its tiles for the area in view from
  [OpenFreeMap](https://openfreemap.org), and from Esri's World Imagery when the satellite
  view is on. The pitch data comes from this site. A pitch's photograph, where its card shows
  one, is loaded from Wikimedia Commons.
- Typing in the search box sends what you type, and the map's center to about 110 m, to
  [Photon](https://photon.komoot.io), the open geocoder run by Komoot, which searches
  OpenStreetMap. Stories are searched on your own device.
- "Near me" asks the browser for your location only when you press it. This site does not
  send the position anywhere. The map then moves there, so the tiles for that spot are
  fetched like any other view, and a search or a submission made there carries those nearby
  coordinates.
- A preview build can carry a feedback tab, which loads its script from `bugdrop.neonwatty.workers.dev` and sends what you type, a screenshot and the page address to a GitHub repository. A production build does not.
- Photos, new pitches and corrections you submit are sent to this site's own form handler
  at the moment you press send: the note you typed, the photo and its credit if you add one,
  and the spot, which is the pitch's own or the one you picked on the map, to six decimal
  places.
