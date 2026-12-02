import {z} from "astro/zod"

const coordinates = z.array(z.tuple([z.number(), z.number()])).optional()

/**
 * The fields every activity has, the others (laps, streams, photos...) are
 * kept as they are.
 */
export const createStravaActivitySchema = () =>
  z
    .object({
      id: z.string(),
      name: z.string(),
      type: z.string(),
      sport_type: z.string().optional(),
      distance: z.number(),
      moving_time: z.number(),
      elapsed_time: z.number(),
      total_elevation_gain: z.number(),
      start_date: z.coerce.date(),
      start_date_local: z.coerce.date(),
      timezone: z.string().optional(),
      private: z.boolean().optional(),
      coordinates,
    })
    .passthrough()

/**
 * The fields every route has, the others are kept as they are.
 */
export const createStravaRouteSchema = () =>
  z
    .object({
      id: z.string(),
      name: z.string(),
      description: z.string().nullish(),
      distance: z.number(),
      elevation_gain: z.number().nullish(),
      private: z.boolean().optional(),
      starred: z.boolean().optional(),
      type: z.number().optional(),
      sub_type: z.number().optional(),
      created_at: z.coerce.date().optional(),
      updated_at: z.coerce.date().optional(),
      coordinates,
    })
    .passthrough()

/**
 * The fields every athlete has, the others (koms, stats, zones...) are kept as
 * they are.
 */
export const createStravaAthleteSchema = () =>
  z
    .object({
      id: z.string(),
      firstname: z.string(),
      lastname: z.string(),
    })
    .passthrough()
