import {resolve} from "node:path"
import {fileURLToPath} from "node:url"

import {createFileStore, syncStrava} from "strava-sync"

import {readActivities, readAthlete, readRoutes} from "./read.js"
import {
  createStravaActivitySchema,
  createStravaAthleteSchema,
  createStravaRouteSchema,
} from "./schema.js"

const DEFAULT_STORE_DIR = ".strava"

// Read by astro-loader-strava-declutter and astro-loader-strava-tiles to run
// after the sync: a `Map` of the promise of each store directory, settling
// when its store is up to date.
const SYNCS_KEY = Symbol.for("astro-loader-strava")

const syncOnce = ({options, storeDir, logger}) => {
  const syncs = (globalThis[SYNCS_KEY] ??= new Map())

  if (!syncs.has(storeDir)) {
    syncs.set(
      storeDir,
      syncStrava({
        ...options,
        storeDir,
        logger: {
          debug: (message) =>
            options.debug ? logger.info(message) : logger.debug(message),
          info: (message) => logger.info(message),
          warn: (message) => logger.warn(message),
        },
      }).catch((error) => {
        // The next load, after a change of the config, tries again
        syncs.delete(storeDir)

        throw error
      })
    )
  }

  return syncs.get(storeDir)
}

const createLoader =
  ({name, createSchema, read}) =>
  (options = {}) => ({
    name,
    schema: createSchema(),
    load: async ({store, parseData, generateDigest, logger, config}) => {
      const storeDir = resolve(
        fileURLToPath(config.root),
        options.storeDir ?? DEFAULT_STORE_DIR
      )

      await syncOnce({options, storeDir, logger})

      const items = await read({
        store: createFileStore({dir: storeDir}),
        options,
      })
      const ids = new Set()

      for (const item of items.filter(Boolean)) {
        const {id} = item
        const digest = generateDigest(item)

        ids.add(id)

        if (store.get(id)?.digest === digest) continue

        store.set({id, data: await parseData({id, data: item}), digest})
      }

      for (const id of store.keys()) {
        if (!ids.has(id)) store.delete(id)
      }
    },
  })

/**
 * Sync Strava and store one entry per activity, its id being the Strava id.
 *
 * @param {import("strava-sync").SyncOptions} options The options of `gatsby-source-strava`
 * @returns {import("astro/loaders").Loader}
 */
export const stravaActivitiesLoader = createLoader({
  name: "strava-activities-loader",
  createSchema: createStravaActivitySchema,
  read: ({store, options}) =>
    readActivities({store, extend: options.activities?.extend}),
})

/**
 * Sync Strava and store one entry per route. Needs the `athlete.withRoutes`
 * option, without it the collection is empty.
 *
 * @param {import("strava-sync").SyncOptions} options
 * @returns {import("astro/loaders").Loader}
 */
export const stravaRoutesLoader = createLoader({
  name: "strava-routes-loader",
  createSchema: createStravaRouteSchema,
  read: ({store}) => readRoutes({store}),
})

/**
 * Sync Strava and store one entry, the athlete.
 *
 * @param {import("strava-sync").SyncOptions} options
 * @returns {import("astro/loaders").Loader}
 */
export const stravaAthleteLoader = createLoader({
  name: "strava-athlete-loader",
  createSchema: createStravaAthleteSchema,
  read: async (context) => [await readAthlete(context)],
})
