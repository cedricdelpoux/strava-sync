# astro-loader-strava-match basic example

A minimal Astro site on your Strava account: an index page that lists each activity of the month with its number of matched stretches.

The dev server and the preview run on http://localhost:8121 (`strictPort`: they fail instead of picking another port).

## Run it

Put the Strava variables in a `.env` file next to `package.json` (`npm run token` generates them, see the [token documentation](../../../strava-sync/docs/token.md)), then:

```shell
npm install
npm run dev
```

`npm run build` writes the site to `dist/`, and `npm run preview -- --port 8121` serves it.

The example installs the loaders and `strava-sync` as copies (`install-links=true` in `.npmrc`) rather than as symbolic links: Astro loads the content config through Vite, which would otherwise compile the loaders and their CommonJS dependencies instead of loading them as published packages.

## Files

- `src/content.config.ts`: the `activities` collection, which syncs Strava, and the `matches` collection, which reads what it syncs
- `src/pages/index.astro`: the activities and their match
