import {decodePolyline} from "./polyline.js"

// service_limits.trace.max_shape, which `prepare` writes in the configuration
export const MAX_POINTS = 20000
const OVERLAP_POINTS = 200
const DEFAULT_TRACE_OPTIONS = {
  turn_penalty_factor: 200,
  search_radius: 25,
  gps_accuracy: 10,
}
// A higher turn penalty since fewer points hold a turn
const NOISY_TRACE_OPTIONS = {
  turn_penalty_factor: 300,
  search_radius: 50,
  gps_accuracy: 25,
}
const COSTINGS = {
  foot: {
    costing: "pedestrian",
    costing_options: {pedestrian: {max_hiking_difficulty: 6}},
  },
  bicycle: {
    costing: "bicycle",
    costing_options: {bicycle: {bicycle_type: "Hybrid"}},
  },
}
// Only what the mapping reads, the response of a long trace is big
const ATTRIBUTES = [
  "edge.way_id",
  "edge.begin_shape_index",
  "edge.end_shape_index",
  "shape",
  "matched.type",
  "matched.edge_index",
]

/**
 * The matching options of a request: the points the core says are noisy get
 * a wider search radius and a higher tolerance.
 */
export const getTraceOptions = (noisy = false) =>
  noisy ? NOISY_TRACE_OPTIONS : DEFAULT_TRACE_OPTIONS

export const buildRequest = (points, profile, noisy = false) => ({
  ...COSTINGS[profile],
  shape: points.map(([lng, lat]) => ({lat, lon: lng})),
  shape_match: "map_snap",
  trace_options: getTraceOptions(noisy),
  filters: {attributes: ATTRIBUTES, action: "include"},
})

/**
 * Maps a `trace_attributes` response to the edges and the points of the
 * contract. `edgeIndexes` tells which edge each point is on, for the joins.
 */
export const mapResponse = (response, count) => {
  const matchedPoints = response.matched_points || []

  if (matchedPoints.length !== count) {
    throw new Error(
      `Valhalla matched ${matchedPoints.length} points out of ${count}`
    )
  }

  const shape = decodePolyline(response.shape || "")

  return {
    edges: (response.edges || []).map((edge) => ({
      wayId: edge.way_id,
      coordinates: shape.slice(
        edge.begin_shape_index,
        edge.end_shape_index + 1
      ),
    })),
    points: matchedPoints.map((point) => ({
      matched: point.type !== "unmatched",
    })),
    edgeIndexes: matchedPoints.map((point) => point.edge_index),
  }
}

const sameEdge = (a, b) =>
  a.wayId === b.wayId &&
  a.coordinates.length === b.coordinates.length &&
  a.coordinates.every(
    (point, i) =>
      point[0] === b.coordinates[i][0] && point[1] === b.coordinates[i][1]
  )

// The edge of the nearest matched point from `index`, looking forward first
const findEdgeIndex = (edgeIndexes, index) => {
  for (let i = index; i < edgeIndexes.length; i++) {
    if (edgeIndexes[i] !== undefined) return edgeIndexes[i]
  }

  for (let i = index - 1; i >= 0; i--) {
    if (edgeIndexes[i] !== undefined) return edgeIndexes[i]
  }

  return undefined
}

// Each chunk keeps what is between the middles of its overlaps
const assemble = (chunks, overlap) => {
  const edges = []
  const points = []

  chunks.forEach((chunk, i) => {
    const first = i ? Math.floor(overlap / 2) : 0
    const last =
      i < chunks.length - 1
        ? chunk.points.length - Math.ceil(overlap / 2)
        : chunk.points.length
    const fromEdge = i ? findEdgeIndex(chunk.edgeIndexes, first) : 0
    const toEdge =
      i < chunks.length - 1
        ? findEdgeIndex(chunk.edgeIndexes, last - 1)
        : chunk.edges.length - 1
    const kept = chunk.edges.slice(
      fromEdge ?? 0,
      (toEdge ?? chunk.edges.length - 1) + 1
    )

    if (edges.length && kept.length && sameEdge(edges.at(-1), kept[0])) {
      kept.shift()
    }

    edges.push(...kept)
    points.push(...chunk.points.slice(first, last))
  })

  return {edges, points}
}

/**
 * Matches the points through `send`, in chunks that overlap when there are
 * more of them than Valhalla accepts, and joins the chunks.
 */
export const matchPoints = async ({
  points,
  profile,
  noisy,
  send,
  maxPoints = MAX_POINTS,
}) => {
  const overlap = Math.min(OVERLAP_POINTS, Math.floor(maxPoints / 4))
  const chunks = []

  for (let start = 0; ; start += maxPoints - overlap) {
    const chunk = points.slice(start, start + maxPoints)

    chunks.push(
      mapResponse(await send(buildRequest(chunk, profile, noisy)), chunk.length)
    )

    if (start + maxPoints >= points.length) break
  }

  return assemble(chunks, overlap)
}
