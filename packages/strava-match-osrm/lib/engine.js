import path from "node:path"

import {PROFILES} from "./binaries.js"
import {NODES_FILE, DATA_FILE} from "./prepare.js"
import {openNodeTable} from "./node-table.js"
import {findDetourLegs, getEdges, getMatchedPoints} from "./trace.js"

/** @typedef {import("strava-match").Logger} Logger */
/** @typedef {import("strava-match").Engine} Engine */

const DEFAULT_RADIUS = 15
const NOISY_RADIUS = 30

/**
 * The OSRM engine of `strava-match`.
 * @param {object} options
 * @param {string} [options.dir]  The folder `prepare` wrote
 * @param {Logger} [options.logger]
 * @returns {Promise<Engine>}
 */
export const createEngine = async ({
  dir = ".strava-match-osrm",
  logger = {info() {}, warn() {}, error() {}},
} = {}) => {
  const folder = path.resolve(dir)
  const instances = new Map()
  let nodeTable = null

  // OSRM is loaded when a match needs it, as it holds a lot of memory
  const getOsrm = async (profile) => {
    if (!PROFILES.includes(profile))
      throw new Error(`Unknown profile ${profile}`)

    if (!instances.has(profile)) {
      const {default: OSRM} = await import("@project-osrm/osrm")

      logger.info(`Loading the ${profile} profile of OSRM`)

      instances.set(
        profile,
        new OSRM({
          path: path.join(folder, profile, DATA_FILE),
          algorithm: "MLD",
          mmap_memory: true,
          max_locations_map_matching: 1000000,
        })
      )
    }

    return instances.get(profile)
  }

  const getNodeTable = async () =>
    (nodeTable ??= await openNodeTable(path.join(folder, NODES_FILE)))

  return {
    dir: folder,

    async match({points, profile, noisy = false}) {
      const osrm = await getOsrm(profile)
      const nodeTable = await getNodeTable()
      const radius = noisy ? NOISY_RADIUS : DEFAULT_RADIUS
      const response = await new Promise((resolve, reject) =>
        osrm.match(
          {
            coordinates: points,
            radiuses: points.map(() => radius),
            tidy: true,
            annotations: ["nodes"],
            overview: "full",
            geometries: "geojson",
            gaps: "split",
            steps: false,
          },
          (error, response) => (error ? reject(error) : resolve(response))
        )
      )
      const detourLegs = findDetourLegs(
        response.matchings,
        response.tracepoints,
        points
      )
      const edges = []
      const lines = []

      for (const matching of response.matchings) {
        const parts = await getEdges(matching, nodeTable.getWayId, detourLegs)

        edges.push(...parts.edges)
        lines.push(...parts.lines)
      }

      return {
        edges,
        points: getMatchedPoints(points, response.tracepoints, lines, radius),
      }
    },

    async close() {
      instances.clear()
      await nodeTable?.close()
      nodeTable = null
    },
  }
}
