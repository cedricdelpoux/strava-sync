# next-strava basic example

A minimal Next.js App Router site on your Strava account: an index page that lists the athlete, the activities of the month and the routes, and `app/activities/[id]/page.jsx` that renders each activity.

The server runs on http://localhost:8112 (`next dev -p 8112` and `next start -p 8112`): Next.js fails when the port is taken instead of using another one.

```shell
cd packages/next-strava/examples/basic
npm install
npm run token                # or copy a .env with the 3 Strava variables
npm run dev                  # http://localhost:8112
npm run build && npm start   # static build, served on http://localhost:8112
```

`next.config.mjs` sets `turbopack.root` because the adapter is linked from the monorepo. A site that installs `next-strava` from npm does not need it.
