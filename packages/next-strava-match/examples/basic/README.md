# next-strava-match basic example

A minimal Next.js App Router site on your Strava account: an index page that lists each activity with its number of matched stretches and their kinds.

The server runs on http://localhost:8120 (`next dev -p 8120` and `next start -p 8120`): Next.js fails when the port is taken instead of using another one.

```shell
cd packages/next-strava-match/examples/basic
npm install
npm run token                # or copy a .env with the 3 Strava variables
npm run dev                  # http://localhost:8120
npm run build && npm start   # static build, served on http://localhost:8120
```

`next.config.mjs` loads `next-strava` and `next-strava-match` by path, and sets `turbopack.root` because they are linked from the monorepo. A site that installs them from npm does not need it.
