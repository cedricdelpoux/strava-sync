import {spawn} from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import readline from "node:readline"

import {silentLogger} from "./logger.js"
import {TAG_NAMES, WAYS_FILE} from "./ways.js"

const OSMIUM_MISSING =
  "osmium is required to prepare the data, install it first (brew install osmium-tool, apt install osmium-tool)"
const CHUNK_SIZE = 50000

// Runs osmium, handing the lines it prints to `onLine` when it prints any
const spawnOsmium = (args, onLine) =>
  new Promise((resolve, reject) => {
    const child = spawn("osmium", args, {
      stdio: ["ignore", onLine ? "pipe" : "ignore", "pipe"],
    })
    let stderr = ""

    child.stderr.on("data", (chunk) => (stderr += chunk))
    child.on("error", (error) =>
      reject(
        /** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT"
          ? new Error(OSMIUM_MISSING, {cause: error})
          : error
      )
    )

    if (onLine)
      readline.createInterface({input: child.stdout}).on("line", onLine)

    child.on("close", (code) =>
      code === 0
        ? resolve(undefined)
        : reject(new Error(`osmium ${args[0]} failed: ${stderr.trim()}`))
    )
  })

const runOsmium = (args) => spawnOsmium(args)
const readOsmiumLines = (args, onLine) => spawnOsmium(args, onLine)

// OPL escapes the special characters of a value as `%hex%`
const decode = (value) =>
  value.replace(/%([0-9a-f]+)%/gi, (_, hex) =>
    String.fromCodePoint(parseInt(hex, 16))
  )

// A way line of the OPL format looks like `w123 v1 ... T highway=track,surface=gravel N n1,n2`
export const parseWayLine = (line) => {
  if (line[0] !== "w") return null

  const fields = line.split(" ")
  const tagsField = fields.find((field, i) => i > 0 && field[0] === "T")
  const tags = {}

  for (const pair of tagsField ? tagsField.slice(1).split(",") : []) {
    const separator = pair.indexOf("=")

    if (separator > 0)
      tags[decode(pair.slice(0, separator))] = decode(pair.slice(separator + 1))
  }

  return {id: Number(fields[0].slice(1)), tags}
}

const writeWays = async (file, tagSets, wayEntries) => {
  const stream = fs.createWriteStream(file)
  const write = (chunk) =>
    new Promise((resolve, reject) =>
      stream.write(chunk, (error) =>
        error ? reject(error) : resolve(undefined)
      )
    )

  await write(`{"version":1,"tags":${JSON.stringify(tagSets)},"ways":[`)

  for (let i = 0; i < wayEntries.length; i += CHUNK_SIZE) {
    await write((i ? "," : "") + wayEntries.slice(i, i + CHUNK_SIZE).join(","))
  }

  await write("]}")
  await new Promise((resolve) => stream.end(() => resolve(undefined)))
}

const listSidewalkIds = async (input, sidewalksFile) => {
  const ids = []

  await runOsmium([
    "tags-filter",
    "-O",
    "-o",
    sidewalksFile,
    input,
    "w/footway=sidewalk",
  ])
  await readOsmiumLines(
    ["cat", "-t", "way", "-f", "opl", "-o", "-", sidewalksFile],
    (line) => {
      const way = parseWayLine(line)

      if (way) ids.push(`w${way.id}`)
    }
  )

  return ids
}

/**
 * Prepares the OpenStreetMap data of an engine: keeps the highways of the
 * area, removes the sidewalks, which the GPS noise makes the matcher hop
 * between, and writes the table of the way tags that the core reads. Needs
 * `osmium` on the machine.
 * @param {object} options
 * @param {string | string[]} options.pbf  One or several `.osm.pbf` files
 * @param {number[]} [options.bbox]  `[minLng, minLat, maxLng, maxLat]`
 * @param {string} options.dir  Where the files are written
 * @param {import("./logger.js").Logger} [options.logger]
 * @returns {Promise<{pbf: string}>} The filtered PBF, for the engine to build from
 */
export const prepareOsm = async ({pbf, bbox, dir, logger = silentLogger}) => {
  const inputs = [pbf].flat().map((file) => path.resolve(file))

  if (!inputs.length) throw new Error("At least one PBF file is required")

  await fs.promises.mkdir(dir, {recursive: true})

  const file = (name) => path.join(path.resolve(dir), name)
  const temporaryFiles = []
  let current = inputs[0]

  const step = async (message, name, args) => {
    logger.info(message)

    const output = file(name)

    temporaryFiles.push(output)
    await runOsmium([...args, "-O", "-o", output])
    current = output
  }

  try {
    if (inputs.length > 1) {
      await step(`Merging ${inputs.length} files`, "merged.osm.pbf", [
        "merge",
        ...inputs,
      ])
    }

    if (bbox) {
      await step("Extracting the area", "area.osm.pbf", [
        "extract",
        "-b",
        bbox.join(","),
        current,
      ])
    }

    await step("Keeping the highways", "highways.osm.pbf", [
      "tags-filter",
      current,
      "w/highway",
    ])

    const sidewalksFile = file("sidewalks.osm.pbf")

    temporaryFiles.push(sidewalksFile)
    logger.info("Listing the sidewalks")

    const ids = await listSidewalkIds(current, sidewalksFile)

    const network = file("network.osm.pbf")

    if (ids.length) {
      const idsFile = file("sidewalk-ids.txt")

      temporaryFiles.push(idsFile)
      await fs.promises.writeFile(idsFile, `${ids.join("\n")}\n`)
      await step(`Removing ${ids.length} sidewalks`, "network.osm.pbf", [
        "removeid",
        current,
        "-i",
        idsFile,
      ])
    } else {
      await fs.promises.copyFile(current, network)
    }

    logger.info("Writing the way tags")

    const tagSets = []
    const tagSetIndex = new Map()
    const wayEntries = []

    await readOsmiumLines(
      ["cat", "-t", "way", "-f", "opl", "-o", "-", network],
      (line) => {
        const way = parseWayLine(line)

        if (!way) return

        const tagSet = TAG_NAMES.map((name) => way.tags[name] || "")
        const key = tagSet.join("\u0000")

        if (!tagSetIndex.has(key)) {
          tagSetIndex.set(key, tagSets.length)
          tagSets.push(tagSet)
        }

        wayEntries.push(way.id, tagSetIndex.get(key))
      }
    )
    await writeWays(file(WAYS_FILE), tagSets, wayEntries)
    logger.info(`${wayEntries.length / 2} ways written to ${WAYS_FILE}`)

    return {pbf: network}
  } finally {
    await Promise.all(
      temporaryFiles
        .filter((temporaryFile) => temporaryFile !== file("network.osm.pbf"))
        .map((temporaryFile) => fs.promises.rm(temporaryFile, {force: true}))
    )
  }
}
