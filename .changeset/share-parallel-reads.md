---
"next-strava-tiles": patch
"next-strava-declutter": patch
---

Parallel calls of the readers now share one read of the file. The cache was filled after the file was read, so a page calling `getActivityTiles` or `getDeclutter` for every activity at once read and parsed the file again for each call, and a large store ran out of memory.
