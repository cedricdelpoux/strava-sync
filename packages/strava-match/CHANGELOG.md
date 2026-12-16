# strava-match

## 1.1.0

### Minor Changes

- Export `checkMatchOptions`, which the adapters use to validate their options.

## 1.0.0

### Major Changes

- 0b0000a: The first release of `strava-match`. It snaps Strava activities onto the OpenStreetMap network through an engine, cleans the GPS spikes, trims the out and backs the GPS did not enter, falls back to the GPS where the match cannot be trusted, and gives the kind of every road. It comes with the `strava-match` command line (`prepare` and `match`) and `prepareOsm`, which the engine packages use to prepare their data.
