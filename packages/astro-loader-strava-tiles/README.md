<div align="center">
  <h1>astro-loader-strava-tiles</h1>
  <br/>
  <p>
    <img src="./logo.svg" alt="astro-loader-strava-tiles" height="100px">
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

`astro-loader-strava-tiles` is a set of [Astro](https://astro.build/) [content loaders](https://docs.astro.build/en/reference/content-loader-reference/) that compute the map tiles covered by your [Strava](https://www.strava.com/) activities, like the explorer maps do. They store the tiles of each activity, of each route and of the athlete in content collections.

It is an adapter over [strava-tiles](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-tiles), which does the work, for the activities and routes that [astro-loader-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/astro-loader-strava) syncs. It does the same as [gatsby-strava-tiles](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/gatsby-strava-tiles). All the `x`/`y` pairs are [slippy map](https://wiki.openstreetmap.org/wiki/Slippy_map_tilenames) tile coordinates at zoom level 14.

## Installation

Requires **Node 22.12 or later** and **Astro 5 or later**.

```shell
npm install astro-loader-strava astro-loader-strava-tiles
```

[astro-loader-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/astro-loader-strava) needs 3 Strava variables in the environment of the build, read its documentation to generate them.

## Usage

Add the loaders to your collections in `src/content.config.ts`, after the collections of `astro-loader-strava`.

```ts
import {defineCollection} from "astro:content"
import {stravaActivitiesLoader} from "astro-loader-strava"
import {
  stravaActivityTilesLoader,
  stravaAthleteTilesLoader,
  stravaRouteTilesLoader,
} from "astro-loader-strava-tiles"

export const collections = {
  activities: defineCollection({
    loader: stravaActivitiesLoader({
      stravaClientId: process.env.STRAVA_CLIENT_ID,
      stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
      stravaToken: process.env.STRAVA_TOKEN,
    }),
  }),
  activityTiles: defineCollection({loader: stravaActivityTilesLoader()}),
  athleteTiles: defineCollection({loader: stravaAthleteTilesLoader()}),
  routeTiles: defineCollection({loader: stravaRouteTilesLoader()}),
}
```

Then use the collections like any other.

```astro
---
import {getEntry} from "astro:content"

const tiles = await getEntry("activityTiles", activity.id)
---
```

The [`examples/basic`](./examples/basic) site lists the tiles of the athlete, of each activity and of each route.

### Options

The loaders take no option: they persist nothing, and read the `storeDir` of the loaders of `astro-loader-strava` (`.strava` by default).

### How it waits for the sync

Astro loads the collections in parallel. Once `astro-loader-strava` has started a sync, the loaders wait for it to end before they read the store. Without a registered sync, they read `.strava` as it is, and they warn when several stores are registered. `astro-loader-strava` starts its sync when its first loader loads: declare its collections before these ones. The tiles are computed once per store, whatever the number of loaders.

### Entries

- `stravaActivityTilesLoader`: one entry per activity with a track, its id being the Strava id and its data `{id, tiles}`: the tiles the activity was the first to cover, not the ones it crosses that an earlier activity already covered.
- `stravaAthleteTilesLoader`: one entry, its id being the Strava id of the athlete (read from the store; without an athlete, the collection is empty and the loader warns). Its data are your coverage over the whole history and month by month: `{parts, maxRow, maxColumn, monthly}`: four disjoint `parts` (the largest fully covered square, the max cluster, the other clusters, the rest, each with its tiles and outline), the longest `maxRow` and `maxColumn`, and a `monthly` entry for each month.
- `stravaRouteTilesLoader`: one entry per route, its id being the Strava id and its data `{id, all, new}`: every tile the route crosses, and the ones no activity has covered yet, the tiles it would earn. It needs the `athlete.withRoutes` option of `astro-loader-strava`, without it the collection is empty. RideWithGPS routes are not tiled.
- `createStravaActivityTilesSchema()`, `createStravaAthleteTilesSchema()` and `createStravaRouteTilesSchema()` build the schemas. The loaders declare them by default.

The fields are described in the [data documentation](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/gatsby-strava-tiles/docs/data.md) of `gatsby-strava-tiles`.

## Helpers and images

This package re-exports nothing of `strava-tiles`. Import its helpers from there:

- `strava-tiles/map` and `strava-tiles/tiles` convert tiles to coordinates and outlines, they run in the browser too
- `strava-tiles/images` draws an activity as an image, with the optional `sharp` peer dependency, read the [images documentation](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/gatsby-strava-tiles/docs/images.md)

[badge-npm]: https://img.shields.io/npm/v/astro-loader-strava-tiles.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/astro-loader-strava-tiles.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=astro-loader-strava-tiles&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/astro-loader-strava-tiles
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/astro-loader-strava-tiles
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
