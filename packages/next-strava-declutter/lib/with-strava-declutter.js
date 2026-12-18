import {resolve} from "node:path"

import {createDeclutterStore, declutterActivities} from "strava-declutter"
import {createFileStore, normalizeActivity} from "strava-sync"

import {DEFAULT_STORE_DIR, rememberStoreDir} from "./options.js"

// Only the streams this adapter reads
const STREAMS = []

const PHASES = ["phase-development-server", "phase-production-build"]
const DECLUTTERED_ENV_NAME = "NEXT_STRAVA_DECLUTTERED"

// Set by `withStrava` of next-strava, in the process that runs the sync only
const SYNC_KEY = Symbol.for("next-strava")

const createLogger = () => ({
  info: (message) => console.log(`strava-declutter: ${message}`),
  warn: (message) => console.warn(`strava-declutter: ${message}`),
  error: (message) => console.error(`strava-declutter: ${message}`),
})

let decluttering

const declutter = async ({
  storeDir,
  filter,
  minZoom,
  maxZoom,
  maxOverlapFactor,
  getCoordinates,
  logger,
}) => {
  const sync = globalThis[SYNC_KEY]

  if (!sync) {
    throw new Error(
      "strava-declutter: withStrava must be inside withStravaDeclutter: withStravaDeclutter(withStrava(config, options), options)"
    )
  }

  await sync.promise

  const stored = await createFileStore({
    dir: sync.storeDir,
    streams: STREAMS,
  }).readActivities()

  await declutterActivities({
    activities: stored.map(normalizeActivity),
    store: createDeclutterStore({dir: storeDir}),
    filter,
    minZoom,
    maxZoom,
    maxOverlapFactor,
    getCoordinates,
    logger,
  })
}

/**
 * Wrap a Next.js config, already wrapped by `withStrava`, so that the
 * activities are decluttered once when `next dev` or `next build` starts.
 *
 * @param {object | ((phase: string, context: object) => object | Promise<object>)} nextConfig
 * @param {object} [options]
 * @param {(activity: any) => boolean} [options.filter] The activities to compare
 * @param {number} [options.minZoom]
 * @param {number} [options.maxZoom]
 * @param {number} [options.maxOverlapFactor]
 * @param {(activity: any) => number[][] | null | undefined} [options.getCoordinates] The `[lng, lat]` line to declutter instead of the GPS, null keeps the GPS
 * @param {string} [options.storeDir] ".strava-declutter" by default
 * @param {{info: (message: string) => void, warn: (message: string) => void, error: (message: string) => void}} [options.logger]
 */
export const withStravaDeclutter = (nextConfig = {}, options = {}) => {
  const {storeDir = DEFAULT_STORE_DIR, logger = createLogger()} = options

  return async (phase, context) => {
    const resolvedDir = resolve(storeDir)

    rememberStoreDir(resolvedDir)

    // The inner config runs the sync
    const config =
      typeof nextConfig === "function"
        ? await nextConfig(phase, context)
        : nextConfig

    // Next loads the config again in its workers, which inherit the environment
    if (
      PHASES.includes(phase) &&
      !decluttering &&
      !process.env[DECLUTTERED_ENV_NAME]
    ) {
      process.env[DECLUTTERED_ENV_NAME] = "1"
      decluttering = declutter({
        storeDir: resolvedDir,
        filter: options.filter,
        minZoom: options.minZoom,
        maxZoom: options.maxZoom,
        maxOverlapFactor: options.maxOverlapFactor,
        getCoordinates: options.getCoordinates,
        logger,
      })
    }
    await decluttering

    return config
  }
}
