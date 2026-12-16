***

`next-strava-match` is a [Next.js](https://nextjs.org/) integration that snaps your [Strava](https://www.strava.com/) activities onto the roads and paths they really used. It matches them when `next dev` or `next build` starts, and gives your App Router pages functions to read the result.

A GPS track is noisy: it cuts corners, runs a few meters beside the road and sometimes spikes into a field. The match gives one continuous GeoJSON line per activity, in which every stretch knows what it is (`road`, `track`, `path`, `cycle`...). Where the match cannot be trusted, the GPS is drawn instead.

It is an adapter over [strava-match](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match) and an engine package that you install, for the activities that [next-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/next-strava) syncs. It does the same as [gatsby-strava-match](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/gatsby-strava-match), with the same options.

## Installation

```shell
npm install next-strava next-strava-match strava-match-valhalla
```

Next.js 14 or later is required, along with Node 22.12 or later. [next-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/next-strava) needs 3 Strava variables in your `.env` file, read its documentation to generate them, and the `latlng` and `distance` streams of the activities to match (`activities: {withStreams: true, streamsTypes: ["latlng", "distance"]}`).

Prepare the data of the engine once, and again when you want newer OpenStreetMap data. It is not part of the build:

```shell
npx strava-match prepare --engine valhalla --pbf midi-pyrenees.osm.pbf --bbox -2.0,42.3,4.0,45.0
```

> The `prepare` step needs [osmium](https://osmcode.org/osmium-tool/) and, for Valhalla, `pyvalhalla`. Read the [strava-match-valhalla](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match-valhalla#readme) documentation.

## Usage

Wrap your Next.js config with `withStrava`, then with `withStravaMatch`. The order matters: `withStrava` must be inside, since the match reads what it syncs.

```js
// next.config.mjs
import {withStrava} from "next-strava"
import {withStravaMatch} from "next-strava-match"

export default withStravaMatch(
  withStrava(
    {/* your Next.js config */},
    {
      stravaClientId: process.env.STRAVA_CLIENT_ID,
      stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
      stravaToken: process.env.STRAVA_TOKEN,
      activities: {withStreams: true, streamsTypes: ["latlng", "distance"]},
    }
  ),
  {engine: "valhalla", engineOptions: {python: "/path/to/venv/bin/python"}}
)
```

Read the match from your pages, with the functions of `next-strava-match/match`:

```jsx
// app/activities/[id]/page.jsx
import {getMatch} from "next-strava-match/match"

export default async function Page({params}) {
  const {id} = await params
  const match = await getMatch(id)

  // Draw the LineStrings of `match.features`
}
```

Add the store to your `.gitignore`, it is rebuilt from Strava:

```gitignore
.strava
.strava-match
```

## API

### `withStravaMatch(nextConfig, options)`

Returns a Next.js config function. `nextConfig` is the config returned by `withStrava`, an object or a config function. It throws an error when `withStrava` is not inside.

| Option                | Required | Type     | Default                 | Example                                |
| --------------------- | -------- | -------- | ----------------------- | -------------------------------------- |
| `engine`              | `false`  | String   | `"valhalla"`            | `"osrm"`                               |
| `engineOptions`       | `false`  | Object   | `{}`                    | `{python: "/path/to/venv/bin/python"}` |
| `filter`              | `false`  | Function | every activity kept     | `(activity) => activity.distance > 0`  |
| `maxDistanceFromGps`  | `false`  | Number   | `25`                    | `30`                                   |
| `minFallbackLength`   | `false`  | Number   | `100`                   | `50`                                   |
| `minOutAndBackLength` | `false`  | Number   | `10`                    | `5`                                    |
| `storeDir`            | `false`  | String   | `".strava-match"`       | `"data/match"`                         |
| `logger`              | `false`  | Object   | `console` with a prefix | `{info, warn, error}`                  |

`engine` names the package `strava-match-<engine>` (`strava-match-valhalla` or `strava-match-osrm`), loaded with `import()`: it must be installed. `engineOptions` is passed as it is to its `createEngine`, `dir` being the data built by `strava-match prepare` (`.strava-match-<engine>` by default), the adapter never checks the other keys. The engine is started for each match and closed at the end of it, also on error. `maxDistanceFromGps`, `minFallbackLength` and `minOutAndBackLength` are the thresholds of [strava-match](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match), and changing one matches the activities again. `storeDir` keeps the result between builds, only the new or changed activities are sent to the engine. The activities that cannot be matched keep their GPS and are reported as one warning, and the default logger prints the detail of each one when the `DEBUG` environment variable is set.

### `getMatch(activityId, paths?)`

Returns the GeoJSON FeatureCollection of LineStrings of an activity, or `undefined` when it has none: no track, or left out by `filter`.

### `getMatches(paths?)`

Returns the match of every activity that has one, an object by activity id.

Both read the `storeDir` set in `withStravaMatch`. Pass `{storeDir}` as `paths` when they run somewhere the config was not loaded.

## How it works

- **When it runs**: once when `next dev` or `next build` starts, after the sync of `withStrava` and before any page is rendered. Next.js loads the config again in its workers, the adapter matches only the first time. `next start` and the other commands read the result of the last build.
- **Result**: the pages read the `results.json` file of the match store. Without a first build, `getMatches` returns an empty object.

## Examples

[`examples/basic`](./examples/basic) is a minimal App Router site.

[badge-npm]: https://img.shields.io/npm/v/next-strava-match.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/next-strava-match.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=next-strava-match&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/next-strava-match
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/next-strava-match
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
