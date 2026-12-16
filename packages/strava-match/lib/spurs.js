import {createGeo} from "./geo.js"
import {DEFAULT_THRESHOLDS} from "./thresholds.js"

const OUT_AND_BACK_TIP_GAP = 15
const REVERSE_TOLERANCE = 6
const MAX_TIP_LENGTH = 20
const MIN_OUTBOUND_LENGTH = 5
const MAX_PARALLEL_DISTANCE = 10
const MAX_LATERAL_DISTANCE = 25
const REACH_TOLERANCE = 10
const JUNCTION_RADIUS = 30
const MAX_RUN_GAP_POINTS = 3

const flatten = (edges) => edges.flatMap((edge) => edge.coordinates)

/**
 * Cuts every out-and-back of the matched path to the farthest point the GPS
 * reaches along it: one the GPS does not enter is dropped, one it follows to
 * its tip stays whole.
 * @param {{wayId: number | string, coordinates: number[][]}[]} edges
 * @param {number[][]} gps  The GPS points, `[lng, lat]`
 * @param {{minOutAndBackLength?: number}} [options]
 */
export const trimOutAndBacks = (
  edges,
  gps,
  {minOutAndBackLength = DEFAULT_THRESHOLDS.minOutAndBackLength} = {}
) => {
  if (edges.length < 2 || gps.length === 0) return edges

  const geo = createGeo(edges[0].coordinates[0][1])
  const {getDistance, getLength, projectOnLine, getPointAt} = geo

  const isReversed = (a, b) => {
    const aLine = a.coordinates
    const bLine = b.coordinates

    if (!(
      getDistance(aLine[0], bLine[bLine.length - 1]) < REVERSE_TOLERANCE &&
      getDistance(aLine[aLine.length - 1], bLine[0]) < REVERSE_TOLERANCE
    )) {
      return false
    }

    // The same way, or a parallel one
    return (
      a.wayId === b.wayId ||
      getDistance(aLine[aLine.length >> 1], bLine[bLine.length >> 1]) <
        MAX_PARALLEL_DISTANCE
    )
  }

  const findOutAndBacks = () => {
    const edgeCount = edges.length
    const found = []

    for (let k = 0; k < edgeCount - 1;) {
      let hit = null

      // Up to two short edges at the tip, between the outbound and return halves
      for (let core = 0; core < 3; core++) {
        const outLast = k
        const returnFirst = k + 1 + core

        if (returnFirst >= edgeCount) break
        if (
          core &&
          getLength(flatten(edges.slice(k + 1, returnFirst))) > MAX_TIP_LENGTH
        )
          break

        const tip = edges[outLast].coordinates
        const back = edges[returnFirst].coordinates

        if (
          isReversed(edges[outLast], edges[returnFirst]) &&
          getDistance(tip[tip.length - 1], back[0]) < OUT_AND_BACK_TIP_GAP
        ) {
          hit = {outLast, returnFirst}
          break
        }
      }

      if (!hit) {
        k++
        continue
      }

      let first = hit.outLast
      let last = hit.returnFirst

      while (
        first - 1 >= 0 &&
        last + 1 < edgeCount &&
        isReversed(edges[first - 1], edges[last + 1])
      ) {
        first--
        last++
      }

      found.push({
        first,
        outLast: hit.outLast,
        returnFirst: hit.returnFirst,
        last,
      })
      k = last + 1
    }

    return found
  }

  // The deepest point of the GPS runs travelling along the outbound line from its junction
  const getGpsReach = (outbound) => {
    const runs = []
    let current = []

    gps.forEach((point, index) => {
      const {arc: depth, distance: lateral} = projectOnLine(point, outbound)

      if (lateral > MAX_LATERAL_DISTANCE) return

      if (
        current.length &&
        index - current[current.length - 1].index > MAX_RUN_GAP_POINTS
      ) {
        runs.push(current)
        current = []
      }

      current.push({index, depth})
    })

    if (current.length) runs.push(current)

    return Math.max(
      0,
      ...runs
        .filter(
          (run) => Math.min(...run.map(({depth}) => depth)) <= JUNCTION_RADIUS
        )
        .map((run) => Math.max(...run.map(({depth}) => depth)))
    )
  }

  const sliceToEdges = (list, start, end) =>
    geo
      .sliceEdges(list, start, end)
      .map(({edge, coordinates}) => ({...edge, coordinates}))

  const trimmed = []
  let position = 0

  for (const {first, outLast, returnFirst, last} of findOutAndBacks()) {
    trimmed.push(...edges.slice(position, first))
    position = last + 1

    const outEdges = edges.slice(first, outLast + 1)
    const returnEdges = edges.slice(returnFirst, last + 1)
    const outbound = flatten(outEdges)
    const back = flatten(returnEdges)
    const outboundLength = getLength(outbound)

    if (outboundLength < MIN_OUTBOUND_LENGTH) {
      trimmed.push(...edges.slice(first, last + 1))
      continue
    }

    const depth = getGpsReach(outbound)

    if (depth >= outboundLength - REACH_TOLERANCE) {
      trimmed.push(...edges.slice(first, last + 1))
      continue
    }

    if (depth < minOutAndBackLength) continue

    const tip = getPointAt(outbound, depth)
    const {arc: returnStart} = projectOnLine(tip, back)
    const shortenedOut = sliceToEdges(outEdges, 0, depth)
    const shortenedBack = sliceToEdges(
      returnEdges,
      returnStart,
      getLength(back)
    )

    if (shortenedOut.length && shortenedBack.length) {
      const lastOut = shortenedOut[shortenedOut.length - 1]
      const firstBack = shortenedBack[0]

      shortenedOut[shortenedOut.length - 1] = {
        ...lastOut,
        coordinates: [...lastOut.coordinates.slice(0, -1), tip],
      }
      shortenedBack[0] = {
        ...firstBack,
        coordinates: [tip, ...firstBack.coordinates.slice(1)],
      }
    }

    trimmed.push(...shortenedOut, ...shortenedBack)
  }

  trimmed.push(...edges.slice(position))

  return trimmed
}
