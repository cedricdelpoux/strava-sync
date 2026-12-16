<div align="center">
  <h1>next-strava-declutter</h1>
  <br/>
  <p>
    <img src="./logo.svg" alt="next-strava-declutter" height="100px">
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

`next-strava-declutter` is a [Next.js](https://nextjs.org/) integration that draws each road of your [Strava](https://www.strava.com/) activities only once on a map. It declutters your activities when `next dev` or `next build` starts, and gives your App Router pages functions to read the result.

Drawing every track of a long Strava history gives a map of blobs. It cuts the parts of a track following a road already drawn, so that zoomed in every street you went through is drawn once, and zoomed out the lines stay as fine and as far apart everywhere, however many times you went through a place.

It is an adapter over [strava-declutter](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-declutter), which does the work, for the activities that [next-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/next-strava) syncs. It does the same as [gatsby-strava-declutter](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/gatsby-strava-declutter), with the same options. How the map is drawn is up to you.

## Installation

```shell
npm install next-strava next-strava-declutter
```

Next.js 14 or later is required, along with Node 22.12 or later. [next-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/next-strava) needs 3 Strava variables in your `.env` file, read its documentation to generate them.

## Usage

Wrap your Next.js config with `withStrava`, then with `withStravaDeclutter`. The order matters: `withStrava` must be inside, since the declutter reads what it syncs.

```js
// next.config.mjs
import {withStrava} from "next-strava"
import {withStravaDeclutter} from "next-strava-declutter"

export default withStravaDeclutter(
  withStrava(
    {/* your Next.js config */},
    {
      stravaClientId: process.env.STRAVA_CLIENT_ID,
      stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
      stravaToken: process.env.STRAVA_TOKEN,
    }
  ),
  {minZoom: 6, maxZoom: 12}
)
```

Read the declutter from your pages, with the functions of `next-strava-declutter/declutter`:

```jsx
// app/activities/[id]/page.jsx
import {getActivity} from "next-strava/activities"
import {getDeclutter} from "next-strava-declutter/declutter"

export default async function Page({params}) {
  const {id} = await params
  const [activity, declutter] = await Promise.all([
    getActivity(id),
    getDeclutter(id),
  ])

  // Draw `declutter.parts` instead of `activity.coordinates`
}
```

Add the store to your `.gitignore`, it is rebuilt from Strava:

```gitignore
.strava
.strava-declutter
```

## API

### `withStravaDeclutter(nextConfig, options)`

Returns a Next.js config function. `nextConfig` is the config returned by `withStrava`, an object or a config function. It throws an error when `withStrava` is not inside, as `gatsby-strava-declutter` does when `gatsby-source-strava` is not before it.

| Option             | Required | Type     | Default                 | Example                                            |
| ------------------ | -------- | -------- | ----------------------- | -------------------------------------------------- |
| `filter`           | `false`  | Function | every activity kept     | `(activity) => activity.visibility === "everyone"` |
| `minZoom`          | `false`  | Number   | `6`                     | `8`                                                |
| `maxZoom`          | `false`  | Number   | `12`                    | `14`                                               |
| `maxOverlapFactor` | `false`  | Number   | `4`                     | `0`                                                |
| `getCoordinates`   | `false`  | Function | the GPS                 | `(activity) => matchedLine(activity)`              |
| `storeDir`         | `false`  | String   | `".strava-declutter"`   | `"data/declutter"`                                 |
| `logger`           | `false`  | Object   | `console` with a prefix | `{info, warn, error}`                              |

`filter` receives the activity as `getActivity` of `next-strava` returns it. `storeDir` is relative to the root of your project, it keeps the result between builds: [read how](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-declutter/docs/declutter.md#store) a new activity declutters in less than a second.

### `getDeclutter(activityId, paths?)`

Returns the declutter of an activity, or `null` when it has none: no track, or left out by `filter`. It is `{hidden, reason, parts, stubs}`: whether the activity is drawn, the pieces of its track drawn at every zoom, and the pieces that depend on the zoom. Read the [declutter documentation](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-declutter/docs/declutter.md) for the full reference and how to draw it with Mapbox or MapLibre.

### `getDeclutters(paths?)`

Returns the declutter of every activity that has one, an object by activity id.

Both read the `storeDir` set in `withStravaDeclutter`. Pass `{storeDir}` as `paths` when they run somewhere the config was not loaded.

## How it works

- **When it runs**: once when `next dev` or `next build` starts, after the sync of `withStrava` and before any page is rendered. Next.js loads the config again in its workers, the adapter declutters only the first time. `next start` and the other commands read the result of the last build.
- **Result**: the pages read the `results.json` file of the declutter store. Without a first build, `getDeclutters` returns an empty object.

## Examples

[`examples/basic`](./examples/basic) is a minimal App Router site.

[badge-npm]: https://img.shields.io/npm/v/next-strava-declutter.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/next-strava-declutter.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=next-strava-declutter&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/next-strava-declutter
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/next-strava-declutter
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
