import {resolve} from "node:path"

const ENV_NAME = "NEXT_STRAVA_TILES_DIR"

/**
 * @typedef {object} PathOptions
 * @property {string} [storeDir] Directory of the tiles, ".strava-tiles" by default
 */

export const DEFAULT_STORE_DIR = ".strava-tiles"

export const TILES_FILE = "tiles.json"

/**
 * The next.config process hands the directory to the server code that reads
 * the tiles, which is bundled apart and does not see the config.
 *
 * @param {string} storeDir
 */
export const rememberStoreDir = (storeDir) => {
  process.env[ENV_NAME] = storeDir
}

/** @param {PathOptions} [overrides] */
export const resolveStoreDir = ({storeDir} = {}) =>
  resolve(storeDir ?? process.env[ENV_NAME] ?? DEFAULT_STORE_DIR)
