<div align="center">
  <h1>astro-loader-strava</h1>
  <br/>
  <p>
    <img src="./logo.svg" alt="astro-loader-strava" height="100px">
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

`astro-loader-strava` is an [Astro](https://astro.build/) [content loader](https://docs.astro.build/en/reference/content-loader-reference/) that uses [Strava](https://www.strava.com/) as a data source. It syncs your athlete, activities and routes with [strava-sync](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-sync) and stores them in content collections.

It does the same as [gatsby-source-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/gatsby-source-strava), with the same options.

## Features

- One loader per collection: the activities, the routes and the athlete
- One sync for the three collections, whatever their number
- Entries validated by a Zod schema
- Incremental syncs: your history is fetched once, a build only fetches the new activities

## Installation

Requires **Node 22.12 or later** and **Astro 5 or later**.

```shell
npm install astro-loader-strava
```

The loaders need 3 variables (`STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET` and `STRAVA_TOKEN`) in the environment of the build. Astro does not put the `.env` file in `process.env`: load it in `astro.config.mjs` with `process.loadEnvFile()`. Generate them with `npx strava-sync token`, see the [token documentation](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-sync/docs/token.md).

## Usage

Add the loaders to your collections in `src/content.config.ts`.

```ts
import {defineCollection} from "astro:content"
import {
  stravaActivitiesLoader,
  stravaAthleteLoader,
  stravaRoutesLoader,
} from "astro-loader-strava"

const options = {
  stravaClientId: process.env.STRAVA_CLIENT_ID,
  stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
  stravaToken: process.env.STRAVA_TOKEN,
}

export const collections = {
  activities: defineCollection({loader: stravaActivitiesLoader(options)}),
  routes: defineCollection({loader: stravaRoutesLoader(options)}),
  athlete: defineCollection({loader: stravaAthleteLoader(options)}),
}
```

Then use the collections like any other.

```astro
---
import {getCollection} from "astro:content"

const activities = await getCollection("activities")
---

<ul>
  {activities.map(({data}) => <li>{data.name}</li>)}
</ul>
```

The [`examples/basic`](./examples/basic) site lists the activities and renders a page for each of them.

### Options

The three loaders take the options of [gatsby-source-strava](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/gatsby-source-strava/docs/options.md), with the same names: `stravaClientId`, `stravaClientSecret`, `stravaToken`, `storeDir`, `activities` (`withStreams`, `withPhotos`, `withLaps`, `after`, `before`, `extend`...), `athlete` (`withKoms`, `withStats`, `withZones`, `withRoutes`, `withRouteStreams`, `extend`), `waitOnRateLimit`, `stopOnRateLimit` and `debug`.

`storeDir` is relative to the root of the Astro site, `.strava` by default. Add it to your `.gitignore`, it is rebuilt from Strava.

The sync runs once per `storeDir`, with the options of the first loader that starts: share the same options between the loaders, like in the example above. Without `athlete.withRoutes`, the routes collection is empty.

### Entries

- The `id` of an entry is the Strava id, as a string. The athlete collection has a single entry.
- The `data` of an activity are the fields Strava sends, with a `coordinates` list of `[lng, lat]` ready for a map, and what the `extend` option adds. The routes have the same `coordinates`, built from their full track with the `withRouteStreams` option.
- With `athlete.withRoutes`, `data.routes` of the athlete holds the ids of the routes.
- `createStravaActivitySchema()`, `createStravaRouteSchema()` and `createStravaAthleteSchema()` build the schemas. The loaders declare them by default, the fields they do not list are kept as they are.

### Rate limits

Strava allows 100 requests every 15 minutes and 1000 a day. Read the [rate limits documentation](https://github.com/cedricdelpoux/strava-sync/blob/main/packages/strava-sync/docs/rate-limits.md) before enabling the options that fetch more of every activity.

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

[badge-npm]: https://img.shields.io/npm/v/astro-loader-strava.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/astro-loader-strava.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=astro-loader-strava&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/astro-loader-strava
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/astro-loader-strava
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
