import {readFile, stat} from "node:fs/promises"
import {join} from "node:path"

import {resolveStoreDir, TILES_FILE} from "./options.js"

/**
 * @typedef {import("./options.js").PathOptions} PathOptions
 * @typedef {{x: number, y: number}} Tile
 */

// The pages call the functions once per activity at build time
const cache = new Map()

const readTiles = async (paths) => {
  const file = join(resolveStoreDir(paths), TILES_FILE)
  let modified

  try {
    modified = (await stat(file)).mtimeMs
  } catch (error) {
    if (error.code === "ENOENT") return {}

    throw error
  }

  if (cache.get(file)?.modified !== modified) {
    // The promise is cached, so parallel callers share one read
    const tiles = readFile(file, "utf8").then(JSON.parse)

    cache.set(file, {modified, tiles})
    tiles.catch(() => {
      if (cache.get(file)?.tiles === tiles) cache.delete(file)
    })
  }

  return cache.get(file).tiles
}

/**
 * The tiles an activity was the first to cover, or `null` when it has no
 * track. `x` and `y` are slippy map tile coordinates at zoom 14.
 *
 * @param {string | number} id
 * @param {PathOptions} [paths]
 * @returns {Promise<Tile[] | null>}
 */
export const getActivityTiles = async (id, paths) =>
  (await readTiles(paths)).activities?.[id] ?? null

/**
 * The coverage of the athlete over the whole history and month by month, or
 * `null` before the first computation.
 *
 * @param {PathOptions} [paths]
 * @returns {Promise<any | null>}
 */
export const getAthleteTiles = async (paths) =>
  (await readTiles(paths)).athlete ?? null

/**
 * The tiles a route crosses, `all` of them and the `new` ones no activity has
 * covered yet, or `null` for an unknown route. Needs the `withRoutes` option
 * of `withStrava`.
 *
 * @param {string | number} id
 * @param {PathOptions} [paths]
 * @returns {Promise<{all: Tile[], new: Tile[]} | null>}
 */
export const getRouteTiles = async (id, paths) =>
  (await readTiles(paths)).routes?.[id] ?? null
