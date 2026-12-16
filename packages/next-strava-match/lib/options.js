import {resolve} from "node:path"

const ENV_NAME = "NEXT_STRAVA_MATCH_DIR"

/**
 * @typedef {object} PathOptions
 * @property {string} [storeDir] Directory of the match store, ".strava-match" by default
 */

export const DEFAULT_STORE_DIR = ".strava-match"

/**
 * The next.config process hands the store directory to the server code that
 * reads the results, which is bundled apart and does not see the config.
 *
 * @param {string} storeDir
 */
export const rememberStoreDir = (storeDir) => {
  process.env[ENV_NAME] = storeDir
}

/** @param {PathOptions} [overrides] */
export const resolveStoreDir = ({storeDir} = {}) =>
  resolve(storeDir ?? process.env[ENV_NAME] ?? DEFAULT_STORE_DIR)
