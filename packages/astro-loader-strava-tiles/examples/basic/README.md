# astro-loader-strava-tiles basic example

A minimal Astro site on your Strava account: an index page that lists the largest square of the athlete, the new tiles of each activity of the month, and the tiles of each route.

The dev server and the preview run on http://localhost:8117 (`strictPort`: they fail instead of picking another port).

## Run it

Put the Strava variables in a `.env` file next to `package.json` (`npm run token` generates them, see the [token documentation](../../../strava-sync/docs/token.md)), then:

```shell
npm install
npm run dev
```

`npm run build` writes the site to `dist/`, and `npm run preview -- --port 8117` serves it.

The example installs the loaders and the packages they use as copies (`install-links=true` in `.npmrc`) rather than as symbolic links: Astro loads the content config through Vite, which would otherwise compile the loaders and their CommonJS dependencies instead of loading them as published packages.

## Files

- `src/content.config.ts`: the collections of `astro-loader-strava`, which sync Strava, and the three collections of tiles, which read what they sync
- `src/pages/index.astro`: the athlete, the activities and the routes with their tiles
