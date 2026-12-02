# astro-loader-strava basic example

A minimal Astro site on your Strava account: an index page that lists the athlete, the activities of the month and the routes, and `src/pages/activities/[id].astro` that renders each activity.

The dev server and the preview run on http://localhost:8113 (`strictPort`: they fail instead of picking another port).

## Run it

Put the Strava variables in a `.env` file next to `package.json` (`npm run token` generates them, see the [token documentation](../../../strava-sync/docs/token.md)), then:

```shell
npm install
npm run dev
```

`npm run build` writes the site to `dist/`, and `npm run preview -- --port 8113` serves it.

The example installs the loader as a copy (`install-links=true` in `.npmrc`) rather than as a symbolic link: Astro loads the content config through Vite, which would otherwise compile the loader and its CommonJS dependencies instead of loading them as a published package.

## Files

- `src/content.config.ts`: the three collections and their loaders
- `src/pages/index.astro`: the athlete, the activities and the routes
- `src/pages/activities/[id].astro`: one page per activity
