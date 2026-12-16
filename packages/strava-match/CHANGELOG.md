# strava-match

## 1.1.2

### Patch Changes

- 54fab73: The lines that describe a single activity are now logged at the `debug` level instead of `info`. This covers the second pass summary and the count of removed GPS spike points. A run on thousands of activities now keeps its output short, and you can still read the detail by enabling debug logs.

## 1.1.1

### Patch Changes

- 1c5968b: The cache of the matches is now shared between the command line and the Gatsby plugin. The ids of the activities are numbers in a strava-sync store and strings in Gatsby nodes, so the plugin never found the results the command line had written and matched every activity again. The activities that cannot be matched are also expected, since they keep their GPS: they are now reported as a single warning listing the first ids, and the detail of each one is only logged at the verbose level in Gatsby.

## 1.1.0

### Minor Changes

- Export `checkMatchOptions`, which the adapters use to validate their options.

## 1.0.0

### Major Changes

- 0b0000a: The first release of `strava-match`. It snaps Strava activities onto the OpenStreetMap network through an engine, cleans the GPS spikes, trims the out and backs the GPS did not enter, falls back to the GPS where the match cannot be trusted, and gives the kind of every road. It comes with the `strava-match` command line (`prepare` and `match`) and `prepareOsm`, which the engine packages use to prepare their data.
