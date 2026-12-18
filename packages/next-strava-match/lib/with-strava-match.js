import {resolve} from "node:path"

import {
  checkMatchOptions,
  createMatchStore,
  matchActivities,
} from "strava-match"
import {createFileStore, normalizeActivity} from "strava-sync"

import {loadEngine} from "./engine.js"
import {DEFAULT_STORE_DIR, rememberStoreDir} from "./options.js"

// Only the streams this adapter reads
const STREAMS = ["latlng", "distance"]

const PHASES = ["phase-development-server", "phase-production-build"]
const MATCHED_ENV_NAME = "NEXT_STRAVA_MATCHED"

// Set by `withStrava` of next-strava, in the process that runs the sync only
const SYNC_KEY = Symbol.for("next-strava")

const createLogger = () => ({
  info: (message) => console.log(`strava-match: ${message}`),
  warn: (message) => console.warn(`strava-match: ${message}`),
  error: (message) => console.error(`strava-match: ${message}`),
  debug: (message) => {
    if (process.env.DEBUG) console.debug(`strava-match: ${message}`)
  },
})

let matching

/** @param {any} settings */
const match = async ({
  storeDir,
  engine: engineName = "valhalla",
  engineOptions = {},
  filter,
  maxDistanceFromGps,
  minFallbackLength,
  minOutAndBackLength,
  logger,
}) => {
  const sync = globalThis[SYNC_KEY]

  if (!sync) {
    throw new Error(
      "strava-match: withStrava must be inside withStravaMatch: withStravaMatch(withStrava(config, options), options)"
    )
  }

  await sync.promise

  const stored = await createFileStore({
    dir: sync.storeDir,
    streams: STREAMS,
  }).readActivities()
  const {createEngine} = await loadEngine(engineName)
  const engine = await createEngine({
    ...engineOptions,
    dir: resolve(engineOptions.dir || `.strava-match-${engineName}`),
    logger,
  })

  try {
    await matchActivities({
      activities: stored.map(normalizeActivity),
      engine,
      store: createMatchStore({dir: storeDir}),
      filter,
      maxDistanceFromGps,
      minFallbackLength,
      minOutAndBackLength,
      logger,
    })
  } finally {
    await engine.close()
  }
}

/**
 * Wrap a Next.js config, already wrapped by `withStrava`, so that the
 * activities are snapped onto the network once when `next dev` or
 * `next build` starts.
 *
 * @param {object | ((phase: string, context: object) => object | Promise<object>)} nextConfig
 * @param {object} [options]
 * @param {string} [options.engine] "valhalla" by default, loads the package `strava-match-<engine>`
 * @param {{dir?: string, [key: string]: any}} [options.engineOptions] Passed as they are to `createEngine` of the engine
 * @param {(activity: any) => boolean} [options.filter] The activities to match
 * @param {number} [options.maxDistanceFromGps]
 * @param {number} [options.minFallbackLength]
 * @param {number} [options.minOutAndBackLength]
 * @param {string} [options.storeDir] ".strava-match" by default
 * @param {{info: (message: string) => void, warn: (message: string) => void, error: (message: string) => void}} [options.logger]
 */
export const withStravaMatch = (nextConfig = {}, options = {}) => {
  checkMatchOptions(options)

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
    if (PHASES.includes(phase) && !matching && !process.env[MATCHED_ENV_NAME]) {
      process.env[MATCHED_ENV_NAME] = "1"
      matching = match({...options, storeDir: resolvedDir, logger})
    }
    await matching

    return config
  }
}
