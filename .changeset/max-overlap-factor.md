---
"strava-declutter": minor
"gatsby-strava-declutter": minor
"astro-loader-strava-declutter": minor
"next-strava-declutter": minor
---

The new `maxOverlapFactor` option sets the longest stretch shared with an activity already drawn that stays drawn, as a multiple of the proximity distance of the zoom. A short shared stretch between two parts of an activity is kept so that its line is not cut into small pieces, and the default of `4` keeps the previous behavior. A lower value gives fewer doubled lines but more broken ones, and `0` hides every shared stretch. The command line has a matching `--max-overlap-factor` flag.
