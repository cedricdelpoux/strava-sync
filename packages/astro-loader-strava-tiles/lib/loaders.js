import {resolve} from "node:path"
import {fileURLToPath} from "node:url"

import {createFileStore, normalizeActivity} from "strava-sync"
import {computeTiles, readRoutes} from "strava-tiles"

import {
  createStravaActivityTilesSchema,
  createStravaAthleteTilesSchema,
  createStravaRouteTilesSchema,
} from "./schema.js"

// Only the streams this adapter reads
const STREAMS = ["latlng"]

const DEFAULT_SYNC_STORE_DIR = ".strava"

// Set by astro-loader-strava: a `Map` of the promise of each store directory,
// settling when its store is up to date
const SYNCS_KEY = Symbol.for("astro-loader-strava")

// The store of `astro-loader-strava`: the only one it registered, else `.strava`
const resolveSyncedStoreDir = (root, logger) => {
  const registered = [...(globalThis[SYNCS_KEY]?.keys() ?? [])]

  if (registered.length > 1) {
    logger.warn(
      `Several strava-sync stores are registered, reading ${DEFAULT_SYNC_STORE_DIR}`
    )
  }

  return registered.length === 1
    ? registered[0]
    : resolve(root, DEFAULT_SYNC_STORE_DIR)
}

// Astro loads the collections in parallel, the three loaders share one run
const computations = new Map()

const computeOnce = ({syncStoreDir, logger}) => {
  if (!computations.has(syncStoreDir)) {
    computations.set(
      syncStoreDir,
      (async () => {
        await globalThis[SYNCS_KEY]?.get(syncStoreDir)

        const store = createFileStore({dir: syncStoreDir, streams: STREAMS})

        const tiles = computeTiles({
          activities: (await store.readActivities()).map(normalizeActivity),
          routes: await readRoutes(store),
          logger,
        })
        const athlete = await store.readAthlete()

        return {...tiles, athleteId: athlete?.id}
      })().catch((error) => {
        // The next load tries again
        computations.delete(syncStoreDir)

        throw error
      })
    )
  }

  return computations.get(syncStoreDir)
}

const createLoader =
  ({name, createSchema, read}) =>
  () => ({
    name,
    schema: createSchema(),
    load: async ({store, parseData, generateDigest, logger, config}) => {
      const syncStoreDir = resolveSyncedStoreDir(
        fileURLToPath(config.root),
        logger
      )
      const items = read(await computeOnce({syncStoreDir, logger}), logger)
      const ids = new Set()

      for (const item of items) {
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
 * Store one entry per activity with a track, its id being the Strava id and
 * its data the tiles it was the first to cover. Read the activities that
 * `astro-loader-strava` syncs, after its sync.
 *
 * @returns {import("astro/loaders").Loader}
 */
export const stravaActivityTilesLoader = createLoader({
  name: "strava-activity-tiles-loader",
  createSchema: createStravaActivityTilesSchema,
  read: ({activityTiles}) =>
    [...activityTiles].map(([id, tiles]) => ({id: String(id), tiles})),
})

/**
 * Store one entry, the coverage of the athlete, its id being the Strava id
 * of the athlete. Without an athlete in the store, the collection is empty.
 *
 * @returns {import("astro/loaders").Loader}
 */
export const stravaAthleteTilesLoader = createLoader({
  name: "strava-athlete-tiles-loader",
  createSchema: createStravaAthleteTilesSchema,
  read: ({athleteTiles, athleteId}, logger) => {
    if (athleteId === undefined) {
      logger.warn("No athlete in the store, the athlete tiles are skipped")

      return []
    }

    return [{id: String(athleteId), ...athleteTiles}]
  },
})

/**
 * Store one entry per route, its id being the Strava id and its data the
 * tiles it crosses. Needs the `athlete.withRoutes` option of
 * `astro-loader-strava`, without it the collection is empty.
 *
 * @returns {import("astro/loaders").Loader}
 */
export const stravaRouteTilesLoader = createLoader({
  name: "strava-route-tiles-loader",
  createSchema: createStravaRouteTilesSchema,
  read: ({routeTiles}) =>
    [...routeTiles].map(([id, tiles]) => ({id: String(id), ...tiles})),
})
