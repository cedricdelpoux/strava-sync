import {resolve} from "node:path"
import {fileURLToPath} from "node:url"

import {createDeclutterStore, declutterActivities} from "strava-declutter"
import {createFileStore, normalizeActivity} from "strava-sync"

import {createStravaDeclutterSchema} from "./schema.js"

// Only the streams this adapter reads
const STREAMS = []

const DEFAULT_SYNC_STORE_DIR = ".strava"
const DEFAULT_STORE_DIR = ".strava-declutter"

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

/**
 * Store one entry per activity with a track, its id being the Strava id and
 * its data the declutter. Read the activities that `astro-loader-strava`
 * syncs, after its sync.
 *
 * @param {object} [options]
 * @param {(activity: any) => boolean} [options.filter] The activities to compare
 * @param {number} [options.minZoom]
 * @param {number} [options.maxZoom]
 * @param {number} [options.maxOverlapFactor]
 * @param {(activity: any) => number[][] | null | undefined} [options.getCoordinates] The `[lng, lat]` line to declutter instead of the GPS, null keeps the GPS
 * @param {string} [options.storeDir] Where the declutter is kept between builds, ".strava-declutter" by default
 * @returns {import("astro/loaders").Loader}
 */
export const stravaDeclutterLoader = (options = {}) => ({
  name: "strava-declutter-loader",
  schema: createStravaDeclutterSchema(),
  load: async ({store, parseData, generateDigest, logger, config}) => {
    const root = fileURLToPath(config.root)
    const syncStoreDir = resolveSyncedStoreDir(root, logger)

    // Astro loads the collections in parallel
    await globalThis[SYNCS_KEY]?.get(syncStoreDir)

    const stored = await createFileStore({
      dir: syncStoreDir,
      streams: STREAMS,
    }).readActivities()
    const {results} = await declutterActivities({
      activities: stored.map(normalizeActivity),
      store: createDeclutterStore({
        dir: resolve(root, options.storeDir ?? DEFAULT_STORE_DIR),
      }),
      filter: options.filter,
      minZoom: options.minZoom,
      maxZoom: options.maxZoom,
      maxOverlapFactor: options.maxOverlapFactor,
      getCoordinates: options.getCoordinates,
      logger,
    })
    const ids = new Set()

    for (const [activityId, result] of results) {
      const id = String(activityId)
      const digest = generateDigest(result)

      ids.add(id)

      if (store.get(id)?.digest === digest) continue

      store.set({id, data: await parseData({id, data: result}), digest})
    }

    for (const id of store.keys()) {
      if (!ids.has(id)) store.delete(id)
    }
  },
})
