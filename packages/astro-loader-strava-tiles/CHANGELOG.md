# astro-loader-strava-tiles

## 2.0.0

### Major Changes

- 7e0fe3e: Update to `strava-tiles` 2. The athlete tiles have a new shape: `parts` holds the four disjoint parts `maxSquare`, `maxCluster`, `otherClusters` and `rest`, each with its `tiles` and `outline` (`maxSquare` also has `size` and `border`, `maxCluster` has `size`, a tile count that includes the square). The `maxRow` and `maxColumn` sit next to `parts`, each with `tiles`, `size` and `border`. Each `monthly` entry has the same `parts`, `maxRow` and `maxColumn`, plus `new` and `gains` (`maxSquare`, `allClusters` and `maxCluster`). The old flat fields (`squareSize`, `squareBorder`, `rowSize`, `outlines`, `squareGain`, `clusterGain`...) are gone, and a map that draws the cluster must also draw `maxCluster`.

### Patch Changes

- Updated dependencies [45f28d9]
  - strava-tiles@2.0.0

## 1.0.1

### Patch Changes

- d2d4ba0: Load only the streams that the adapter reads from the store, which makes reading a large store faster.
- Updated dependencies [e8e7ce5]
  - strava-sync@1.3.0

## 1.0.0

### Major Changes

- Mark the package as stable with a 1.0.0 release. The API does not change.

## 0.1.0

### Minor Changes

- 6b6957d: Add `astro-loader-strava-tiles`, Astro content loaders for the map tiles covered by your Strava activities, with a collection for the activities, one for the routes and one for the athlete.

### Patch Changes

- Updated dependencies [6a2b597]
  - strava-sync@1.1.0
