import {z} from "astro/zod"

const tiles = z.array(z.object({x: z.number(), y: z.number()}))

/** The tiles an activity was the first to cover. */
export const createStravaActivityTilesSchema = () =>
  z.object({id: z.string(), tiles})

/** The tiles of a route, `new` being the ones no activity has covered yet. */
export const createStravaRouteTilesSchema = () =>
  z.object({id: z.string(), all: tiles, new: tiles})

/**
 * The coverage of the athlete, the fields of `parts` and of the months are
 * kept as they are.
 */
export const createStravaAthleteTilesSchema = () =>
  z
    .object({
      id: z.string(),
      parts: z.object({}).passthrough(),
      monthly: z.array(z.object({}).passthrough()),
    })
    .passthrough()
