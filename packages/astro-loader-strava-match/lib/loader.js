import {resolve} from "node:path"
import {fileURLToPath} from "node:url"

import {
  checkMatchOptions,
  createMatchStore,
  matchActivities,
} from "strava-match"
import {createFileStore, normalizeActivity} from "strava-sync"

import {loadEngine} from "./engine.js"
import {createStravaMatchSchema} from "./schema.js"

// Only the streams this adapter reads
const STREAMS = ["latlng", "distance"]

const DEFAULT_SYNC_STORE_DIR = ".strava"
const DEFAULT_STORE_DIR = ".strava-match"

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

const matchWithEngine = async (engine, settings) => {
  try {
    return (await matchActivities({...settings, engine})).results
  } finally {
    await engine.close()
  }
}

/**
 * Store one entry per matched activity, its id being the Strava id and its
 * data `{activityId, geojson}`. Read the activities that `astro-loader-strava`
 * syncs, after its sync.
 *
 * @param {object} [options]
 * @param {string} [options.engine] "valhalla" by default, loads the package `strava-match-<engine>`
 * @param {{dir?: string, [key: string]: any}} [options.engineOptions] Passed as they are to `createEngine` of the engine
 * @param {(activity: any) => boolean} [options.filter] The activities to match
 * @param {number} [options.maxDistanceFromGps]
 * @param {number} [options.minFallbackLength]
 * @param {number} [options.minOutAndBackLength]
 * @param {string} [options.storeDir] Where the match is kept between builds, ".strava-match" by default
 * @returns {import("astro/loaders").Loader}
 */
export const stravaMatchLoader = (options = {}) => {
  checkMatchOptions(options)

  const {engine: engineName = "valhalla", engineOptions = {}} = options

  return {
    name: "strava-match-loader",
    schema: createStravaMatchSchema(),
    load: async ({store, parseData, generateDigest, logger, config}) => {
      const root = fileURLToPath(config.root)
      const syncStoreDir = resolveSyncedStoreDir(root, logger)

      // Astro loads the collections in parallel
      await globalThis[SYNCS_KEY]?.get(syncStoreDir)

      const stored = await createFileStore({
        dir: syncStoreDir,
        streams: STREAMS,
      }).readActivities()
      const {createEngine} = await loadEngine(engineName)
      const engine = await createEngine({
        ...engineOptions,
        dir: resolve(root, engineOptions.dir || `.strava-match-${engineName}`),
        logger,
      })
      const results = await matchWithEngine(engine, {
        activities: stored.map(normalizeActivity),
        store: createMatchStore({
          dir: resolve(root, options.storeDir ?? DEFAULT_STORE_DIR),
        }),
        filter: options.filter,
        maxDistanceFromGps: options.maxDistanceFromGps,
        minFallbackLength: options.minFallbackLength,
        minOutAndBackLength: options.minOutAndBackLength,
        logger,
      })

      const ids = new Set()

      for (const [activityId, geojson] of results) {
        const id = String(activityId)
        const data = {activityId: id, geojson}
        const digest = generateDigest(data)

        ids.add(id)

        if (store.get(id)?.digest === digest) continue

        store.set({id, data: await parseData({id, data}), digest})
      }

      for (const id of store.keys()) {
        if (!ids.has(id)) store.delete(id)
      }
    },
  }
}
