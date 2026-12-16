<div align="center">
  <h1>gatsby-strava-match</h1>
  <br/>
  <p>
    <img src="./logo.svg" alt="gatsby-strava-match" height="100px">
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

Gatsby plugin that snaps your Strava activities onto the roads and paths they really used

A GPS track is noisy: it cuts corners, runs a few meters beside the road and
sometimes spikes into a field. This plugin matches each activity onto the
OpenStreetMap network and gives one continuous line, in which every stretch
knows what it is (`road`, `track`, `path`, `cycle`...). Where the match cannot
be trusted, the GPS is drawn instead. The work is done by
[strava-match][strava-match] and an engine package that you install.

## Usage

1. Download [gatsby-source-strava][gatsby-source-strava], `gatsby-strava-match` and an engine from the NPM registry:

```shell
npm install gatsby-source-strava gatsby-strava-match strava-match-valhalla
```

2. Prepare the data of the engine, once, and again when you want newer OpenStreetMap data. It is not part of the Gatsby build:

```shell
npx strava-match prepare --engine valhalla --pbf midi-pyrenees.osm.pbf --bbox -2.0,42.3,4.0,45.0
```

> The `prepare` step needs [osmium](https://osmcode.org/osmium-tool/) and, for Valhalla, `pyvalhalla`.
> Read the [strava-match-valhalla](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match-valhalla#readme) documentation.

3. Add the plugins in your `gatsby-config.js` file, and ask `gatsby-source-strava` for the `latlng` and `distance` streams of the activities to match

```js
require("dotenv").config()

module.exports = {
  plugins: [
    {
      resolve: "gatsby-source-strava", // MANDATORY
      options: {
        stravaClientId: process.env.STRAVA_CLIENT_ID,
        stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
        stravaToken: process.env.STRAVA_TOKEN,
        activities: {
          withStreams: true,
          streamsTypes: ["latlng", "distance"],
        },
      },
    },
    // It MUST be after `gatsby-source-strava`
    "gatsby-strava-match",
  ],
}
```

> [gatsby-source-strava][gatsby-source-strava] needs `clientId`, `clientSecret` and `token` options to works.
>
> Checkout [documentation][gatsby-source-strava].

The plugin reads the `StravaActivity` nodes. The `latlng` stream is the full
precision track, without it the coarser `coordinates` field is
matched, and the `distance` stream is what cleans the GPS spikes, without it
none is removed. `withStreams` also takes a function to fetch them for some
activities only, and fetching them costs Strava requests: read the
[rate limits](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-sync/docs/rate-limits.md).
Virtual rides and activities without a track are skipped.

## Options

| Option                | Default             | What it is                                                                                                                                                                 |
| --------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine`              | `"valhalla"`        | The engine: the package `strava-match-<engine>` is loaded, and it must be installed                                                                                        |
| `engineOptions`       | `{}`                | The options of the engine, passed as they are to its `createEngine`. `dir` is the data built by `prepare`, `.strava-match-<engine>` by default, then the engine's own ones |
| `filter`              | every activity kept | `(activity) => boolean`, the `StravaActivity` nodes to match                                                                                                               |
| `maxDistanceFromGps`  | `25`                | The distance in meters from the GPS over which the matched path is not trusted                                                                                             |
| `minFallbackLength`   | `100`               | The shortest stretch in meters that is replaced by the GPS when it is only far from it                                                                                     |
| `minOutAndBackLength` | `10`                | An out-and-back that the GPS enters for less than this many meters is dropped                                                                                              |
| `storeDir`            | `".strava-match"`   | Where the result is kept between builds, only the new or changed activities are sent to the engine                                                                         |

`strava-match-osrm` is the other engine: pure npm, without Python, with `engine: "osrm"`. The options of `strava-match-valhalla` are `url`, a Valhalla server running on your machine, and `python`, the Python with `pyvalhalla`:

```js
{
  resolve: "gatsby-strava-match",
  options: {
    engine: "valhalla",
    engineOptions: {python: "/path/to/venv/bin/python"},
  },
}
```

The plugin never checks the keys of `engineOptions`, each engine documents its own. The engine is started for each update and closed at the end of it, also on error. Changing a threshold matches the activities again.

## Data

The plugin creates one `StravaMatch` node per matched activity, and adds a
`match` field to the `StravaActivity` nodes that points to it. It is a node
of its own, rather than data on the activity, so that the queries that read the
activities do not carry the matched track.

```graphql
{
  allStravaMatch {
    nodes {
      activityId # the id of the StravaActivity
      geojson # a GeoJSON FeatureCollection
    }
  }
  allStravaActivity {
    nodes {
      id
      match {
        geojson
      }
    }
  }
}
```

`geojson` is an ordered FeatureCollection of LineStrings, joined end to end with
no gap, so the pieces read as one continuous line. Each piece has one of these
properties, and no other:

- `{source: "matched", kind, isPrivate}`: a stretch snapped onto a road or a path. `kind` is `road`, `unclassified`, `track`, `track_good`, `track_rough`, `path` or `cycle`, and `isPrivate` is true for a way with a private access.
- `{source: "gps"}`: a stretch where the GPS is drawn.

> Read the [match](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/gatsby-strava-match/docs/match.md) documentation for the schema and the GraphQL fields.

## Privacy

A GPS track is private. Nothing leaves your machine: the matching runs locally, no online routing service is ever called, and a Valhalla server given as `url` has to run on your machine. The squares you explore are never computed from the matched path, `gatsby-strava-tiles` keeps using the original GPS.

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

[badge-npm]: https://img.shields.io/npm/v/gatsby-strava-match.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/gatsby-strava-match.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=gatsby-strava-match&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/gatsby-strava-match
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/gatsby-strava-match
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
[strava-match]: https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match
[gatsby-source-strava]: https://github.com/cedricdelpoux/strava-sync/tree/main/packages/gatsby-source-strava
