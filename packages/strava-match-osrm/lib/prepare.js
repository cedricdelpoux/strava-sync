import {spawn} from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import readline from "node:readline"

import {prepareOsm} from "strava-match"

import {getBinary, getLuaProfile, PROFILES} from "./binaries.js"
import {createNodeTableBuilder} from "./node-table.js"

export const NODES_FILE = "nodes.bin"
export const DATA_FILE = "map.osrm"

const appendStderr = (stderr, chunk) => (stderr + chunk).slice(-2000)

// Runs a program without a shell, handing the lines it prints to `onLine`
const run = (command, args, onLine) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ["ignore", onLine ? "pipe" : "ignore", "pipe"],
    })
    let stderr = ""

    child.stderr.on("data", (chunk) => (stderr = appendStderr(stderr, chunk)))
    child.on("error", reject)

    if (onLine)
      readline.createInterface({input: child.stdout}).on("line", onLine)

    child.on("close", (code) =>
      code === 0
        ? resolve(undefined)
        : reject(
            new Error(
              `${path.basename(command)} failed (${code}): ${stderr.trim() || "no output"}`
            )
          )
    )
  })

/**
 * Parses a way line of the OPL format, `null` for any other line.
 * @param {string} line
 * @returns {{id: number, nodes: number[]} | null}
 */
export const parseWayNodes = (line) => {
  if (line[0] !== "w") return null

  const fields = line.split(" ")
  const nodes = fields.find((field, i) => i > 0 && field[0] === "N")

  return {
    id: Number(fields[0].slice(1)),
    nodes: nodes
      ? nodes
          .slice(1)
          .split(",")
          .map((node) => Number(node.slice(1)))
      : [],
  }
}

/**
 * Builds the OSRM data of an area. Needs `osmium`, to filter the highways of
 * the area. The OSRM tools are the ones of `@project-osrm/osrm`.
 * @param {object} options
 * @param {string | string[]} options.pbf  One or several `.osm.pbf` files
 * @param {number[]} [options.bbox]  `[minLng, minLat, maxLng, maxLat]`
 * @param {string} options.dir
 * @param {import("strava-match").Logger} [options.logger]
 */
export const prepare = async ({
  pbf,
  bbox,
  dir,
  logger = {info() {}, warn() {}, error() {}},
}) => {
  const folder = path.resolve(dir)
  const {pbf: network} = await prepareOsm({pbf, bbox, dir: folder, logger})

  try {
    logger.info("Writing the table of the nodes of the ways")

    const builder = createNodeTableBuilder()

    await run(
      "osmium",
      ["cat", "-t", "way", "-f", "opl", "-o", "-", network],
      (line) => {
        const way = parseWayNodes(line)

        if (way) builder.add(way.id, way.nodes)
      }
    )

    const {ways, records} = await builder.write(path.join(folder, NODES_FILE))

    logger.info(`${records} nodes of ${ways} ways written to ${NODES_FILE}`)

    for (const profile of PROFILES) {
      const profileDir = path.join(folder, profile)
      const extractInput = path.join(profileDir, "map.osm.pbf")
      const data = path.join(profileDir, DATA_FILE)

      await fs.promises.rm(profileDir, {recursive: true, force: true})
      await fs.promises.mkdir(profileDir, {recursive: true})
      await fs.promises.copyFile(network, extractInput)

      try {
        logger.info(`Extracting the ${profile} profile`)
        await run(getBinary("osrm-extract"), [
          "-p",
          getLuaProfile(profile),
          "-l",
          "ERROR",
          extractInput,
        ])
        logger.info(`Partitioning the ${profile} profile`)
        await run(getBinary("osrm-partition"), ["-l", "ERROR", data])
        logger.info(`Customizing the ${profile} profile`)
        await run(getBinary("osrm-customize"), ["-l", "ERROR", data])
      } finally {
        await fs.promises.rm(extractInput, {force: true})
      }
    }
  } finally {
    await fs.promises.rm(network, {force: true})
  }
}
