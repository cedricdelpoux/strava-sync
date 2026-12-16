<div align="center">
  <h1>astro-loader-strava-declutter</h1>
  <br/>
  <p>
    <img src="./logo.svg" alt="astro-loader-strava-declutter" height="100px">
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

`astro-loader-strava-declutter` is an [Astro](https://astro.build/) [content loader](https://docs.astro.build/en/reference/content-loader-reference/) that draws each road of your [Strava](https://www.strava.com/) activities only once on a map. It stores the declutter of each activity in a content collection.

Drawing every track of a long Strava history gives a map of blobs. It cuts the parts of a track following a road already drawn, so that zoomed in every street you went through is drawn once, and zoomed out the lines stay as fine and as far apart everywhere, however many times you went through a place.

It is an adapter over [strava-declutter](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-declutter), which does the work, for the activities that [astro-loader-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/astro-loader-strava) syncs. It does the same as [gatsby-strava-declutter](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/gatsby-strava-declutter), with the same options.

## Installation

Requires **Node 22.12 or later** and **Astro 5 or later**.

```shell
npm install astro-loader-strava astro-loader-strava-declutter
```

[astro-loader-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/astro-loader-strava) needs 3 Strava variables in the environment of the build, read its documentation to generate them.

## Usage

Add the loader to a collection in `src/content.config.ts`, after the collections of `astro-loader-strava`.

```ts
import {defineCollection} from "astro:content"
import {stravaActivitiesLoader} from "astro-loader-strava"
import {stravaDeclutterLoader} from "astro-loader-strava-declutter"

export const collections = {
  activities: defineCollection({
    loader: stravaActivitiesLoader({
      stravaClientId: process.env.STRAVA_CLIENT_ID,
      stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
      stravaToken: process.env.STRAVA_TOKEN,
    }),
  }),
  declutters: defineCollection({
    loader: stravaDeclutterLoader({minZoom: 6, maxZoom: 12}),
  }),
}
```

Then use the collection like any other. An entry has the id of its activity.

```astro
---
import {getEntry} from "astro:content"

const declutter = await getEntry("declutters", activity.id)
---
```

Add the store to your `.gitignore`, it is rebuilt from Strava:

```gitignore
.strava
.strava-declutter
```

The [`examples/basic`](./examples/basic) site lists the declutter of each activity.

### Options

| Option             | Required | Type     | Default               | Example                                            |
| ------------------ | -------- | -------- | --------------------- | -------------------------------------------------- |
| `filter`           | `false`  | Function | every activity kept   | `(activity) => activity.visibility === "everyone"` |
| `minZoom`          | `false`  | Number   | `6`                   | `8`                                                |
| `maxZoom`          | `false`  | Number   | `12`                  | `14`                                               |
| `maxOverlapFactor` | `false`  | Number   | `4`                   | `0`                                                |
| `getCoordinates`   | `false`  | Function | the GPS               | `(activity) => matchedLine(activity)`              |
| `declutterDir`     | `false`  | String   | `".strava-declutter"` | `"data/declutter"`                                 |

`maxOverlapFactor` is the longest shared stretch kept drawn, as a multiple of the proximity distance of the zoom, and `0` hides every shared stretch, [read more](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-declutter/docs/declutter.md#maxoverlapfactor). `getCoordinates` returns the `[[lng, lat], ...]` line to declutter instead of the GPS of an activity, for example a map-matched line, and `null` keeps the GPS, [read more](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-declutter/docs/declutter.md#getcoordinates). `filter` receives the activity as the `astro-loader-strava` collection stores it. `declutterDir` keeps the result between builds, [read how](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-declutter/docs/declutter.md#store) a new activity declutters in less than a second. `storeDir` is relative to the root of the Astro site. The loader reads the store that `astro-loader-strava` syncs, `.strava` by default.

### How it waits for the sync

Astro loads the collections in parallel. Once `astro-loader-strava` has started a sync, the loader waits for it to end before it reads the store. Without a registered sync, it reads `.strava` as it is, and it warns when several stores are registered. `astro-loader-strava` starts its sync when its first loader loads: declare its collections before this one.

### Entries

- The `id` of an entry is the Strava id of the activity, as a string. An activity without a track, or left out by `filter`, has no entry.
- The `data` are `{hidden, reason, parts, stubs}`: whether the activity is drawn, the pieces of its track drawn at every zoom, and the pieces that depend on the zoom. Read the [declutter documentation](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-declutter/docs/declutter.md) for the full reference and how to draw it with Mapbox or MapLibre.
- `createStravaDeclutterSchema()` builds the schema. The loader declares it by default.

[badge-npm]: https://img.shields.io/npm/v/astro-loader-strava-declutter.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/astro-loader-strava-declutter.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=astro-loader-strava-declutter&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/astro-loader-strava-declutter
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/astro-loader-strava-declutter
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
