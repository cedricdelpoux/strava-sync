# Changelog

## 2.0.0

### Major Changes

- 45f28d9: Add the max cluster, the largest connected group of cluster tiles, as Statshunters defines it, and make the API consistent around it.
  
  The athlete tiles have a new shape. `parts` holds four disjoint parts that together cover every covered tile: `maxSquare`, `maxCluster`, `otherClusters` and `rest`, as on Statshunters. `otherClusters` holds the clusters other than the max cluster. Each one is an object with its `tiles` and its `outline` (`maxSquare` also has `size` and `border`, `maxCluster` has `size`). The `maxRow` and `maxColumn` are no longer in `parts`: they sit next to it, each with `tiles`, `size` and `border`, because they are drawn over the parts. `maxSquare.size` is the side of the square, while `maxCluster.size` counts every tile of the max cluster, the square included, like Statshunters, even though `maxCluster.tiles` leaves the square out. Every old flat field (`squareSize`, `squareBorder`, `rowSize`, `rowBorder`, `maxClusterSize`, `outlines`...) is gone.
  
  Each `monthly` entry has the same `parts`, `maxRow` and `maxColumn`, plus `new` (the tiles first covered during the month, with their `outline`) and `gains`, with the `maxSquare`, `allClusters` and `maxCluster` tiles gained during the month. `gains.allClusters` counts every cluster tile, the square and the max cluster included. The old `squareGain`, `clusterGain` and `maxClusterGain` fields are replaced by `gains`.
  
  `getCluster` is renamed `getAllClusters`. `getMaxCluster` now returns `{size, tiles}`, the whole max cluster with the square included, like `getMaxSquare`, `getMaxRow` and `getMaxColumn`. `getGains(before, after)` returns `{maxSquare, allClusters, maxCluster}`, the tiles gained by each shape. `getRouteTiles(route, coveredTiles)` takes the array of the covered tiles, like `getActivityTiles`, instead of a predicate.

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
