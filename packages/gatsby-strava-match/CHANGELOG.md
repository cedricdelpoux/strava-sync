# gatsby-strava-match

## 1.0.2

### Patch Changes

- 1c5968b: The cache of the matches is now shared between the command line and the Gatsby plugin. The ids of the activities are numbers in a strava-sync store and strings in Gatsby nodes, so the plugin never found the results the command line had written and matched every activity again. The activities that cannot be matched are also expected, since they keep their GPS: they are now reported as a single warning listing the first ids, and the detail of each one is only logged at the verbose level in Gatsby.
- Updated dependencies [1c5968b]
  - strava-match@1.1.1

## 1.0.1

### Patch Changes

- ae78a7d: Add `strava-match-osrm` as an optional peer dependency, for `engine: "osrm"`.

## 1.0.0

### Major Changes

- 0b0000a: The first release of `gatsby-strava-match`, the Gatsby adapter of `strava-match`. It snaps the `StravaActivity` nodes of `gatsby-source-strava` onto the roads and paths they really used, through the engine you install (`strava-match-valhalla`), and creates one `StravaMatch` node per activity.

### Patch Changes

- Updated dependencies [0b0000a]
- Updated dependencies [0b0000a]
  - strava-match-valhalla@1.0.0
  - strava-match@1.0.0
