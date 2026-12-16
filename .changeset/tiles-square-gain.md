---
"strava-tiles": minor
---

The monthly timeline of the athlete tiles has two new fields in `parts`, `squareGain` and `clusterGain`: the tiles the max square and the cluster gained that month. `getActivityImages` also returns the `squareGain` of each image, and `renderActivityImage` hatches it with the new `hatchedSquare` option, styled by the `square`, `squareStripeWidth`, `squareStripeGap` and `squareOpacity` keys. The closed in tiles are now hatched too (`clusterStripeWidth`, `clusterStripeGap`, `clusterOpacity`), the `clustered` colour defaults to a dark green, and the count badges are larger with a square icon drawn like their layer. `getGains(before, after)` is exported.
