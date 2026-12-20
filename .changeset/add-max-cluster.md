---
"strava-tiles": major
---

Add the max cluster, the largest connected group of cluster tiles, as Statshunters defines it, and make the API consistent around it.

The athlete tiles have a new shape. `parts` holds four disjoint parts that together cover every covered tile: `maxSquare`, `maxCluster`, `otherClusters` and `rest`, as on Statshunters. `otherClusters` holds the clusters other than the max cluster. Each one is an object with its `tiles` and its `outline` (`maxSquare` also has `size` and `border`, `maxCluster` has `size`). The `maxRow` and `maxColumn` are no longer in `parts`: they sit next to it, each with `tiles`, `size` and `border`, because they are drawn over the parts. `maxSquare.size` is the side of the square, while `maxCluster.size` counts every tile of the max cluster, the square included, like Statshunters, even though `maxCluster.tiles` leaves the square out. Every old flat field (`squareSize`, `squareBorder`, `rowSize`, `rowBorder`, `maxClusterSize`, `outlines`...) is gone.

Each `monthly` entry has the same `parts`, `maxRow` and `maxColumn`, plus `new` (the tiles first covered during the month, with their `outline`) and `gains`, with the `maxSquare`, `allClusters` and `maxCluster` tiles gained during the month. `gains.allClusters` counts every cluster tile, the square and the max cluster included. The old `squareGain`, `clusterGain` and `maxClusterGain` fields are replaced by `gains`.

`getCluster` is renamed `getAllClusters`. `getMaxCluster` now returns `{size, tiles}`, the whole max cluster with the square included, like `getMaxSquare`, `getMaxRow` and `getMaxColumn`. `getGains(before, after)` returns `{maxSquare, allClusters, maxCluster}`, the tiles gained by each shape. `getRouteTiles(route, coveredTiles)` takes the array of the covered tiles, like `getActivityTiles`, instead of a predicate.
