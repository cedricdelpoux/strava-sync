# Changelog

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
