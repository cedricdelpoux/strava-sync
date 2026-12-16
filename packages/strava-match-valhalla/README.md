<div align="center">
  <h1>strava-match-valhalla</h1>
  <br/>
  <p>
    <img src="./logo.svg" alt="strava-match-valhalla" height="100px">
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

`strava-match-valhalla` is the [Valhalla](https://github.com/valhalla/valhalla) engine of [strava-match](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match). It snaps the activities onto the OpenStreetMap roads and paths with Valhalla's map matching, which is the most accurate of the engines, and it builds the Valhalla data from an OpenStreetMap file.

## Requirements

- **To prepare the data**, once: [osmium](https://osmcode.org/osmium-tool/) (`brew install osmium-tool`), to keep the highways of the area and to remove the sidewalks, and [pyvalhalla](https://pypi.org/project/pyvalhalla/) 3.9 (`pip install pyvalhalla`), whose tools build the Valhalla tiles. Without pyvalhalla, `prepare` stops after the filtering and tells how to build the tiles with your own Valhalla.
- **To match**, one of these. Neither needs osmium.
  - `pyvalhalla`, which the engine runs itself in a Python process (`python3` by default), or
  - a Valhalla server that you run on your machine, for instance with Docker, and `--url`.

## Installation

```shell
npm install strava-match strava-match-valhalla
pip install pyvalhalla   # unless you use your own Valhalla server
```

Node 22.12 or later is required. The package is an ES module, which `require()` loads too, and it comes with its TypeScript types.

## Command line

The engine is used through the `strava-match` command, with `--engine valhalla`.

```shell
# Once, and again when you want newer OpenStreetMap data
npx strava-match prepare --engine valhalla --pbf midi-pyrenees.osm.pbf --bbox -2.0,42.3,4.0,45.0

# With pyvalhalla
npx strava-match match --engine valhalla --store .strava --out matched.json
npx strava-match match --engine valhalla --python ~/venv/bin/python

# With your own Valhalla server
npx strava-match match --engine valhalla --url http://localhost:8002
```

`prepare` writes the engine data in `.strava-match-valhalla` (`--dir`): the way tags that `strava-match` reads, `valhalla.json`, and the tiles. Read the [strava-match](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match#command-line) documentation for the other flags.

## Usage

```js
import {createFileStore} from "strava-sync"
import {consoleLogger, createMatchStore, matchActivities} from "strava-match"
import {createEngine, prepare} from "strava-match-valhalla"

await prepare({
  pbf: "midi-pyrenees.osm.pbf",
  bbox: [-2.0, 42.3, 4.0, 45.0],
  dir: ".strava-match-valhalla",
  logger: consoleLogger,
})

const activities = await createFileStore({dir: ".strava"}).readActivities()
const engine = await createEngine({dir: ".strava-match-valhalla"})
// or, with your own server: createEngine({dir, url: "http://localhost:8002"})

const {results} = await matchActivities({
  activities,
  engine,
  store: createMatchStore({dir: ".strava-match"}),
  logger: consoleLogger,
})

await engine.close() // ends the Python process

results.get(activities[0].id) // a GeoJSON FeatureCollection
```

`createEngine({dir, logger, ...options})` and `prepare({pbf, bbox, dir, logger, ...options})` follow the engine contract of `strava-match`, and these are all the names the package exports.

## Options

| Option   | Default                  | What it is                                                                                                                                      |
| -------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `dir`    | `.strava-match-valhalla` | The folder `prepare` writes and `createEngine` reads                                                                                            |
| `url`    |                          | A Valhalla server on your machine, like `http://localhost:8002`. The engine then uses no Python (`createEngine` only)                           |
| `python` | `python3`                | The Python that has pyvalhalla, a virtualenv one for instance. `createEngine` runs it unless there is a `url`, `prepare` uses it to build tiles |

The matching thresholds are not options. Valhalla is asked for a pedestrian match, with the mountain paths allowed, for everything but the rides, and for a hybrid bicycle match for the rides. The trace options are a turn penalty of 200, a search radius of 25 meters and a GPS accuracy of 10 meters. When `strava-match` tells the engine that the points are noisy (`noisy: true`, which it does when it matches again a stretch the first pass could not match), they become 300, 50 and 25: a wider search for a trace that strays from the roads.

### Your own Valhalla server

The server needs the tiles of `prepare` (`<dir>/tiles`, or build them with your Valhalla from the filtered file) and limits that accept a whole activity. The default `service_limits.trace` of Valhalla rejects a long trace, raise them in its configuration:

```json
{
  "service_limits": {
    "trace": {
      "max_shape": 20000,
      "max_distance": 500000,
      "max_search_radius": 200,
      "max_gps_accuracy": 200
    }
  }
}
```

A trace of more than 20000 points is sent in several requests and joined.

## Size of the data

For Midi-Pyrénées, a 366 MB PBF:

| What                                           | Size   |
| ---------------------------------------------- | ------ |
| The OpenStreetMap file                         | 366 MB |
| The same with the highways only                | 78 MB  |
| `ways.json`, the way tags `strava-match` reads | 12 MB  |
| The Valhalla tiles (`tiles`)                   | 326 MB |

`prepare` takes about a minute for this area on a laptop. The filtered file is deleted once the tiles are built, only `ways.json`, `valhalla.json`, `admins.sqlite` and `tiles` stay.

## Privacy

A GPS track is private. The engine only talks to Valhalla on your machine: with `url`, any host other than `localhost`, `127.0.0.1`, `::1` or a `.localhost` name is refused with an error, and no public Valhalla server is ever called.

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

[badge-npm]: https://img.shields.io/npm/v/strava-match-valhalla.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/strava-match-valhalla.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=strava-match-valhalla&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/strava-match-valhalla
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/strava-match-valhalla
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
