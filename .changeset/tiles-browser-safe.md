---
"strava-tiles": patch
---

Stop importing `strava-sync` from the tile helpers, which pulled Node modules into the browser bundle of `strava-tiles/tiles`.
