# next-strava-tiles

## 1.0.2

### Patch Changes

- d2d4ba0: Load only the streams that the adapter reads from the store, which makes reading a large store faster.
- Updated dependencies [e8e7ce5]
  - strava-sync@1.3.0

## 1.0.1

### Patch Changes

- 68bbda2: Parallel calls of the readers now share one read of the file. The cache was filled after the file was read, so a page calling `getActivityTiles` or `getDeclutter` for every activity at once read and parsed the file again for each call, and a large store ran out of memory.

## 1.0.0

### Major Changes

- Mark the package as stable with a 1.0.0 release. The API does not change.

## 0.1.0

### Minor Changes

- 99bedeb: Add `next-strava-tiles`, a Next.js integration that computes the map tiles covered by your Strava activities, with `withStravaTiles` to compute them when `next dev` or `next build` starts and `getActivityTiles`, `getAthleteTiles` and `getRouteTiles` to read them from your App Router pages.

### Patch Changes

- Updated dependencies [6a2b597]
  - strava-sync@1.1.0
