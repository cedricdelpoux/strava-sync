# Changelog

## 1.3.1

### Patch Changes

- 64fc4a0: Build the `coordinates` of an activity from its polyline only, never from its streams. The streams stay available for the packages that need the full track.

## 1.3.0

### Minor Changes

- e8e7ce5: Store the streams of an activity apart, in `streams/<type>/<id>.json`, and compute `coordinates` when reading instead of storing them. `createFileStore` takes a `streams` option to load only some stream types, and the new `migrate` command moves a store written by an earlier version to this layout. The old layout is still read.

## 1.2.0

### Minor Changes

- 956c32c: Fetch photos from every source, only for the activities that have some. `--reconcile --photos` fetches them again only when they lack the size asked for, and `--photos` on the command line now counts for `--reconcile`.
- 9ee373f: Add a `status` command that counts what a store holds, and lists the activities lacking streams or photos with `--missing`.
- 1df652c: Add a `--wait` flag to wait for the next quarter hour on the short rate limit, without a config file.

## 1.1.0

### Minor Changes

- 6a2b597: Export `syncStrava` and the normalizers.

## 1.0.1

### Patch Changes

- Describe the package as a local cache of your Strava activities and routes.

## 1.0.0

### Major Changes

- Mark the package as stable with a 1.0.0 release. The API does not change.

## 0.1.1

### Patch Changes

- d07c4d9: The OAuth helpers are now exported from the main entry. `getAuthorizationUrl` builds the Strava authorization page, `exchangeCode` trades the returned code for a token, and `generateToken` runs the whole flow from the terminal, with the same behaviour as `npx strava-sync token`. They are typed, so you can build your own sign-in flow without copying the command.

## 0.1.0

The Strava logic of [gatsby-source-strava](https://github.com/cedricdelpoux/gatsby-source-strava) v4, as a library of its own.

- `createClient` with token refresh, retries and rate limit handling
- `syncActivities`, `reconcileActivities`, `fetchActivity` and `syncRoutes`
- A file store with the layout of the Gatsby plugin
- `verifyChallenge` and `handleEvent` for webhooks
- The `strava-sync` command line: `token`, `activities`, `activity` and `routes`
