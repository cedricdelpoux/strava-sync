---
"remark-strava": patch
---

An activity missing from the store, or stored as a summary, is now fetched with `fetchActivity` of `strava-sync`, which writes the detailed activity to the store. The next build reads it from there and makes no request, where the activity used to be fetched again by every build.
