<div align="center">
  <h1>next-strava-tiles</h1>
  <br/>
  <p>
    <img src="./logo.svg" alt="next-strava-tiles" height="100px">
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

`next-strava-tiles` is a [Next.js](https://nextjs.org/) integration that computes the map tiles covered by your [Strava](https://www.strava.com/) activities, like the explorer maps do. It computes them when `next dev` or `next build` starts, and gives your App Router pages functions to read them.

It is an adapter over [strava-tiles](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-tiles), which does the work, for the activities and routes that [next-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/next-strava) syncs. It does the same as [gatsby-strava-tiles](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/gatsby-strava-tiles). All the `x`/`y` pairs are [slippy map](https://wiki.openstreetmap.org/wiki/Slippy_map_tilenames) tile coordinates at zoom level 14.

## Installation

```shell
npm install next-strava next-strava-tiles
```

Next.js 14 or later is required, along with Node 22.12 or later. [next-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/next-strava) needs 3 Strava variables in your `.env` file, read its documentation to generate them.

## Usage

Wrap your Next.js config with `withStrava`, then with `withStravaTiles`. The order matters: `withStrava` must be inside, since the tiles are computed from what it syncs.

```js
// next.config.mjs
import {withStrava} from "next-strava"
import {withStravaTiles} from "next-strava-tiles"

export default withStravaTiles(
  withStrava(
    {/* your Next.js config */},
    {
      stravaClientId: process.env.STRAVA_CLIENT_ID,
      stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
      stravaToken: process.env.STRAVA_TOKEN,
      athlete: {withRoutes: true},
    }
  )
)
```

Read the tiles from your pages, with the functions of `next-strava-tiles/tiles`:

```jsx
// app/activities/[id]/page.jsx
import {getActivityTiles} from "next-strava-tiles/tiles"

export default async function Page({params}) {
  const tiles = await getActivityTiles((await params).id)

  return <p>{tiles?.length ?? 0} new tiles</p>
}
```

Add the folder of the tiles to your `.gitignore`, it is rebuilt at every build:

```gitignore
.strava-tiles
```

## API

### `withStravaTiles(nextConfig, options)`

Returns a Next.js config function. `nextConfig` is the config returned by `withStrava`, an object or a config function. It throws an error when `withStrava` is not inside, as `gatsby-strava-tiles` does when `gatsby-source-strava` is not before it.

| Option          | Required | Type    | Default                 | Example               |
| --------------- | -------- | ------- | ----------------------- | --------------------- |
| `storeDir`      | `false`  | String  | `".strava-tiles"`       | `"data/tiles"`        |
| `routes.strava` | `false`  | Boolean | `true`                  | `false`               |
| `logger`        | `false`  | Object  | `console` with a prefix | `{info, warn, error}` |

`storeDir` is relative to the root of your project, it receives a `tiles.json` file. `routes.strava` adds the tiles of the routes `withStrava` syncs with its `athlete.withRoutes` option. Unlike `gatsby-strava-tiles`, there is no `routes.rideWithGps` option: no RideWithGPS source exists for Next.js.

### `getActivityTiles(activityId, paths?)`

Returns the tiles an activity was the first to cover, `[{x, y}]`, not the ones it crosses that an earlier activity already covered. It returns `null` for an activity without a track.

### `getAthleteTiles(paths?)`

Returns your coverage over the whole history and month by month: four disjoint `parts` (the largest fully covered square, the max cluster, the other clusters, the rest, each with its tiles and outline), the longest `maxRow` and `maxColumn`, and a `monthly` entry for each month. It returns `null` before the first computation.

### `getRouteTiles(routeId, paths?)`

Returns `{all, new}` for a route: every tile it crosses, and the ones no activity has covered yet, the tiles it would earn. It returns `null` for an unknown route.

The fields are described in the [data documentation](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/gatsby-strava-tiles/docs/data.md) of `gatsby-strava-tiles`. All the functions read the `storeDir` set in `withStravaTiles`. Pass `{storeDir}` as `paths` when they run somewhere the config was not loaded.

## Helpers and images

This package re-exports nothing of `strava-tiles`. Import its helpers from there:

- `strava-tiles/map` and `strava-tiles/tiles` convert tiles to coordinates and outlines, they run in the browser too
- `strava-tiles/images` draws an activity as an image, with the optional `sharp` peer dependency, read the [images documentation](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/gatsby-strava-tiles/docs/images.md)

## How it works

- **When it runs**: once when `next dev` or `next build` starts, after the sync of `withStrava` and before any page is rendered. Next.js loads the config again in its workers, the adapter computes only the first time. `next start` and the other commands read the tiles of the last build.
- **Result**: the pages read the `tiles.json` file of `storeDir`. Without a first build, the functions return `null`.

## Examples

[`examples/basic`](./examples/basic) is a minimal App Router site.

[badge-npm]: https://img.shields.io/npm/v/next-strava-tiles.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/next-strava-tiles.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=next-strava-tiles&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/next-strava-tiles
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/next-strava-tiles
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
