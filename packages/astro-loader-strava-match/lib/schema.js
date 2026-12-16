import {z} from "astro/zod"

// The features are kept as they are
export const createStravaMatchSchema = () =>
  z.object({
    activityId: z.string(),
    geojson: z
      .object({
        type: z.literal("FeatureCollection"),
        features: z.array(z.object({}).passthrough()),
      })
      .passthrough(),
  })
