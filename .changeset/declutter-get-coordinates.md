---
"strava-declutter": minor
---

You can now declutter another line than the GPS of an activity with the new `getCoordinates` option, for example the map-matched line from `strava-match`. It returns the `[lng, lat]` coordinates to use, or `null` to keep the GPS of that activity. Changing the line of an activity declutters it again, and the squares keep the GPS.
