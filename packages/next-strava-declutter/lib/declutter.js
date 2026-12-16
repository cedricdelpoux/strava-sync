import {readFile, stat} from "node:fs/promises"
import {join} from "node:path"

import {resolveStoreDir} from "./options.js"

/**
 * @typedef {import("./options.js").PathOptions} PathOptions
 * @typedef {object} Declutter
 * @property {boolean} hidden
 * @property {string | null} reason
 * @property {number[][][]} [parts]
 * @property {{hideUntil: number, showUntil: number, coordinates: number[][]}[]} [stubs]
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
 * The declutter of an activity, or `null` when it has none: no track, or left
 * out by the `filter` option.
 *
 * @param {string | number} id
 * @param {PathOptions} [paths]
 * @returns {Promise<Declutter | null>}
 */
export const getDeclutter = async (id, paths) =>
  (await readResults(paths)).get(String(id)) ?? null

/**
 * The declutter of every activity that has one, by activity id.
 *
 * @param {PathOptions} [paths]
 * @returns {Promise<Record<string, Declutter>>}
 */
export const getDeclutters = async (paths) =>
  Object.fromEntries(await readResults(paths))
