# astro-loader-strava-match

## 1.0.1

### Patch Changes

- d2d4ba0: Load only the streams that the adapter reads from the store, which makes reading a large store faster.
- Updated dependencies [e8e7ce5]
  - strava-sync@1.3.0

## 1.0.0

### Major Changes

- Add the Astro adapter of `strava-match`: `stravaMatchLoader` stores one entry per activity with its snapped GeoJSON, after the sync of `astro-loader-strava`.

### Patch Changes

- Updated dependencies
  - strava-match@1.1.0
