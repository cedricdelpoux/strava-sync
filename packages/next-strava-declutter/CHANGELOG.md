# next-strava-declutter

## 1.2.1

### Patch Changes

- d2d4ba0: Load only the streams that the adapter reads from the store, which makes reading a large store faster.
- Updated dependencies [e8e7ce5]
  - strava-sync@1.3.0

## 1.2.0

### Minor Changes

- a72ca74: The adapters now pass the new `getCoordinates` option of `strava-declutter` through, so a site can declutter another line than the GPS, such as a map-matched one. In Gatsby the function also receives `getNode`, so a site can read the nodes of another plugin without any dependency between the two packages.

### Patch Changes

- Updated dependencies [70a8aee]
  - strava-declutter@1.2.0

## 1.1.0

### Minor Changes

- c677011: The new `maxOverlapFactor` option sets the longest stretch shared with an activity already drawn that stays drawn, as a multiple of the proximity distance of the zoom. A short shared stretch between two parts of an activity is kept so that its line is not cut into small pieces, and the default of `4` keeps the previous behavior. A lower value gives fewer doubled lines but more broken ones, and `0` hides every shared stretch. The command line has a matching `--max-overlap-factor` flag.

### Patch Changes

- 68bbda2: Parallel calls of the readers now share one read of the file. The cache was filled after the file was read, so a page calling `getActivityTiles` or `getDeclutter` for every activity at once read and parsed the file again for each call, and a large store ran out of memory.
- Updated dependencies [c677011]
  - strava-declutter@1.1.0

## 1.0.0

### Major Changes

- Mark the package as stable with a 1.0.0 release. The API does not change.

## 0.1.0

### Minor Changes

- b89e687: Add `next-strava-declutter`, a Next.js integration that draws each road of your Strava activities only once on a map, with `withStravaDeclutter` to declutter them when `next dev` or `next build` starts and `getDeclutter` to read the result from your App Router pages.

### Patch Changes

- Updated dependencies [6a2b597]
  - strava-sync@1.1.0
