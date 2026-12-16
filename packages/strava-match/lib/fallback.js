import {
  MAX_EDGE_GAP,
  createGeo,
  createSegmentGrid,
  projectOnSegment,
} from "./geo.js"
import {stitch, toCollection} from "./pieces.js"
import {DEFAULT_THRESHOLDS} from "./thresholds.js"

const MERGE_GAP = 30
const PATH_GRID_CELL = 50
// Where the next point is expected along the path, from the previous one
const HINT_BEHIND = 50
const HINT_AHEAD = 500
const OFF_HINT_PENALTY = 1000

const toTag = (edge) =>
  edge.gap
    ? {source: "gps"}
    : {source: "matched", kind: edge.kind, isPrivate: edge.isPrivate}

// Breaks between consecutive edges become explicit GPS edges
const addGapEdges = (edges, getDistance) => {
  const pathEdges = []

  edges.forEach((edge, index) => {
    if (index) {
      const previousEnd = edges[index - 1].coordinates.at(-1)
      const start = edge.coordinates[0]

      if (getDistance(previousEnd, start) > MAX_EDGE_GAP) {
        pathEdges.push({gap: true, coordinates: [previousEnd, start]})
      }
    }

    pathEdges.push(edge)
  })

  return pathEdges
}

const createPathIndex = (pathEdges, toMeters) => {
  const segments = []
  const grid = createSegmentGrid(PATH_GRID_CELL, 1)
  let total = 0

  for (const edge of pathEdges) {
    const line = edge.coordinates

    for (let i = 1; i < line.length; i++) {
      const from = toMeters(line[i - 1])
      const to = toMeters(line[i])
      const length = Math.hypot(from[0] - to[0], from[1] - to[1])
      const index =
        segments.push({
          from,
          to,
          start: total,
          length,
          isGap: Boolean(edge.gap),
        }) - 1

      grid.add(from, to, index)
      total += length
    }
  }

  return {segments, grid, total}
}

// The nearest segment, preferring the ones just ahead of the previous point
const projectOnPath = ({segments, grid}, [x, y], hint) => {
  let best = null

  for (const index of grid.getCell(grid.toCell(x), grid.toCell(y))) {
    const {from, to, start, length, isGap} = segments[index]
    const {t, distance} = projectOnSegment(x, y, from, to)
    const arc = start + t * length
    const isAhead = hint - HINT_BEHIND <= arc && arc <= hint + HINT_AHEAD
    const score = distance + (isAhead ? 0 : OFF_HINT_PENALTY)

    if (!best || score < best.score) best = {score, arc, distance, isGap}
  }

  return best
}

// Where each point lands on the path, and whether it is far, on a break or unmatched
const projectPoints = (points, matchedPoints, path, toMeters, maxDistance) => {
  const arcs = []
  const isFlagged = []
  const isHard = []
  let hint = 0

  points.forEach((point, index) => {
    const isUnmatched = matchedPoints ? !matchedPoints[index]?.matched : false
    const projection = projectOnPath(path, toMeters(point), hint)

    if (!projection) {
      arcs.push(null)
      isFlagged.push(true)
      isHard.push(isUnmatched)
      return
    }

    arcs.push(projection.arc)
    hint = projection.arc
    isFlagged.push(
      projection.distance > maxDistance || projection.isGap || isUnmatched
    )
    isHard.push(projection.isGap || isUnmatched)
  })

  return {arcs, isFlagged, isHard}
}

// The arclength ranges where the matched path stays far from the GPS for long
const findFarStretches = (pathEdges, points, geo, thresholds) => {
  const {getDistance, getLength, densify, createDistanceIndex} = geo
  const gpsIndex = createDistanceIndex([points])
  const stretches = []
  let farArcs = []
  let arc = 0

  const flush = () => {
    if (
      farArcs.length &&
      farArcs.at(-1) - farArcs[0] > thresholds.minFallbackLength
    ) {
      stretches.push({start: farArcs[0], end: farArcs.at(-1)})
    }

    farArcs = []
  }

  for (const edge of pathEdges) {
    if (edge.gap) {
      flush()
      arc += getLength(edge.coordinates)
      continue
    }

    const line = edge.coordinates

    for (let i = 1; i < line.length; i++) {
      const length = getDistance(line[i - 1], line[i])

      for (const point of densify([line[i - 1], line[i]])) {
        if (gpsIndex.distance(point) > thresholds.maxDistanceFromGps) {
          farArcs.push(arc)
        } else {
          flush()
        }
      }

      arc += length
    }
  }

  flush()

  return stretches
}

