# next-strava-declutter basic example

A minimal Next.js App Router site on your Strava account: an index page that lists each activity with its declutter, hidden with its reason, or its number of parts and stubs.

The server runs on http://localhost:8114 (`next dev -p 8114` and `next start -p 8114`): Next.js fails when the port is taken instead of using another one.

```shell
cd packages/next-strava-declutter/examples/basic
npm install
npm run token                # or copy a .env with the 3 Strava variables
npm run dev                  # http://localhost:8114
npm run build && npm start   # static build, served on http://localhost:8114
```

`next.config.mjs` loads `next-strava` and `next-strava-declutter` by path, and sets `turbopack.root` because they are linked from the monorepo. A site that installs them from npm does not need it.
