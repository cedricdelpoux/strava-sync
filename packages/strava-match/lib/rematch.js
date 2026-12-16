import {JOIN_TOLERANCE, MAX_EDGE_GAP, createGeo} from "./geo.js"
import {stitch, toCollection} from "./pieces.js"
import {trimOutAndBacks} from "./spurs.js"

// The length of GPS added on each side of a stretch, so the engine sees where
// the path comes from and where it goes
const REMATCH_MARGIN = 100
const MIN_LENGTH_FACTOR = 0.8
const MAX_LENGTH_FACTOR = 1.2

// The index reached by walking the points from `index` until the margin is covered
const findMarginIndex = (points, index, step, getDistance) => {
  let length = 0
  let reached = index

  while (
    reached + step >= 0 &&
    reached + step < points.length &&
    length < REMATCH_MARGIN
  ) {
    length += getDistance(points[reached], points[reached + step])
    reached += step
  }

  return reached
}

// The edges as one line, with the arclength ranges of its breaks
const buildLine = (edges, {getDistance, getLength}) => {
  const line = []
  const breaks = []
  let arc = 0

  edges.forEach((edge, index) => {
    if (index) {
      const jump = getDistance(line[line.length - 1], edge.coordinates[0])

      if (jump > MAX_EDGE_GAP) breaks.push({start: arc, end: arc + jump})

      arc += jump
    }

    line.push(...edge.coordinates)
    arc += getLength(edge.coordinates)
  })

  return {line, breaks, length: arc}
}

/**
 * Tries to match again each GPS piece of the output, with the engine told
 * that the points are noisy, and keeps the result only when all of these hold,
 * so the piece stays the GPS otherwise:
 * 1. no point of the stretch is unmatched, and the part of the new path
 *    between the junction points has no break;
 * 2. that part, with the joins to the junction points, stays within
 *    `maxDistanceFromGps` of the GPS everywhere;
 * 3. its length is close to the length of the GPS stretch it replaces.
 * The new path is cut at the projections of the junction points, so it joins
 * the pieces on each side with no gap, like a GPS piece does.
 */
export const rematchGpsPieces = async (
  pieces,
  {points, profile, engine, addTrailKinds, logger, thresholds}
) => {
  const geo = createGeo(points[0]?.[1] ?? 0)
  const {getDistance, getLength, projectOnLine, densify, createDistanceIndex} =
    geo
  const stats = {tried: 0, accepted: 0, rejected: {}}
  const reject = (reason) => {
    stats.rejected[reason] = (stats.rejected[reason] || 0) + 1

    return null
  }

  const rematchPiece = async (piece, index) => {
    const [first, last] = piece.range
    const marginStart = findMarginIndex(points, first, -1, getDistance)
    const marginEnd = findMarginIndex(points, last, 1, getDistance)
    const anchoredPoints = points.slice(marginStart, marginEnd + 1)
    const junctionStart = index > 0 ? piece.coordinates[0] : null
    const junctionEnd =
      index < pieces.length - 1
        ? piece.coordinates[piece.coordinates.length - 1]
        : null

    stats.tried++

    let result

    try {
      result = await engine.match({
        points: anchoredPoints,
        profile,
        noisy: true,
      })

      if (result.points?.length !== anchoredPoints.length) {
        throw new Error(
          `The engine returned ${result.points?.length} points for ${anchoredPoints.length}`
        )
      }
    } catch (error) {
      logger.warn(`Second pass kept the GPS: ${error.message}`)

      return reject("error")
    }

    if (
      result.points
        .slice(first - marginStart, last - marginStart + 1)
        .some(({matched}) => !matched)
    ) {
      return reject("unmatched")
    }

    const edges = trimOutAndBacks(
      addTrailKinds(result.edges.filter((edge) => edge.coordinates.length > 1)),
      anchoredPoints,
      thresholds
    )

    if (!edges.length) return reject("unmatched")

    const {line, breaks, length: lineLength} = buildLine(edges, geo)
    const start = junctionStart ? projectOnLine(junctionStart, line).arc : 0
    const end = junctionEnd ? projectOnLine(junctionEnd, line).arc : lineLength

    if (end <= start) return reject("length")

    if (breaks.some((gap) => gap.end > start && gap.start < end)) {
      return reject("unmatched")
    }

    const matchedPieces = geo
      .sliceEdges(edges, start, end, {countJumps: true})
      .map(({edge, coordinates}) => ({
        tag: {source: "matched", kind: edge.kind, isPrivate: edge.isPrivate},
        coordinates,
      }))

    if (!matchedPieces.length) return reject("length")

    const candidate = [
      ...(junctionStart ? [junctionStart] : []),
      ...matchedPieces.flatMap(({coordinates}) => coordinates),
      ...(junctionEnd ? [junctionEnd] : []),
    ]
    const gpsIndex = createDistanceIndex([piece.coordinates])

    if (
      densify(candidate).some(
        (point) => gpsIndex.distance(point) > thresholds.maxDistanceFromGps
      )
    ) {
      return reject("far")
    }

    const ratio = getLength(candidate) / getLength(piece.coordinates)

    if (ratio < MIN_LENGTH_FACTOR || ratio > MAX_LENGTH_FACTOR) {
      return reject("length")
    }

    stats.accepted++

    const firstLine = matchedPieces[0].coordinates

    if (
      junctionStart &&
      getDistance(junctionStart, firstLine[0]) > JOIN_TOLERANCE
    ) {
      firstLine.unshift(junctionStart)
    }

    const lastLine = matchedPieces[matchedPieces.length - 1].coordinates

    if (
      junctionEnd &&
      getDistance(junctionEnd, lastLine[lastLine.length - 1]) > JOIN_TOLERANCE
    ) {
      lastLine.push(junctionEnd)
    }

    return matchedPieces
  }

  const replaced = []

  for (const [index, piece] of pieces.entries()) {
    const matchedPieces =
      piece.tag.source === "gps" && piece.range
        ? await rematchPiece(piece, index)
        : null

    if (matchedPieces) replaced.push(...matchedPieces)
    else replaced.push(piece)
  }

  if (stats.tried) {
    const rejected = Object.entries(stats.rejected)
      .map(([reason, count]) => `${count} ${reason}`)
      .join(", ")

    logger.debug?.(
      `Second pass: ${stats.tried} tried, ${stats.accepted} accepted` +
        (rejected ? `, rejected: ${rejected}` : "")
    )
  }

  return {collection: toCollection(stitch(replaced, geo)), stats}
}
