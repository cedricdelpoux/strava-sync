# Changelog

## 1.2.1

### Patch Changes

- 4a35863: Stop importing `strava-sync` from the tile helpers, which pulled Node modules into the browser bundle of `strava-tiles/tiles`.

## 1.2.0

### Minor Changes

- 93ce18f: Compute the tiles of an activity from its full `latlng` stream when it is loaded, and from its `coordinates` otherwise. The tiles stay exact without a list of precise activities.

### Patch Changes

- Updated dependencies [64fc4a0]
  - strava-sync@1.3.1

## 1.1.0

### Minor Changes

- a54c1be: The monthly timeline of the athlete tiles has two new fields in `parts`, `squareGain` and `clusterGain`: the tiles the max square and the cluster gained that month. `getActivityImages` also returns the `squareGain` of each image, and `renderActivityImage` hatches it with the new `hatchedSquare` option, styled by the `square`, `squareStripeWidth`, `squareStripeGap` and `squareOpacity` keys. The closed in tiles are now hatched too (`clusterStripeWidth`, `clusterStripeGap`, `clusterOpacity`), the `clustered` colour defaults to a dark green, and the count badges are larger with a square icon drawn like their layer. `getGains(before, after)` is exported.

## 1.0.0

### Major Changes

- Mark the package as stable with a 1.0.0 release. The API does not change.

### Patch Changes

- Updated dependencies
  - strava-sync@1.0.0

## 0.1.1

### Patch Changes

- 96b2c89: The command line now creates the folder of the output file when it does not exist. Running `npx strava-tiles --out public/tiles.json`, as the README shows, used to fail with `ENOENT` unless `public` was already there.
- Updated dependencies [d07c4d9]
  - strava-sync@0.1.1
