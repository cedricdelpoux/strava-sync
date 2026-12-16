import {defineCollection} from "astro:content"
import {stravaActivitiesLoader} from "astro-loader-strava"
import {stravaMatchLoader} from "astro-loader-strava-match"

const firstOfMonth = new Date()
firstOfMonth.setDate(1)
firstOfMonth.setHours(0, 0, 0, 0)

export const collections = {
  activities: defineCollection({
    loader: stravaActivitiesLoader({
      stravaClientId: process.env.STRAVA_CLIENT_ID,
      stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
      stravaToken: process.env.STRAVA_TOKEN,
      debug: true,
      // Only this month, to stay far from the rate limits of Strava
      activities: {
        after: firstOfMonth.getTime() / 1000,
        withStreams: true,
        streamsTypes: ["latlng", "distance"],
      },
    }),
  }),
  matches: defineCollection({
    // The data of the engine comes from `npx strava-match prepare`
    loader: stravaMatchLoader({
      engine: "valhalla",
      engineOptions: {python: process.env.VALHALLA_PYTHON},
    }),
  }),
}
