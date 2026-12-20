---
"gatsby-strava-tiles": major
---

Update to `strava-tiles` 2. The athlete tiles have a new shape: `parts` holds the four disjoint parts `maxSquare`, `maxCluster`, `otherClusters` and `rest`, each with its `tiles` and `outline` (`maxSquare` also has `size` and `border`, `maxCluster` has `size`, a tile count that includes the square). The `maxRow` and `maxColumn` sit next to `parts`, each with `tiles`, `size` and `border`. Each `monthly` entry has the same `parts`, `maxRow` and `maxColumn`, plus `new` and `gains` (`maxSquare`, `allClusters` and `maxCluster`). The old flat fields (`squareSize`, `squareBorder`, `rowSize`, `outlines`, `squareGain`, `clusterGain`...) are gone, and a map that draws the cluster must also draw `maxCluster`.

The entry point exports `getAllClusters` instead of `getCluster`, and `getMaxCluster`, which returns `{size, tiles}`.
