<div align="center">
  <h1>next-strava</h1>
  <br/>
  <p>
    <img src="./logo.svg" alt="next-strava" height="100px">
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

`next-strava` is a [Next.js](https://nextjs.org/) integration to use [Strava](https://www.strava.com/) as a data source. It syncs your athlete, activities and routes to a local store when `next dev` or `next build` starts, and gives your App Router pages functions to read them.

It is an adapter over [strava-sync](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-sync), which does the fetching, the rate limits and the [store](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-sync/docs/store.md). It does the same as [gatsby-source-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/gatsby-source-strava), with the same options. How the activities are displayed is up to you.

## Installation

```shell
npm install next-strava
```

Next.js 14 or later is required, along with Node 22.12 or later.

## Token generation

The sync needs 3 variables, in a `.env` file that Next.js loads. Run the following command at the root of your project to generate them, the [token documentation](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-sync/docs/token.md) gives the details:

```shell
npx strava-sync token
```

Add `.env` to your `.gitignore`: it holds secrets.

## Usage

Wrap your Next.js config:

```js
// next.config.mjs
import {withStrava} from "next-strava"

export default withStrava(
  {/* your Next.js config */},
  {
    stravaClientId: process.env.STRAVA_CLIENT_ID,
    stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
    stravaToken: process.env.STRAVA_TOKEN,
  }
)
```

The first argument can be an object or a config function, like the one Next.js accepts. It is returned with `strava-sync` added to `serverExternalPackages`, which keeps the Strava client out of the bundle of your pages.

Read the activities from your pages, with the functions of `next-strava/activities`:

```jsx
// app/activities/[id]/page.jsx
import {notFound} from "next/navigation"
import {getActivities, getActivity} from "next-strava/activities"

export const dynamicParams = false

export const generateStaticParams = async () =>
  (await getActivities()).map(({id}) => ({id}))

export default async function Page({params}) {
  const activity = await getActivity((await params).id)

  if (!activity) {
    notFound()
  }

  return <h1>{activity.name}</h1>
}
```

Add the store to your `.gitignore`, it is rebuilt from Strava:

```gitignore
.strava
```

## API

### `withStrava(nextConfig, options)`

Returns a Next.js config function. It takes the options of [gatsby-source-strava](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/gatsby-source-strava/docs/options.md), with the same names: `stravaClientId`, `stravaClientSecret`, `stravaToken`, `storeDir`, `activities` (`withStreams`, `withPhotos`, `withLaps`, `after`, `before`...), `athlete` (`withKoms`, `withStats`, `withZones`, `withRoutes`, `withRouteStreams`), `waitOnRateLimit`, `stopOnRateLimit` and `debug`. The `extend` functions are not available: the pages read the store, add your own fields there.

One option is specific to this package:

| Option | Required | Type   | Default                 | Example               |
| ------ | -------- | ------ | ----------------------- | --------------------- |
| logger | `false`  | Object | `console` with a prefix | `{debug, info, warn}` |

`storeDir` is relative to the root of your project, `.strava` by default.

### `getActivities(paths?)`

Returns every synced activity, the newest first. The ids are strings, `coordinates` is a `[lng, lat]` list ready for a map when the activity has a track.

### `getActivity(id, paths?)`

Returns an activity, or `null`. The `id` is a string or a number.

### `getRoutes(paths?)`

Returns every synced route, with the same `coordinates`, built from their full track with the `withRouteStreams` option. It is empty without `withRoutes`, read the [routes documentation](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/gatsby-source-strava/docs/routes.md).

### `getRoute(id, paths?)`

Returns a route, or `null`.

### `getAthlete(paths?)`

Returns the synced athlete, or `null`.

All the functions read the `storeDir` set in `withStrava`. Pass `{storeDir}` as `paths` when they run somewhere the config was not loaded. `getActivities` and `getActivity` also take `{streams}`, the stream types to load on the activities (every type by default, `["latlng"]` for the latlng stream alone, `[]` for none): `coordinates` are always there.

## How it works

- **When the sync runs**: once when `next dev` or `next build` starts, before any page is rendered. Next.js loads the config again in its workers, the adapter runs the sync only the first time. `next start` and the other commands do not sync: the activities are read from the store.
- **Store**: your history is fetched once and kept in the `.strava` folder, so a build only fetches the activities recorded since the previous one. Keep it between CI builds. Read the [store documentation](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-sync/docs/store.md).
- **Rate limits**: Strava allows 100 requests every 15 minutes and 1000 a day. Read the [rate limits documentation](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-sync/docs/rate-limits.md) before enabling the options that fetch more of every activity.
- **Missing credentials**: the sync is skipped with a warning, and the pages read what the store holds.
- **`next dev`**: the store is synced when the server starts, an activity recorded afterwards is visible after a restart.
- **Turbopack and webpack**: the sync runs in the config, which both bundlers load the same way. The page code imports `next-strava/activities`, which only reads the store on the server.
- **Static output**: with `generateStaticParams`, every activity is prerendered at build time. No Strava credentials are needed at runtime.

## Examples

[`examples/basic`](./examples/basic) is a minimal App Router site.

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

[badge-npm]: https://img.shields.io/npm/v/next-strava.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/next-strava.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=next-strava&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/next-strava
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/next-strava
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
