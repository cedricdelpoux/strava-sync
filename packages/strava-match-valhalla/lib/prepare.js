import {spawn} from "node:child_process"
import fs from "node:fs"
import path from "node:path"

import {prepareOsm} from "strava-match"

import {
  ACTOR_SCRIPT,
  CONFIG_FILE,
  MISSING_MODULE_EXIT,
  appendStderr,
  toSpawnError,
} from "./python.js"
import {MAX_POINTS} from "./trace.js"

const TRACE_LIMITS = {
  max_shape: MAX_POINTS,
  max_distance: 500000,
  max_search_radius: 200,
  max_gps_accuracy: 200,
}
const EMPTY_PATHS = [
  "timezone",
  "landmarks",
  "traffic_extract",
  "transit_dir",
  "transit_feeds_dir",
]

// Runs a program without a shell and returns what it printed, or null when
// pyvalhalla is missing
const run = (command, args, {isPython = false} = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(command, args, {stdio: ["ignore", "pipe", "pipe"]})
    let stdout = ""
    let stderr = ""

    child.stdout.on("data", (chunk) => (stdout += chunk))
    child.stderr.on("data", (chunk) => (stderr = appendStderr(stderr, chunk)))
    child.on("error", (error) =>
      reject(isPython ? toSpawnError(command, error) : error)
    )
    child.on("close", (code) => {
      if (code === 0) return resolve(stdout)

      if (isPython && code === MISSING_MODULE_EXIT) return resolve(null)

      reject(
        new Error(
          `${path.basename(command)} failed (${code}): ${stderr.trim() || "no output"}`
        )
      )
    })
  })

const getConfig = async (python, tiles) => {
  const output = await run(python, [ACTOR_SCRIPT, "info", tiles], {
    isPython: true,
  })

  if (output === null) return null

  return JSON.parse(output)
}

/**
 * Builds the Valhalla tiles of an area. Needs `osmium`, and `pyvalhalla` to
 * build the tiles: without it, everything but the tiles is written.
 * @param {object} options
 * @param {string | string[]} options.pbf  One or several `.osm.pbf` files
 * @param {number[]} [options.bbox]  `[minLng, minLat, maxLng, maxLat]`
 * @param {string} options.dir
 * @param {import("strava-match").Logger} [options.logger]
 * @param {string} [options.python]  The Python with pyvalhalla
 */
export const prepare = async ({
  pbf,
  bbox,
  dir,
  logger = {info() {}, warn() {}, error() {}},
  python = "python3",
}) => {
  const folder = path.resolve(dir)
  const {pbf: network} = await prepareOsm({pbf, bbox, dir: folder, logger})
  const tiles = path.join(folder, "tiles")
  const configFile = path.join(folder, CONFIG_FILE)
  // get_config resolves the tile folder, so it has to exist
  await fs.promises.mkdir(tiles, {recursive: true})

  const info = await getConfig(python, tiles)
  const config = info?.config ?? {mjolnir: {tile_dir: tiles}}

  config.mjolnir.admin = path.join(folder, "admins.sqlite")

  for (const key of EMPTY_PATHS) config.mjolnir[key] = ""

  config.service_limits ??= {}
  config.service_limits.trace = {
    ...config.service_limits.trace,
    ...TRACE_LIMITS,
  }
  await fs.promises.writeFile(configFile, JSON.stringify(config, null, 2))

  if (!info) {
    logger.warn(
      `pyvalhalla is not installed for ${python}, so the tiles are not built. Build them from ${network} with your own Valhalla, for instance with the valhalla Docker image (valhalla_build_config, then valhalla_build_tiles), or run \`${python} -m pip install pyvalhalla\` and prepare again. The ways and the configuration are in ${folder}`
    )

    return
  }

  for (const tool of ["valhalla_build_admins", "valhalla_build_tiles"]) {
    logger.info(`Running ${tool}`)
    await run(path.join(info.home, "bin", tool), ["-c", configFile, network])
  }

  await fs.promises.rm(network, {force: true})
}
