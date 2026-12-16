---

`astro-loader-strava-match` is an [Astro](https://astro.build/) [content loader](https://docs.astro.build/en/reference/content-loader-reference/) that snaps your [Strava](https://www.strava.com/) activities onto the roads and paths they really used. It stores the match of each activity in a content collection.

A GPS track is noisy: it cuts corners, runs a few meters beside the road and sometimes spikes into a field. The match gives one continuous GeoJSON line per activity, in which every stretch knows what it is (`road`, `track`, `path`, `cycle`...). Where the match cannot be trusted, the GPS is drawn instead.

It is an adapter over [strava-match](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match) and an engine package that you install, for the activities that [astro-loader-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/astro-loader-strava) syncs. It does the same as [gatsby-strava-match](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/gatsby-strava-match), with the same options.

## Installation

Requires **Node 22.12 or later** and **Astro 5 or later**.

```shell
npm install astro-loader-strava astro-loader-strava-match strava-match-valhalla
```

[astro-loader-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/astro-loader-strava) needs 3 Strava variables in the environment of the build, read its documentation to generate them, and the `latlng` and `distance` streams of the activities to match.

Prepare the data of the engine once, and again when you want newer OpenStreetMap data. It is not part of the build:

```shell
npx strava-match prepare --engine valhalla --pbf midi-pyrenees.osm.pbf --bbox -2.0,42.3,4.0,45.0
```

> The `prepare` step needs [osmium](https://osmcode.org/osmium-tool/) and, for Valhalla, `pyvalhalla`. Read the [strava-match-valhalla](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match-valhalla#readme) documentation.

## Usage

Add the loader to a collection in `src/content.config.ts`, after the collections of `astro-loader-strava`.

```ts
import {defineCollection} from "astro:content"
import {stravaActivitiesLoader} from "astro-loader-strava"
import {stravaMatchLoader} from "astro-loader-strava-match"

export const collections = {
  activities: defineCollection({
    loader: stravaActivitiesLoader({
      stravaClientId: process.env.STRAVA_CLIENT_ID,
      stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
      stravaToken: process.env.STRAVA_TOKEN,
      activities: {withStreams: true, streamsTypes: ["latlng", "distance"]},
    }),
  }),
  matches: defineCollection({
    loader: stravaMatchLoader({
      engine: "valhalla",
      engineOptions: {python: "/path/to/venv/bin/python"},
    }),
  }),
}
```

Then use the collection like any other. An entry has the id of its activity.

```astro
---

import {getEntry} from "astro:content"

const match = await getEntry("matches", activity.id)
---

````

Add the store to your `.gitignore`, it is rebuilt from Strava:

```gitignore
.strava
.strava-match
````

The [`examples/basic`](./examples/basic) site lists the matched stretches of each activity.

### Options

| Option                | Required | Type     | Default             | Example                                |
| --------------------- | -------- | -------- | ------------------- | -------------------------------------- |
| `engine`              | `false`  | String   | `"valhalla"`        | `"osrm"`                               |
| `engineOptions`       | `false`  | Object   | `{}`                | `{python: "/path/to/venv/bin/python"}` |
| `filter`              | `false`  | Function | every activity kept | `(activity) => activity.distance > 0`  |
| `maxDistanceFromGps`  | `false`  | Number   | `25`                | `30`                                   |
| `minFallbackLength`   | `false`  | Number   | `100`               | `50`                                   |
| `minOutAndBackLength` | `false`  | Number   | `10`                | `5`                                    |
| `storeDir`            | `false`  | String   | `".strava-match"`   | `"data/match"`                         |

`engine` names the package `strava-match-<engine>` (`strava-match-valhalla` or `strava-match-osrm`), loaded with `import()`: it must be installed. `engineOptions` is passed as it is to its `createEngine`, `dir` being the data built by `strava-match prepare` (`.strava-match-<engine>` by default), the adapter never checks the other keys. The engine is started for each match and closed at the end of it, also on error. `maxDistanceFromGps`, `minFallbackLength` and `minOutAndBackLength` are the thresholds of [strava-match](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-match), and changing one matches the activities again. `storeDir` keeps the result between builds, only the new or changed activities are sent to the engine. `storeDir` and `engineOptions.dir` are relative to the root of the Astro site. The loader reads the store that `astro-loader-strava` syncs, `.strava` by default.

### How it waits for the sync

Astro loads the collections in parallel. Once `astro-loader-strava` has started a sync, the loader waits for it to end before it reads the store. Without a registered sync, it reads `.strava` as it is, and it warns when several stores are registered. `astro-loader-strava` starts its sync when its first loader loads: declare its collections before this one.

### Entries

- The `id` of an entry is the Strava id of the activity, as a string. An activity without a track, or left out by `filter`, has no entry.
- The `data` are `{activityId, geojson}`, `geojson` being a GeoJSON FeatureCollection of LineStrings.
- `createStravaMatchSchema()` builds the schema. The loader declares it by default.

[badge-npm]: https://img.shields.io/npm/v/astro-loader-strava-match.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/astro-loader-strava-match.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=astro-loader-strava-match&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/astro-loader-strava-match
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/astro-loader-strava-match
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
