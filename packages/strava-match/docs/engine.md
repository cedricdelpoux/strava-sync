# Engine

An engine is a package named `strava-match-<name>` that snaps a list of points
onto the road network. The core, `strava-match`, does everything else, so
every engine does the same few things and the contract does not depend on the
routing software. `strava-match-valhalla` and `strava-match-osrm` follow it.

## Exports

```js
export const createEngine = async ({dir, logger, ...options}) => engine
export const prepare = async ({pbf, bbox, dir, logger, ...options}) => {}
```

`...options` are the options of the engine itself, for instance `url` and
`python` for Valhalla. They are not part of the contract, each engine
documents its own. The command line passes them the flags it does not know, in
camelCase: `--url http://localhost:8002` is `{url: "http://localhost:8002"}`.

### `prepare({pbf, bbox, dir, logger, ...options})`

Builds the data of the engine in `dir`. `pbf` is a path or an array of paths,
`bbox` is `[minLng, minLat, maxLng, maxLat]` and optional. An engine calls
`prepareOsm({pbf, bbox, dir, logger})` of `strava-match` first, which writes
`ways.json` in `dir` and returns `{pbf}`, the filtered file without sidewalks,
then builds its own data from it. That is the only part that needs `osmium`.

### `createEngine({dir, logger, ...options})`

Returns an engine for the data that `prepare` built in `dir`, or a promise of
it:

```js
{
  dir, // the same folder: the core reads dir/ways.json there
  match({points, profile, noisy}), // see below
  close(), // frees what the engine holds, a process or a connection
}
```

`dir` has to be on the engine, because the core classifies each matched edge
with the `ways.json` that `prepareOsm` wrote in it, so the engine does not
have to know about the road types. The core reads it once per run.

### `match({points, profile, noisy})`

- `points` are the cleaned `[lng, lat]` points of the activity, in order.
- `profile` is `"bicycle"` for the rides and `"foot"` for everything else.
- `noisy` is optional. `true` says that these points are noisy, they stray
  from the roads, so the first match of this stretch did not hold. The core
  sends it only in the second pass (see [Match](match.md)), never in the
  first one. It describes the points and does not say how to search: each
  engine derives its own settings from it, for instance a wider search radius,
  and ignores it when it has nothing to change. `strava-match-valhalla` goes
  from 200 / 25 / 10 to 300 / 50 / 25 (turn penalty, search radius, GPS
  accuracy).

It resolves to:

```js
{
  edges: [{wayId, coordinates: [[lng, lat], ...]}, ...],
  points: [{matched: boolean}, ...],
}
```

- `edges` are the edges of the matched path, in order along the path. `wayId`
  is the OpenStreetMap way id, `coordinates` the `[lng, lat]` points of the
  edge. Two consecutive edges that are more than 0.5 m apart are a break of
  the path: the core replaces it with the GPS, like it does for unmatched
  points.
- `points` has one entry per input point, in the same order. `matched` is
  `false` for a point the engine could not match (the `unmatched` type of
  Valhalla), and `true` otherwise, an interpolated point included.

`match` rejects when the engine fails on an activity: the core logs the
error, counts it in `failedCount` and goes on with the next activity.

## Pure JavaScript at match time

`match` only calls the engine, so it needs nothing from the machine but what
the engine brings. Only `prepare` needs `osmium`, through `prepareOsm`.
