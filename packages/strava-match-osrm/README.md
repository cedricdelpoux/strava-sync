<div align="center">
  <h1>strava-match-osrm</h1>
  <br/>
  <p>
    <img src="./logo.svg" alt="strava-match-osrm" height="100px">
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

`strava-match-osrm` is the [OSRM](https://project-osrm.org/) engine of [strava-match](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match). It snaps the activities onto the OpenStreetMap roads and paths with OSRM's map matching, through the `@project-osrm/osrm` npm package: there is no Python and no server to run. It is accurate for bicycle rides, but Valhalla is more accurate on foot, so use [strava-match-valhalla](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match-valhalla) for runs and walks.

## Requirements

- **To prepare the data**, once: [osmium](https://osmcode.org/osmium-tool/) (`brew install osmium-tool`), to keep the highways of the area and to remove the sidewalks. The OSRM tools that build the data come with the npm package.
- **To match**, nothing but this package.

## Installation

```shell
npm install strava-match strava-match-osrm
```

Node 22.12 or later is required. The package is an ES module, which `require()` loads too, and it comes with its TypeScript types.

## Command line

The engine is used through the `strava-match` command, with `--engine osrm`.

```shell
# Once, and again when you want newer OpenStreetMap data
npx strava-match prepare --engine osrm --pbf midi-pyrenees.osm.pbf --bbox -2.0,42.3,4.0,45.0

npx strava-match match --engine osrm --store .strava --out matched.json
```

`prepare` writes the engine data in `.strava-match-osrm` (`--dir`): the way tags that `strava-match` reads, the OSRM data of the `foot` and `bicycle` profiles, and `nodes.bin`. Read the [strava-match](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match#command-line) documentation for the other flags.

## Usage

```js
import {createFileStore} from "strava-sync"
import {consoleLogger, createMatchStore, matchActivities} from "strava-match"
import {createEngine, prepare} from "strava-match-osrm"

await prepare({
  pbf: "midi-pyrenees.osm.pbf",
  bbox: [-2.0, 42.3, 4.0, 45.0],
  dir: ".strava-match-osrm",
  logger: consoleLogger,
})

const activities = await createFileStore({dir: ".strava"}).readActivities()
const engine = await createEngine({dir: ".strava-match-osrm"})

const {results} = await matchActivities({
  activities,
  engine,
  store: createMatchStore({dir: ".strava-match"}),
  logger: consoleLogger,
})

await engine.close()

results.get(activities[0].id) // a GeoJSON FeatureCollection
```

`createEngine({dir, logger})` and `prepare({pbf, bbox, dir, logger})` follow the engine contract of `strava-match`, and these are all the names the package exports.

## Options

| Option | Default              | What it is                                           |
| ------ | -------------------- | ---------------------------------------------------- |
| `dir`  | `.strava-match-osrm` | The folder `prepare` writes and `createEngine` reads |

The matching thresholds are not options. OSRM looks for roads within 15 meters of each point, or 30 meters when `strava-match` tells the engine that the points are noisy (`noisy: true`, for a stretch the first pass could not match). The points are tidied by OSRM and no timestamps are sent.

OSRM only returns node ids, so `prepare` also writes `nodes.bin`, a table of the nodes of the ways that gives the OpenStreetMap way of each pair of nodes. The engine reads it from the disk, it does not load it in memory.

## Accuracy

On six real activities around Toulouse, compared with Valhalla (the distance from the GPS points to the matched path, and the share of the activity left on the raw GPS):

| Activity          | Valhalla median / p95 | OSRM median / p95 | Valhalla GPS fallback | OSRM GPS fallback |
| ----------------- | --------------------- | ----------------- | --------------------- | ----------------- |
| Marathon, on foot | 4.7 / 13.2 m          | 7.1 / 185.6 m     | 1.3 %                 | 27.6 %            |
| Run, 10.5 km      | 3.0 / 8.4 m           | 2.9 / 8.4 m       | 2.8 %                 | 2.2 %             |
| Run, 11.5 km      | 5.7 / 14.1 m          | 5.9 / 24.2 m      | 0 %                   | 8.5 %             |
| Run, 8.9 km       | 3.4 / 13.2 m          | 3.4 / 12.4 m      | 5.0 %                 | 5.5 %             |
| Ride, 69 km       | 1.5 / 4.0 m           | 1.5 / 4.0 m       | 0.2 %                 | 0 %               |
| Ride, 65 km       | 1.3 / 4.1 m           | 1.3 / 4.0 m       | 0.2 %                 | 0 %               |

For the rides, OSRM matches as well as Valhalla. On foot it is equivalent on clean runs, but on a long urban activity such as the marathon it fails to match many stretches, which `strava-match` then replaces by the GPS. A wider search radius (25 and 50 meters) only brought the marathon down to 24.5 %, and the `gaps` option of OSRM changed nothing. Use Valhalla for foot activities.

## Size of the data

For Midi-Pyrénées, a 366 MB PBF:

| What                                           | Size   |
| ---------------------------------------------- | ------ |
| The OpenStreetMap file                         | 366 MB |
| `ways.json`, the way tags `strava-match` reads | 12 MB  |
| `nodes.bin`, the nodes of the ways             | 82 MB  |
| The OSRM data, `foot`                          | 1.2 GB |
| The OSRM data, `bicycle`                       | 1.2 GB |

`prepare` takes about a minute and a half for this area on a laptop, with a peak of 3 GB of memory. The filtered file is deleted once the data is built.

## Privacy

A GPS track is private. OSRM runs in the process of your machine and nothing is sent anywhere.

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

[badge-npm]: https://img.shields.io/npm/v/strava-match-osrm.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/strava-match-osrm.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=strava-match-osrm&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/strava-match-osrm
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/strava-match-osrm
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
