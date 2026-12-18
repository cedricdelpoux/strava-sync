---
"strava-sync": minor
---

Store the streams of an activity apart, in `streams/<type>/<id>.json`, and compute `coordinates` when reading instead of storing them. `createFileStore` takes a `streams` option to load only some stream types, and the new `migrate` command moves a store written by an earlier version to this layout. The old layout is still read.
