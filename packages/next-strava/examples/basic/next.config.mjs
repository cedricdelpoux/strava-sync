import {resolve} from "node:path"

import {withStrava} from "next-strava"

const nextConfig = {
  // The adapter is linked from the monorepo, outside of this folder
  turbopack: {root: resolve(import.meta.dirname, "../../../..")},
}

const firstOfMonth = new Date()
firstOfMonth.setDate(1)
firstOfMonth.setHours(0, 0, 0, 0)

export default withStrava(nextConfig, {
  stravaClientId: process.env.STRAVA_CLIENT_ID,
  stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
  stravaToken: process.env.STRAVA_TOKEN,
  debug: true,
  athlete: {withRoutes: true},
  // Only this month, to stay far from the rate limits of Strava
  activities: {after: firstOfMonth.getTime() / 1000},
})
