import {readFile, stat} from "node:fs/promises"
import {join} from "node:path"

import {resolveStoreDir} from "./options.js"

/**
 * @typedef {import("./options.js").PathOptions} PathOptions
 * @typedef {{type: "FeatureCollection", features: object[]}} Match
 */

// The pages call the functions once per activity at build time
const cache = new Map()

const readResults = async (paths) => {
  const file = join(resolveStoreDir(paths), "results.json")
  let modified

  try {
    modified = (await stat(file)).mtimeMs
  } catch (error) {
    if (error.code === "ENOENT") return new Map()

    throw error
  }

  if (cache.get(file)?.modified !== modified) {
    // The promise is cached, so parallel callers share one read
    const results = readFile(file, "utf8").then(
      (content) => new Map(JSON.parse(content))
    )

    cache.set(file, {modified, results})
    results.catch(() => {
      if (cache.get(file)?.results === results) cache.delete(file)
    })
  }

  return cache.get(file).results
}

/**
 * The GeoJSON FeatureCollection of an activity snapped onto the network, or
 * `undefined` when it has none: no track, or left out by the `filter` option.
 *
 * @param {string | number} id
 * @param {PathOptions} [paths]
 * @returns {Promise<Match | undefined>}
 */
export const getMatch = async (id, paths) =>
  (await readResults(paths)).get(String(id))

/**
 * The match of every activity that has one, by activity id.
 *
 * @param {PathOptions} [paths]
 * @returns {Promise<Record<string, Match>>}
 */
export const getMatches = async (paths) =>
  Object.fromEntries(await readResults(paths))