// Runs of flagged points, merged when close, that are on a break or long enough to replace
const buildRuns = (isFlagged, isHard, points, getLength, minFallbackLength) => {
  const runs = []

  for (let i = 0; i < isFlagged.length;) {
    if (!isFlagged[i]) {
      i++
      continue
    }

    let last = i

    while (last + 1 < isFlagged.length && isFlagged[last + 1]) last++

    const previous = runs[runs.length - 1]

    if (previous && getLength(points.slice(previous.last, i + 1)) < MERGE_GAP) {
      previous.last = last
    } else {
      runs.push({first: i, last})
    }

    i = last + 1
  }

  return runs.filter(
    ({first, last}) =>
      isHard.slice(first, last + 1).some(Boolean) ||
      getLength(points.slice(first, last + 1)) > minFallbackLength
  )
}

const buildPieces = (runs, {points, pathEdges, path, arcs, isFlagged, geo}) => {
  const {total} = path
  const line = pathEdges.flatMap((edge) => edge.coordinates)

  const slicePathEdges = (start, end) =>
    geo
      .sliceEdges(pathEdges, start, end)
      .map(({edge, coordinates}) => ({tag: toTag(edge), coordinates}))

  // The arc of the nearest point that stays on the path, looking back or ahead
  const findGoodArc = (from, step) => {
    for (let i = from; i >= 0 && i < points.length; i += step) {
      if (arcs[i] !== null && !isFlagged[i]) return arcs[i]
    }

    return null
  }

  const pieces = []
  let cursor = 0

  for (const {first, last} of runs) {
    const arcBefore = findGoodArc(first - 1, -1)
    const arcAfter = findGoodArc(last + 1, 1)
    const start = arcBefore !== null ? Math.max(cursor, arcBefore) : cursor
    const end = arcAfter !== null ? Math.max(start, arcAfter) : total

    if (start > cursor) pieces.push(...slicePathEdges(cursor, start))

    let gps = points.slice(first, last + 1)

    if (arcBefore !== null) gps = [geo.getPointAt(line, start), ...gps]
    if (arcAfter !== null) gps = [...gps, geo.getPointAt(line, end)]

    pieces.push({tag: {source: "gps"}, coordinates: gps, range: [first, last]})
    cursor = end
  }

  if (cursor < total) pieces.push(...slicePathEdges(cursor, total))

  return pieces
}

/**
 * Replaces the stretches of the matched path that cannot be trusted with the
 * cleaned GPS: the unmatched points, the breaks, and the stretches staying
 * far from the GPS for long. The result is one line, end to end.
 * @param {{wayId: number | string, kind: string, isPrivate: boolean, coordinates: number[][]}[]} edges
 * @param {number[][]} points  The cleaned GPS points, `[lng, lat]`
 * @param {{matched: boolean}[]} [matchedPoints]  One entry per point, all matched by default
 * @param {{maxDistanceFromGps?: number, minFallbackLength?: number}} [options]
 * @returns {import("./pieces.js").Piece[]}
 */
export const getFallbackPieces = (
  edges,
  points,
  matchedPoints,
  {
    maxDistanceFromGps = DEFAULT_THRESHOLDS.maxDistanceFromGps,
    minFallbackLength = DEFAULT_THRESHOLDS.minFallbackLength,
  } = {}
) => {
  const latitude = (points[0] || edges[0]?.coordinates[0] || [0, 0])[1]
  const geo = createGeo(latitude)
  const pathEdges = addGapEdges(edges, geo.getDistance)
  const path = createPathIndex(pathEdges, geo.toMeters)
  const {arcs, isFlagged, isHard} = projectPoints(
    points,
    matchedPoints,
    path,
    geo.toMeters,
    maxDistanceFromGps
  )
  const farStretches = findFarStretches(pathEdges, points, geo, {
    maxDistanceFromGps,
    minFallbackLength,
  })

  arcs.forEach((arc, index) => {
    if (
      arc !== null &&
      farStretches.some(({start, end}) => start <= arc && arc <= end)
    ) {
      isFlagged[index] = true
    }
  })

  const runs = buildRuns(
    isFlagged,
    isHard,
    points,
    geo.getLength,
    minFallbackLength
  )
  const pieces = buildPieces(runs, {
    points,
    pathEdges,
    path,
    arcs,
    isFlagged,
    geo,
  })

  return stitch(pieces, geo)
}

/**
 * The fallback pieces as one FeatureCollection, see `getFallbackPieces`.
 * @param {Parameters<typeof getFallbackPieces>} args
 * @returns {import("./engine.js").MatchedCollection}
 */
export const fallBackToGps = (...args) =>
  toCollection(getFallbackPieces(...args))
