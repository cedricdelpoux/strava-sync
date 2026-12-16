---
"strava-match": patch
---

The lines that describe a single activity are now logged at the `debug` level instead of `info`. This covers the second pass summary and the count of removed GPS spike points. A run on thousands of activities now keeps its output short, and you can still read the detail by enabling debug logs.
