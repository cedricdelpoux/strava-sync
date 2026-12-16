import fs from "node:fs/promises"
import path from "node:path"

export const WAYS_FILE = "ways.json"

/**
 * @typedef {object} WaysFile
 * @property {1} version
 * @property {string[][]} tags  Each distinct `[highway, tracktype, surface, bicycle, access]`, "" for a missing tag
 * @property {number[]} ways  Flat pairs: a way id, then the index of its tags
 */

export const TAG_NAMES = [
  "highway",
  "tracktype",
  "surface",
  "bicycle",
  "access",
]

// A Map of way id to tags, cached by the engine data folder and its file
const cache = new Map()

export const readWays = async (dir) => {
  const file = path.join(dir, WAYS_FILE)
  let stat

  try {
    stat = await fs.stat(file)
  } catch (error) {
    if (error.code !== "ENOENT") throw error

    throw new Error(
      `${file} not found, run \`prepare\` of the engine on this folder first`,
      {cause: error}
    )
  }

  const key = `${file}:${stat.size}:${stat.mtimeMs}`

  if (cache.get(file)?.key === key) return cache.get(file)

  /** @type {WaysFile} */
  const content = JSON.parse(await fs.readFile(file, "utf8"))
  const ways = new Map()

  for (let i = 0; i < content.ways.length; i += 2) {
    ways.set(content.ways[i], content.tags[content.ways[i + 1]])
  }

  const table = {key, ways}

  cache.set(file, table)

  return table
}

/** The tags of a way as an object, empty when the way is unknown */
export const getWayTags = (table, wayId) => {
  const values = table.ways.get(Number(wayId))

  return values
    ? Object.fromEntries(
        TAG_NAMES.map((name, i) => [name, values[i] || undefined])
      )
    : {}
}
