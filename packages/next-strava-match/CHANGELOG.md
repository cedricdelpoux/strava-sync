# next-strava-match

## 1.0.2

### Patch Changes

- d2d4ba0: Load only the streams that the adapter reads from the store, which makes reading a large store faster.
- Updated dependencies [e8e7ce5]
  - strava-sync@1.3.0

## 1.0.1

### Patch Changes

- 4545ac1: The detail of each activity that cannot be matched is now printed when the `DEBUG` environment variable is set. Without it, these activities are only reported as a single warning.
- Updated dependencies [1c5968b]
  - strava-match@1.1.1

## 1.0.0

### Major Changes

- Add the Next.js adapter of `strava-match`: `withStravaMatch` snaps the synced activities onto the network when `next dev` or `next build` starts, and `next-strava-match/match` reads the result.

### Patch Changes

- Updated dependencies
  - strava-match@1.1.0
