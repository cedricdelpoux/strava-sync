import {resolve} from "node:path"

import {syncStrava} from "strava-sync"

import {DEFAULT_STORE_DIR, rememberStoreDir} from "./options.js"

const PHASES = ["phase-development-server", "phase-production-build"]
const SYNCED_ENV_NAME = "NEXT_STRAVA_SYNCED"

// Read by next-strava-declutter and next-strava-tiles to check that they wrap
// the config after `withStrava`: `{storeDir, promise}` of the process that ran
// the sync, `promise` settling when the store is up to date. Next workers
// inherit `NEXT_STRAVA_SYNCED` and have no entry.
const SYNC_KEY = Symbol.for("next-strava")

const createLogger = ({debug = false}) => ({
  debug: (message) => debug && console.log(`strava: ${message}`),
  info: (message) => console.log(`strava: ${message}`),
  warn: (message) => console.warn(`strava: ${message}`),
})

let syncing

/**
 * Wrap a Next.js config so that Strava is synced once when `next dev` or
 * `next build` starts.
 *
 * @param {object | ((phase: string, context: object) => object | Promise<object>)} nextConfig
 * @param {import("strava-sync").SyncOptions} options
 */
export const withStrava = (nextConfig = {}, options) => {
  const storeDir = resolve(options.storeDir ?? DEFAULT_STORE_DIR)

  return async (phase, context) => {
    rememberStoreDir(storeDir)

    // Next loads the config again in its workers, which inherit the environment
    const isSynced = syncing || process.env[SYNCED_ENV_NAME]

    if (PHASES.includes(phase) && !isSynced) {
      process.env[SYNCED_ENV_NAME] = "1"
      syncing = syncStrava({
        ...options,
        logger: options.logger ?? createLogger(options),
        storeDir,
      })
      globalThis[SYNC_KEY] = {storeDir, promise: syncing}
    }
    await syncing

    const config =
      typeof nextConfig === "function"
        ? await nextConfig(phase, context)
        : nextConfig

    // Keeps the Strava client out of the server bundle of the pages
    return {
      ...config,
      serverExternalPackages: [
        ...(config.serverExternalPackages ?? []),
        "strava-sync",
      ],
    }
  }
}
