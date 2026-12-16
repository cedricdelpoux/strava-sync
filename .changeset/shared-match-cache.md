---
"strava-match": patch
"gatsby-strava-match": patch
---

The cache of the matches is now shared between the command line and the Gatsby plugin. The ids of the activities are numbers in a strava-sync store and strings in Gatsby nodes, so the plugin never found the results the command line had written and matched every activity again. The activities that cannot be matched are also expected, since they keep their GPS: they are now reported as a single warning listing the first ids, and the detail of each one is only logged at the verbose level in Gatsby.
