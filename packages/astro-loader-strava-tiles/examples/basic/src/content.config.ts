import {defineCollection} from "astro:content"
import {stravaActivitiesLoader, stravaRoutesLoader} from "astro-loader-strava"
import {
  stravaActivityTilesLoader,
  stravaAthleteTilesLoader,
  stravaRouteTilesLoader,
} from "astro-loader-strava-tiles"

const firstOfMonth = new Date()
firstOfMonth.setDate(1)
firstOfMonth.setHours(0, 0, 0, 0)

const options = {
  stravaClientId: process.env.STRAVA_CLIENT_ID,
  stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
  stravaToken: process.env.STRAVA_TOKEN,
  debug: true,
  athlete: {withRoutes: true},
  // Only this month, to stay far from the rate limits of Strava
  activities: {after: firstOfMonth.getTime() / 1000},
}

export const collections = {
  activities: defineCollection({loader: stravaActivitiesLoader(options)}),
  routes: defineCollection({loader: stravaRoutesLoader(options)}),
  activityTiles: defineCollection({loader: stravaActivityTilesLoader()}),
  athleteTiles: defineCollection({loader: stravaAthleteTilesLoader()}),
  routeTiles: defineCollection({loader: stravaRouteTilesLoader()}),
}
