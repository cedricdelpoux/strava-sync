require("dotenv").config()

// Comma separated ids in `.env`: matching a whole history takes a while
const matchedIds = new Set(
  (process.env.MATCHED_ACTIVITIES || "").split(",").filter(Boolean)
)
const isMatched = (activity) => matchedIds.has(String(activity.id))

module.exports = {
  plugins: [
    {
      resolve: require.resolve("../../gatsby-source-strava"),
      options: {
        stravaClientId: process.env.STRAVA_CLIENT_ID,
        stravaClientSecret: process.env.STRAVA_CLIENT_SECRET,
        stravaToken: process.env.STRAVA_TOKEN,
        debug: true,
        activities: {
          // Also read by `npm run sync-activities`, which fetches the streams
          // of the listed activities already in the store
          streamsTypes: ["latlng", "distance"],
          withStreams: isMatched,
        },
      },
    },
    {
      resolve: require.resolve(".."),
      options: {
        engine: "valhalla",
        filter: (activity) => matchedIds.size === 0 || isMatched(activity),
        engineOptions: {
          dir: process.env.STRAVA_MATCH_DIR,
          python: process.env.STRAVA_MATCH_PYTHON,
          url: process.env.STRAVA_MATCH_URL,
        },
      },
    },
  ],
}
