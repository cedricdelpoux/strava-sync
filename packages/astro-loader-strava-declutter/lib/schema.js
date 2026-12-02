import {z} from "astro/zod"

/**
 * The fields every declutter has, the others are kept as they are.
 */
export const createStravaDeclutterSchema = () =>
  z
    .object({
      hidden: z.boolean(),
      reason: z.string().nullable(),
      parts: z.array(z.array(z.tuple([z.number(), z.number()]))).optional(),
      stubs: z
        .array(
          z.object({
            hideUntil: z.number(),
            showUntil: z.number(),
            coordinates: z.array(z.tuple([z.number(), z.number()])),
          })
        )
        .optional(),
    })
    .passthrough()
