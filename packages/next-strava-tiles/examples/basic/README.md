# next-strava-tiles basic example

A minimal Next.js App Router site on your Strava account: an index page that lists the largest square of the athlete, the new tiles of each activity of the month, and the tiles of each route.

The server runs on http://localhost:8115 (`next dev -p 8115` and `next start -p 8115`): Next.js fails when the port is taken instead of using another one.

```shell
cd packages/next-strava-tiles/examples/basic
npm install
npm run token                # or copy a .env with the 3 Strava variables
npm run dev                  # http://localhost:8115
npm run build && npm start   # static build, served on http://localhost:8115
```

`next.config.mjs` loads `next-strava` and `next-strava-tiles` by path, and sets `turbopack.root` because they are linked from the monorepo. A site that installs them from npm does not need it.
