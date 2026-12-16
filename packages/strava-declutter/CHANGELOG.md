# Changelog

## 1.2.0

### Minor Changes

- 70a8aee: You can now declutter another line than the GPS of an activity with the new `getCoordinates` option, for example the map-matched line from `strava-match`. It returns the `[lng, lat]` coordinates to use, or `null` to keep the GPS of that activity. Changing the line of an activity declutters it again, and the squares keep the GPS.

## 1.1.0

### Minor Changes

- c677011: The new `maxOverlapFactor` option sets the longest stretch shared with an activity already drawn that stays drawn, as a multiple of the proximity distance of the zoom. A short shared stretch between two parts of an activity is kept so that its line is not cut into small pieces, and the default of `4` keeps the previous behavior. A lower value gives fewer doubled lines but more broken ones, and `0` hides every shared stretch. The command line has a matching `--max-overlap-factor` flag.

## 1.0.0

### Major Changes

- Mark the package as stable with a 1.0.0 release. The API does not change.

### Patch Changes

- Updated dependencies
  - strava-sync@1.0.0

## 0.1.1

### Patch Changes

- 518c8ae: The command line now creates the folder of the output file when it does not exist. Running `npx strava-declutter --out public/declutter.json`, as the README shows, used to fail with `ENOENT` unless `public` was already there.
- Updated dependencies [d07c4d9]
  - strava-sync@0.1.1
