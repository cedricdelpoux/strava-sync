import {resolve} from "node:path"

const ENV_NAME = "NEXT_STRAVA_STORE_DIR"

/**
 * @typedef {object} PathOptions
 * @property {string} [storeDir] Directory of the strava-sync store, ".strava" by default
 * @property {string[]} [streams] Stream types to load on the activities, every type by default
 */

export const DEFAULT_STORE_DIR = ".strava"

/**
 * The next.config process hands the store directory to the server code that
 * reads the activities, which is bundled apart and does not see the config.
 *
 * @param {string} storeDir
 */
export const rememberStoreDir = (storeDir) => {
  process.env[ENV_NAME] = storeDir
}

/** @param {PathOptions} [overrides] */
export const resolveStoreDir = ({storeDir} = {}) =>
  resolve(storeDir ?? process.env[ENV_NAME] ?? DEFAULT_STORE_DIR)
