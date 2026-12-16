<div align="center">
  <h1>remark-strava</h1>
  <br/>
  <p>
    <img src="./logo.svg" alt="remark-strava" height="100px">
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

Remark plugin to embed [Strava](https://www.strava.com/) activities and routes by their URL. It works with any [unified](https://unifiedjs.com/) pipeline (Next.js, Astro, plain `remark`...), and powers [gatsby-remark-strava](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/gatsby-remark-strava).

It works in two modes, chosen by its options:

- **Embed mode**, the default, shows the official [Strava embed](https://support.strava.com/hc/en-us/articles/216919437-Sharing-Your-Activities-and-Routes-With-a-Strava-Embed). It needs no token and makes no request.
- **Render mode**, when you give a `render` function, builds your own markup from the activity. The activity comes from the store of [strava-sync](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-sync), and is fetched from Strava only when it is missing.

> Requires Node 22.12 or later. The package is ESM only.

## Usage

1. Download `remark-strava` from the NPM registry:

```shell
npm install remark-strava
```

2. Add a link to your content, alone in its paragraph:

```md
[strava activity 9954205531 embed](https://www.strava.com/activities/9954205531)

[strava route 3520799925899722098 embed](https://www.strava.com/routes/3520799925899722098)
```

The link text must contain "embed" (whatever the case), so that a plain link to an activity stays a link. The URL is `https://www.strava.com/activities/<id>` or `https://www.strava.com/routes/<id>`, with an optional trailing slash or query.

3. Use the plugin in your pipeline. It replaces the paragraph with an HTML node, that `remark-rehype` only keeps with `allowDangerousHtml`, and `rehype-raw` turns into elements:

```js
import rehypeRaw from "rehype-raw"
import rehypeStringify from "rehype-stringify"
import remarkParse from "remark-parse"
import remarkRehype from "remark-rehype"
import remarkStrava from "remark-strava"
import {unified} from "unified"

const file = await unified()
  .use(remarkParse)
  .use(remarkStrava)
  .use(remarkRehype, {allowDangerousHtml: true})
  .use(rehypeRaw)
  .use(rehypeStringify)
  .process(markdown)
```

4. Load the embed script in the browser, see [Embed mode](#embed-mode).

## Embed mode

The link becomes the placeholder of the official embed:

```html
<div
  class="strava-embed-placeholder"
  data-embed-type="activity"
  data-embed-id="9954205531"
></div>
```

The script of Strava replaces each placeholder with an iframe. `remark-strava/embed` loads it for you on the pages that have a placeholder, and is safe to call on every client side navigation:

```js
import {loadStravaEmbeds} from "remark-strava/embed"

// once the page is displayed, and after each client side navigation
loadStravaEmbeds()
```

Strava only shows what is public:

- an activity needs its own visibility set to Everyone, and the profile of its athlete too (Settings > Privacy Controls > Profile Page: Everyone). With a private profile, every activity embed shows "This content is unavailable", even for a public activity,
- a route needs to be public. It does not depend on the profile.

Segments are not supported.

## Render mode

Give a `render` function that receives the activity and returns the markup. Routes keep the official embed.

```js
unified()
  .use(remarkParse)
  .use(remarkStrava, {
    storeDir: ".strava",
    stravaClientId: process.env.STRAVA_CLIENT_ID,
    stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
    stravaToken: process.env.STRAVA_TOKEN,
    render: (activity) =>
      `<p class="activity">${activity.name}, ${activity.distance} m</p>`,
  })
```

- `render` always receives a detailed activity, the shape of `GET /activities/{id}` (`calories`, `photos.primary.urls`...). The activity is read from the `storeDir` folder first, so an activity already stored with its details (`resource_state` 3) makes no request.
- The API is called, with `strava-sync`, for an activity that is missing from the store or that the store only holds as a summary of the list (`resource_state` 2). It needs `stravaClientId`, `stravaClientSecret` and `stravaToken`. Up to 4 requests run at once, and the detailed activity is written to the `storeDir` folder, so the next build reads it from there and makes no request. The `cache` only avoids fetching it twice during a build.
- Without the token options, a summary of the store is passed to `render` as it is, with one warning, and a missing activity stays a link.
- When `gatsby-source-strava` stores the list of photos, `photos` is that list and the summary is under `photos_summary`. `render` gets the shape of the API, with the summary back under `photos`.
- Generate the token with `npx strava-sync token`, see the [strava-sync](https://github.com/cedricdelpoux/strava-sync/tree/main/packages/strava-sync) documentation.

## Usage with MDX

Set `output: "mdx"` to emit `mdxJsxFlowElement` nodes instead of HTML ones, in both modes, for an MDX pipeline (`@mdx-js/mdx`, Next.js, Astro...). The plugin goes before the MDX compilation, as a remark plugin.

With `output: "mdx"`, the markup returned by `render` must be a single JSX element, so use `className` instead of `class` and an object for `style`. Every tag goes through the components of your MDX setup, so a custom tag such as `<strava>` can be mapped to a React component. A capitalized tag must be provided there, otherwise MDX throws.

```js
import {compile} from "@mdx-js/mdx"
import remarkStrava from "remark-strava"

await compile(source, {
  remarkPlugins: [
    [
      remarkStrava,
      {
        output: "mdx",
        render: ({id, name}) => `<strava id="${id}" name="${name}" />`,
      },
    ],
  ],
})
```

## Transforming a tree

`transformStravaLinks(tree, options)` does the same on an mdast tree, in place, for the tools that run their own pipeline.

## Options

| Option               | Default     | Description                                                                               |
| -------------------- | ----------- | ----------------------------------------------------------------------------------------- |
| `render`             |             | Function receiving the activity and returning the markup. It switches to render mode      |
| `output`             | `"html"`    | `"html"` for HTML nodes, `"mdx"` for `mdxJsxFlowElement` nodes (MDX v2+)                  |
| `storeDir`           | `".strava"` | Store folder, relative to the working directory unless absolute                           |
| `stravaClientId`     |             | Strava application client ID, to fetch an activity missing from the store                 |
| `stravaClientSecret` |             | Strava application client secret                                                          |
| `stravaToken`        |             | Strava token, as generated by `strava-sync token`                                         |
| `cache`              | in memory   | Object with async `get(key)` and `set(key, value)`, where the fetched activities are kept |
| `logger`             | silent      | Object with `info`, `warn` and `error`, `consoleLogger` is exported for a quick start     |
| `debug`              | `false`     | Logs every embed that succeeds, with `logger.info`                                        |

A link that cannot be turned into an embed, because of a failing `render` or a missing activity, stays a link and logs a warning.

## Examples

[`examples/basic`](./examples/basic) is an Astro site with both modes: the embed mode on the Markdown pages, and the render mode on an `.astro` page that runs its own unified pipeline (Astro takes a single remark config).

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

[badge-npm]: https://img.shields.io/npm/v/remark-strava.svg?style=flat-square
[badge-downloads]: https://img.shields.io/npm/dt/remark-strava.svg?style=flat-square
[badge-build]: https://img.shields.io/github/actions/workflow/status/cedricdelpoux/strava-sync/ci.yml?branch=main&style=flat-square
[badge-coverage]: https://img.shields.io/codecov/c/github/cedricdelpoux/strava-sync/main.svg?flag=remark-strava&style=flat-square
[badge-prs]: https://img.shields.io/badge/PRs-welcome-brightgreen.svg?style=flat-square
[badge-licence]: https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square
[badge-sponsor]: https://img.shields.io/badge/sponsor-%E2%99%A5-ea4aaa.svg?style=flat-square
[npm]: https://www.npmjs.com/package/remark-strava
[actions]: https://github.com/cedricdelpoux/strava-sync/actions/workflows/ci.yml
[codecov]: https://app.codecov.io/gh/cedricdelpoux/strava-sync/tree/main/packages/remark-strava
[contributing]: https://github.com/cedricdelpoux/strava-sync/blob/main/CONTRIBUTING.md
[licence]: https://github.com/cedricdelpoux/strava-sync/blob/main/LICENCE.md
[sponsor]: #support-this-project
