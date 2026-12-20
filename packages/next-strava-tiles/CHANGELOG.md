# next-strava-tiles

## 2.0.0

### Major Changes

- 5520d64: Update to `strava-tiles` 2. The athlete tiles have a new shape: `parts` holds the four disjoint parts `maxSquare`, `maxCluster`, `otherClusters` and `rest`, each with its `tiles` and `outline` (`maxSquare` also has `size` and `border`, `maxCluster` has `size`, a tile count that includes the square). The `maxRow` and `maxColumn` sit next to `parts`, each with `tiles`, `size` and `border`. Each `monthly` entry has the same `parts`, `maxRow` and `maxColumn`, plus `new` and `gains` (`maxSquare`, `allClusters` and `maxCluster`). The old flat fields (`squareSize`, `squareBorder`, `rowSize`, `outlines`, `squareGain`, `clusterGain`...) are gone, and a map that draws the cluster must also draw `maxCluster`.

### Patch Changes

- Updated dependencies [45f28d9]
  - strava-tiles@2.0.0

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
