import {mkdir, rename, writeFile} from "node:fs/promises"
import {dirname, join, resolve} from "node:path"

import {createFileStore, normalizeActivity} from "strava-sync"
import {computeTiles, readRoutes} from "strava-tiles"

import {DEFAULT_STORE_DIR, rememberStoreDir, TILES_FILE} from "./options.js"

// Only the streams this adapter reads
const STREAMS = ["latlng"]

const PHASES = ["phase-development-server", "phase-production-build"]
const COMPUTED_ENV_NAME = "NEXT_STRAVA_TILES_COMPUTED"

// Set by `withStrava` of next-strava, in the process that runs the sync only
const SYNC_KEY = Symbol.for("next-strava")

const createLogger = () => ({
  info: (message) => console.log(`strava-tiles: ${message}`),
  warn: (message) => console.warn(`strava-tiles: ${message}`),
  error: (message) => console.error(`strava-tiles: ${message}`),
})

let computing

// Renamed once written, so that an interrupted build never leaves a truncated file
const writeJson = async (file, content) => {
  await mkdir(dirname(file), {recursive: true})
  await writeFile(`${file}.tmp`, JSON.stringify(content))
  await rename(`${file}.tmp`, file)
}

const compute = async ({storeDir, routes, logger}) => {
  const sync = globalThis[SYNC_KEY]

  if (!sync) {
    throw new Error(
      "strava-tiles: withStrava must be inside withStravaTiles: withStravaTiles(withStrava(config, options), options)"
    )
  }

  await sync.promise

  const store = createFileStore({dir: sync.storeDir, streams: STREAMS})
  const {activityTiles, athleteTiles, routeTiles} = computeTiles({
    activities: (await store.readActivities()).map(normalizeActivity),
    routes: routes.strava ? await readRoutes(store) : [],
    logger,
  })

  await writeJson(join(storeDir, TILES_FILE), {
    activities: Object.fromEntries(activityTiles),
    athlete: athleteTiles,
    routes: Object.fromEntries(routeTiles),
  })
}

/**
 * Wrap a Next.js config, already wrapped by `withStrava`, so that the tiles
 * are computed once when `next dev` or `next build` starts.
 *
 * @param {object | ((phase: string, context: object) => object | Promise<object>)} nextConfig
 * @param {object} [options]
 * @param {string} [options.storeDir] ".strava-tiles" by default
 * @param {{strava?: boolean}} [options.routes] `strava`: the tiles of the Strava routes, `true` by default
 * @param {{info: (message: string) => void, warn: (message: string) => void, error: (message: string) => void}} [options.logger]
 */
export const withStravaTiles = (nextConfig = {}, options = {}) => {
  const {
    storeDir = DEFAULT_STORE_DIR,
    routes = {},
    logger = createLogger(),
  } = options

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
      !computing &&
      !process.env[COMPUTED_ENV_NAME]
    ) {
      process.env[COMPUTED_ENV_NAME] = "1"
      computing = compute({
        storeDir: resolvedDir,
        routes: {strava: true, ...routes},
        logger,
      })
    }
    await computing

    return config
  }
}
