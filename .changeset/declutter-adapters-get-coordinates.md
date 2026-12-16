---
"gatsby-strava-declutter": minor
"astro-loader-strava-declutter": minor
"next-strava-declutter": minor
---

The adapters now pass the new `getCoordinates` option of `strava-declutter` through, so a site can declutter another line than the GPS, such as a map-matched one. In Gatsby the function also receives `getNode`, so a site can read the nodes of another plugin without any dependency between the two packages.
