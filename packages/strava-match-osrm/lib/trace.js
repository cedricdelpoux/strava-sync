// Turns the matchings of OSRM into the edges and points of the engine contract

const METERS_PER_LAT = 110574
const METERS_PER_LNG_AT_EQUATOR = 111320
const CELL_DEGREES = 0.0005

const getMetersPerLng = (latitude) =>
  METERS_PER_LNG_AT_EQUATOR * Math.cos((latitude * Math.PI) / 180)

const createDistanceTo = (lines, latitude) => {
  const kx = getMetersPerLng(latitude)
  const ky = METERS_PER_LAT
  const cell = CELL_DEGREES
  const grid = new Map()
  const segments = []

  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [x1, y1] = line[i - 1]
      const [x2, y2] = line[i]
      const segmentIndex =
        segments.push([x1 * kx, y1 * ky, x2 * kx, y2 * ky]) - 1

      for (
        let cx = Math.floor(Math.min(x1, x2) / cell) - 1;
        cx <= Math.floor(Math.max(x1, x2) / cell) + 1;
        cx++
      ) {
        for (
          let cy = Math.floor(Math.min(y1, y2) / cell) - 1;
          cy <= Math.floor(Math.max(y1, y2) / cell) + 1;
          cy++
        ) {
          const key = `${cx},${cy}`

          if (!grid.has(key)) grid.set(key, [])
          grid.get(key).push(segmentIndex)
        }
      }
    }
  }

  return (/** @type {number[]} */ [lng, lat]) => {
    const x = lng * kx
    const y = lat * ky
    let nearest = Infinity

    for (const index of grid.get(
      `${Math.floor(lng / cell)},${Math.floor(lat / cell)}`
    ) || []) {
      const [x1, y1, x2, y2] = segments[index]
      const dx = x2 - x1
      const dy = y2 - y1
      const t = Math.max(
        0,
        Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1))
      )

      nearest = Math.min(nearest, Math.hypot(x - x1 - t * dx, y - y1 - t * dy))
    }

    return nearest
  }
}

const DETOUR_FACTOR = 2
const DETOUR_MARGIN_METERS = 40

const getGpsLengths = (points) => {
  const kx = getMetersPerLng(points[0]?.[1] ?? 0)
  const lengths = [0]

  for (let i = 1; i < points.length; i++) {
    lengths.push(
      lengths[i - 1] +
        Math.hypot(
          (points[i][0] - points[i - 1][0]) * kx,
          (points[i][1] - points[i - 1][1]) * METERS_PER_LAT
        )
    )
  }

  return lengths
}

/**
 * The legs of a matching that go round a barrier: OSRM forces the path
 * through every matched point, so two points a few meters apart that lie on
 * networks which are not connected there get a route of hundreds of meters.
 * @param {any[]} matchings
 * @param {any[]} tracepoints
 * @param {number[][]} points
 */
export const findDetourLegs = (matchings, tracepoints, points) => {
  const lengths = getGpsLengths(points)
  const detours = new Set()

  matchings.forEach((matching, matchingIndex) => {
    const pointsByWaypoint = []

    tracepoints.forEach((tracepoint, i) => {
      if (tracepoint?.matchings_index === matchingIndex) {
        pointsByWaypoint[tracepoint.waypoint_index] = i
      }
    })

    matching.legs.forEach((leg, i) => {
      const from = pointsByWaypoint[i]
      const to = pointsByWaypoint[i + 1]

      if (from === undefined || to === undefined) return

      const gpsLength = lengths[to] - lengths[from]

      if (leg.distance > DETOUR_FACTOR * gpsLength + DETOUR_MARGIN_METERS)
        detours.add(leg)
    })
  })

  return detours
}

/**
 * The edges of a matching, one per run of node pairs of the same way. The legs
 * in `detourLegs` leave a break.
 * @param {any} matching
 * @param {(from: number, to: number, previous?: number) => Promise<number | null>} getWayId
 * @param {Set<any>} [detourLegs]
 * @returns {Promise<{edges: {wayId: number | null, coordinates: number[][]}[], lines: number[][][]}>}
 */
export const getEdges = async (matching, getWayId, detourLegs = new Set()) => {
  const coordinates = matching.geometry.coordinates
  const edges = []
  const lines = []
  let previousWayId
  let offset = 0
  let lastEdge = null

  // Each leg has one node per coordinate, and shares its first one with the last of the previous leg
  for (const leg of matching.legs) {
    const {nodes} = leg.annotation
    const legCoordinates = coordinates.slice(offset, offset + nodes.length)

    offset += nodes.length - 1

    if (detourLegs.has(leg)) {
      lastEdge = null
      continue
    }

    lines.push(legCoordinates)

    for (let i = 0; i < nodes.length - 1; i++) {
      if (nodes[i] === nodes[i + 1]) continue

      const wayId = await getWayId(nodes[i], nodes[i + 1], previousWayId)

      if (lastEdge && lastEdge.wayId === wayId)
        lastEdge.coordinates.push(legCoordinates[i + 1])
      else {
        lastEdge = {
          wayId,
          coordinates: [legCoordinates[i], legCoordinates[i + 1]],
        }
        edges.push(lastEdge)
      }

      previousWayId = wayId ?? previousWayId
    }
  }

  return {edges, lines}
}

/**
 * Which points the engine could match. OSRM drops the points that are close to
 * the previous one (`tidy`) and gives them no tracepoint, so a point without
 * one is matched when it lies within the radius of the matched path.
 * @param {number[][]} points
 * @param {any[]} tracepoints
 * @param {number[][][]} lines
 * @param {number} radius
 */
export const getMatchedPoints = (points, tracepoints, lines, radius) => {
  const getDistanceToPath = createDistanceTo(lines, points[0]?.[1] ?? 0)

  return points.map((point, i) => ({
    matched: Boolean(tracepoints[i]) || getDistanceToPath(point) <= radius,
  }))
}
