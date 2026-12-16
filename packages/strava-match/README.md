<div align="center">
  <h1>strava-match</h1>
  <br/>
  <p>
    <img src="./logo.svg" alt="strava-match" height="100px">
  </p>
  <br/>

[![Npm][badge-npm]][npm]
[![Build Status][badge-build]][actions]
[![Coverage][badge-coverage]][codecov]
[![Downloads][badge-downloads]][npm]
[![PRs welcome][badge-prs]][contributing]
[![MIT license][badge-licence]][licence]
[![Sponsor][badge-sponsor]][sponsor]

</div>

---

`strava-match` snaps your [Strava](https://www.strava.com/) activities onto the OpenStreetMap roads and paths they really used.

A GPS track is noisy: it cuts corners, jumps a few meters beside the road and sometimes spikes into a field. The activity is cleaned of its spikes, matched onto the network by an engine, and the path the GPS did not really follow is trimmed. Where the match cannot be trusted, the GPS is drawn instead. You get one continuous line per activity, in which every stretch knows what it is (`road`, `track`, `path`, `cycle`...), and which GPS fills the gaps.

It reads the activities that [strava-sync](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-sync) stores, and it needs an engine package that does the actual matching, see [Engines](#engines).

## Installation

```shell
npm install strava-match strava-match-valhalla
```

Node 22.12 or later is required. The package is an ES module, which `require()` loads too, and it comes with its TypeScript types.

## Command line

```shell
# Once, and again when you want newer OpenStreetMap data (needs osmium)
npx strava-match prepare --engine valhalla --pbf midi-pyrenees.osm.pbf --bbox -2.0,42.3,4.0,45.0

# Then, as often as you like
npx strava-match match --engine valhalla --store .strava --out matched.json
npx strava-match match --engine valhalla --url http://localhost:8002
```

`prepare` builds the data of the engine in `.strava-match-<engine>` (`--dir`) from one or several `--pbf` files, optionally cut to a `--bbox` (`west,south,east,north`). `match` reads the store of `strava-sync`, keeps its work in `.strava-match` between runs (`--cache`), and writes an object of activity id to GeoJSON FeatureCollection. Only the new activities are sent to the engine.

`--engine <name>` loads the package `strava-match-<name>`, and the flags that `strava-match` does not know are passed to the engine in camelCase: `--url http://localhost:8002` gives the engine `{url}`. Run it with `--help` to list the options.

## Usage

```js
import {createFileStore} from "strava-sync"
import {consoleLogger, createMatchStore, matchActivities} from "strava-match"
import {createEngine} from "strava-match-valhalla"

const activities = await createFileStore({dir: ".strava"}).readActivities()
const engine = await createEngine({dir: ".strava-match-valhalla"})

const {results} = await matchActivities({
  activities,
  engine,
  store: createMatchStore({dir: ".strava-match"}),
  filter: (activity) => activity.visibility === "everyone",
  maxDistanceFromGps: 25,
  minFallbackLength: 100,
  minOutAndBackLength: 10,
  logger: consoleLogger,
})

await engine.close()

results.get(activities[0].id) // a GeoJSON FeatureCollection
```

An activity is what `strava-sync` stores: an `id`, a `sport_type`, `coordinates` (`[lng, lat]` points), and the `streams` `latlng` and `distance` when they were fetched. The full resolution `latlng` stream is used when there is one. Without the `distance` stream the GPS spikes are not cleaned. Rides (`Ride`, `GravelRide`, `MountainBikeRide`...) are matched on the bicycle network, everything else on foot, and the virtual rides are skipped, as are the activities without a track.

The result is an ordered FeatureCollection of LineStrings, joined end to end with no gap, so it reads as one continuous line. The pieces have one of these properties, and no other:

- `{source: "matched", kind, isPrivate}`: a stretch snapped onto a road or a path. `kind` is `road`, `unclassified` (a minor road), `track`, `track_good`, `track_rough`, `path` or `cycle`, and `isPrivate` is true for a way with a private access.
- `{source: "gps"}`: a stretch where the GPS is drawn.

| Function                                               | What it does                                                                                                        |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `matchActivities({activities, engine, ...})`           | Matches the activities with a track, reusing the store. Returns `{results, matchedCount, reusedCount, failedCount}` |
| `createMatchStore({dir})`                              | The files that keep the result between runs                                                                         |
| `matchActivity(activity, {engine, ...})`               | The same for one activity, returns its FeatureCollection                                                            |
| `cleanSpikes(points, distances)`                       | The indexes of the points `{kept, removed}` once the GPS spikes are gone                                            |
| `trimOutAndBacks(edges, gps, {minOutAndBackLength})`   | Cuts every out-and-back of a matched path to where the GPS really went                                              |
| `fallBackToGps(edges, points, matchedPoints, options)` | Draws the GPS where the match cannot be trusted, returns the FeatureCollection                                      |
| `checkMatchOptions(options)`                           | For the adapters: throws when `engine`, `engineOptions`, `filter`, `storeDir` or a threshold has the wrong type     |
| `getTrailKind(tags)`                                   | The `{kind, isPrivate}` of an OpenStreetMap way from its tags                                                       |
| `prepareOsm({pbf, bbox, dir, logger})`                 | For the engines: filters the OpenStreetMap data and writes the way tags, needs `osmium`                             |

Every function that logs takes a `logger` with `info`, `warn` and `error` methods, and an optional `debug`. Nothing is logged by default, `consoleLogger` prints to the console. An engine error on one activity is counted in `failedCount`, it does not stop the others: the activities not matched keep their GPS and are reported as one warning, with the detail of each at the `debug` level.

## Options

| Option                | Default | What it is                                                                                                                    |
| --------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `maxDistanceFromGps`  | `25`    | The distance in meters from the GPS over which the matched path is not trusted, when it lasts longer than `minFallbackLength` |
| `minFallbackLength`   | `100`   | The shortest stretch in meters that is replaced by the GPS when it is only far from it                                        |
| `minOutAndBackLength` | `10`    | An out-and-back that the GPS enters for less than this many meters is dropped                                                 |

The other thresholds are internal. Changing an option matches the activities again.

## Engines

An engine does the matching on the road network. `strava-match` stays pure JavaScript, the engines bring the routing software.

| Package                 | What it is                                                                                  |
| ----------------------- | ------------------------------------------------------------------------------------------- |
| `strava-match-valhalla` | The most accurate. Valhalla through its Python package, or through a server you already run |
| `strava-match-osrm`     | Pure npm, nothing else to install                                                           |

`prepare` needs [osmium](https://osmcode.org/osmium-tool/) on your machine (`brew install osmium-tool`), to keep the highways of the area and to remove the sidewalks, which the matcher would hop between. `match` does not need it, nor any other tool than the engine's own.

> Read the [match](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-match/docs/match.md) documentation for the pipeline, and the [engine](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-match/docs/engine.md) one to write an engine.

## Privacy

A GPS track is private. Nothing leaves your machine: the matching runs locally, no online routing service is ever called. The squares you explore are never computed from the matched path, `strava-tiles` keeps using the original GPS.

[badge-npm]][npm]
[![Build Status][badge-build]][actions]
[![Coverage][badge-coverage]][codecov]
[![Downloads][badge-downloads]][npm]
[![PRs welcome][badge-prs]][contributing]
[![MIT license][badge-licence]][licence]
[![Sponsor][badge-sponsor]][sponsor]

</div>

---

`strava-match` draws each road of your [Strava](https://www.strava.com/) activities only once on a map.

Drawing every track of a long Strava history gives a map of blobs. It cuts the parts of a track following a road already drawn, so that zoomed in every street you went through is drawn once, and zoomed out the lines stay as fine and as far apart everywhere, however many times you went through a place.

It powers [gatsby-strava-match](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/gatsby-strava-match), and it works without Gatsby too, for any static site generator or script. It reads the activities that [strava-sync](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-sync) stores.

## Installation

```shell
npm install strava-match
```

Node 22.12 or later is required. The package is an ES module, which `require()` loads too, and it comes with its TypeScript types.

## Command line

```shell
npx strava-match                       # .strava to declutter.json
npx strava-match --store .strava --out public/declutter.json
npx strava-match --min-zoom 8 --max-zoom 14
```

It reads the store of `strava-sync`, keeps its work in `.strava-match` between runs (`--cache`), and writes an object of activity id to `{hidden, reason, parts, stubs}`. Run it with `--help` to list its options.

## Usage

```js
import {createFileStore} from "strava-sync"
import {
  consoleLogger,
  createDeclutterStore,
  declutterActivities,
} from "strava-match"

const activities = await createFileStore({dir: ".strava"}).readActivities()

const {results} = await declutterActivities({
  activities,
  store: createDeclutterStore({dir: ".strava-match"}),
  filter: (activity) => activity.visibility === "everyone",
  minZoom: 6,
  maxZoom: 12,
  maxOverlapFactor: 4,
  logger: consoleLogger,
})

results.get(activities[0].id) // {hidden, reason, parts, stubs}
```

An activity is any object with an `id`, a `start_date` and `coordinates`, a list of `[lng, lat]` points, which is what `strava-sync` stores.

| Function                                                      | What it does                                                                                                              |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `declutterActivities({activities, ...})`                      | Declutters the activities with a track, reusing the store. Returns `{results, shownCount, hiddenCount, declutteredCount}` |
| `createDeclutterStore({dir})`                                 | The files that keep the result between runs                                                                               |
| `declutter(activities, {minZoom, maxZoom, maxOverlapFactor})` | The same without a store or a filter, returns the `results` map                                                           |
| `declutterWithState(activities, options, previous)`           | `{results, entries, reused}`, to keep the state yourself                                                                  |
| `simplify(coordinates, tolerance)`                            | A full track with a few hundred points instead of thousands                                                               |

Every function that logs takes a `logger` with `info`, `warn` and `error` methods. Nothing is logged by default, `consoleLogger` prints to the console.

> Read the [declutter](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-match/docs/declutter.md) documentation for the options, the result and the store.

## Support this project

<p align="center">
  <a href="https://github.com/cedricdelpoux"><img src="https://images.weserv.nl/?url=github.com/cedricdelpoux.png&w=128&h=128&fit=cover&mask=circle" width="64" height="64" alt="Cédric Delpoux"></a>
</p>

<p align="center">
  Hi, I'm <a href="https://cedricdelpoux.fr/en">Cédric</a>.<br>
  Between my three kids, I maintain <a href="https://github.com/cedricdelpoux?tab=repositories">open source projects</a> during my free time.<br>
  If my work is useful to you, a star, a one-time tip or a monthly sponsorship all help a lot.<br>
  Thank you very much!
</p>

<p align="center">
  <a href="https://thanks.dev/u/gh/cedricdelpoux"><img src="https://img.shields.io/badge/thanks.dev-000000?style=for-the-badge&logo=data:image/svg%2bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyMCI%2BPHBhdGggZmlsbD0ibm9uZSIgc3Ryb2tlPSIjZmZmIiBzdHJva2Utd2lkdGg9IjIuNiIgZD0iTTkgMkM2IDIgNS41IDMgNS41IDUuNVY4QzUuNSA5LjMgNC41IDEwIDIgMTBDNC41IDEwIDUuNSAxMC43IDUuNSAxMlYxNC41QzUuNSAxNyA2IDE4IDkgMThNMTUgMkMxOCAyIDE4LjUgMyAxOC41IDUuNVY4QzE4LjUgOS4zIDE5LjUgMTAgMjIgMTBDMTkuNSAxMCAxOC41IDEwLjcgMTguNSAxMlYxNC41QzE4LjUgMTcgMTggMTggMTUgMTgiLz48L3N2Zz4%3D" alt="thanks.dev"></a>
  <a href="https://github.com/sponsors/cedricdelpoux"><img src="https://img.shields.io/badge/GitHub%20Sponsors-ea4aaa?style=for-the-badge&logo=githubsponsors&logoColor=white" alt="GitHub Sponsors"></a>
  <a href="https://ko-fi.com/cedricdelpoux"><img src="https://img.shields.io/badge/Ko--fi-FF5E5B?style=for-the-badge&logo=kofi&logoColor=white" alt="Ko-fi"></a>
  <a href="https://paypal.me/cedricdelpoux"><img src="https://img.shields.io/badge/PayPal-00457C?style=for-the-badge&logo=paypal&logoColor=white" alt="PayPal"></a>
</p>

[badge-npm]: https://img.shields.io/npm/v/strava-match.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/strava-match.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=strava-match&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/strava-match
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/strava-match
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
