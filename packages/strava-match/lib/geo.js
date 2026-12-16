const METERS_PER_DEGREE = 111320

export const MAX_EDGE_GAP = 0.5
export const DENSIFY_STEP = 5
export const MIN_SLICE_LENGTH = 0.01
export const JOIN_TOLERANCE = 0.01

/**
 * The nearest point of the segment `a`-`b` to `(x, y)`, all in meters.
 * `t` is its position along the segment, from 0 to 1.
 */
export const projectOnSegment = (x, y, a, b) => {
  const [ax, ay] = a
  const dx = b[0] - ax
  const dy = b[1] - ay
  const squaredLength = dx * dx + dy * dy || 1
  const t = Math.max(
    0,
    Math.min(1, ((x - ax) * dx + (y - ay) * dy) / squaredLength)
  )

  return {
    t,
    distance: Math.hypot(x - ax - t * dx, y - ay - t * dy),
    length: Math.sqrt(squaredLength),
  }
}

/** Square cells holding the items of the segments that cross them, in meters */
export const createSegmentGrid = (cellSize, margin = 0) => {
  const cells = new Map()
  const toCell = (meters) => Math.floor(meters / cellSize)

  return {
    toCell,

    add(a, b, item) {
      const lastX = toCell(Math.max(a[0], b[0])) + margin
      const lastY = toCell(Math.max(a[1], b[1])) + margin

      for (
        let cellX = toCell(Math.min(a[0], b[0])) - margin;
        cellX <= lastX;
        cellX++
      ) {
        for (
          let cellY = toCell(Math.min(a[1], b[1])) - margin;
          cellY <= lastY;
          cellY++
        ) {
          const key = `${cellX},${cellY}`

          if (!cells.has(key)) cells.set(key, [])
          cells.get(key).push(item)
        }
      }
    },

    getCell: (cellX, cellY) => cells.get(`${cellX},${cellY}`) || [],
  }
}

/**
 * Flat-earth helpers in meters, scaled at one latitude: precise enough for the
 * few kilometers of an activity, and much faster than haversine.
 * @param {number} latitude
 */
export const createGeo = (latitude) => {
  const metersPerLng = METERS_PER_DEGREE * Math.cos((latitude * Math.PI) / 180)
  const metersPerLat = METERS_PER_DEGREE

  const toMeters = (point) => [point[0] * metersPerLng, point[1] * metersPerLat]

  const getDistance = (a, b) =>
    Math.hypot((a[0] - b[0]) * metersPerLng, (a[1] - b[1]) * metersPerLat)

  const getLength = (line) => {
    let total = 0

    for (let i = 1; i < line.length; i++) {
      total += getDistance(line[i - 1], line[i])
    }

    return total
  }

  // The angle at the vertex between vertex->a and vertex->b, in degrees
  const getAngleDegrees = (a, vertex, b) => {
    const ax = (a[0] - vertex[0]) * metersPerLng
    const ay = (a[1] - vertex[1]) * metersPerLat
    const bx = (b[0] - vertex[0]) * metersPerLng
    const by = (b[1] - vertex[1]) * metersPerLat
    const norm = Math.hypot(ax, ay) * Math.hypot(bx, by)

    if (norm === 0) return 0

    const cos = Math.max(-1, Math.min(1, (ax * bx + ay * by) / norm))

    return (Math.acos(cos) * 180) / Math.PI
  }

  // The arclength along the line of its nearest point to the point, and that distance
  const projectOnLine = (point, line) => {
    const [x, y] = toMeters(point)
    let nearest = {arc: 0, distance: 1e9}
    let arc = 0

    for (let i = 1; i < line.length; i++) {
      const {t, distance, length} = projectOnSegment(
        x,
        y,
        toMeters(line[i - 1]),
        toMeters(line[i])
      )

      if (distance < nearest.distance) {
        nearest = {arc: arc + t * length, distance}
      }

      arc += length
    }

    return nearest
  }

  const getPointAt = (line, arc) => {
    let walked = 0

    for (let i = 1; i < line.length; i++) {
      const from = line[i - 1]
      const to = line[i]
      const length = getDistance(from, to)

      if (walked + length >= arc && length) {
        const t = (arc - walked) / length

        return [
          from[0] + t * (to[0] - from[0]),
          from[1] + t * (to[1] - from[1]),
        ]
      }

      walked += length
    }

    return [...line[line.length - 1]]
  }

  // The part of the line between two arclengths
  const sliceLine = (line, start, end) => {
    const slice = [getPointAt(line, start)]
    let arc = 0

    for (let i = 1; i < line.length; i++) {
      const next = arc + getDistance(line[i - 1], line[i])

      if (start < next && next < end && arc < next) slice.push([...line[i]])

      arc = next
    }

    slice.push(getPointAt(line, end))

    return slice
  }

  /**
   * The part of the edges between two arclengths of their concatenation, as
   * `{edge, coordinates}`. The jump between two edges counts in the arclength
   * only with `countJumps`.
   */
  const sliceEdges = (edges, start, end, {countJumps = false} = {}) => {
    const slices = []
    let arc = 0
    let previousEnd = null

    for (const edge of edges) {
      const line = edge.coordinates

      if (countJumps && previousEnd) arc += getDistance(previousEnd, line[0])

      previousEnd = line[line.length - 1]

      const length = getLength(line)
      const lo = Math.max(start, arc) - arc
      const hi = Math.min(end, arc + length) - arc

      arc += length

      if (hi - lo <= MIN_SLICE_LENGTH) continue

      const isWhole = lo <= MIN_SLICE_LENGTH && hi >= length - MIN_SLICE_LENGTH

      slices.push({
        edge,
        coordinates: isWhole ? [...line] : sliceLine(line, lo, hi),
      })
    }

    return slices
  }

  const densify = (line) => {
    const dense = [line[0]]

    for (let i = 1; i < line.length; i++) {
      const from = line[i - 1]
      const to = line[i]
      const count = Math.max(1, Math.ceil(getDistance(from, to) / DENSIFY_STEP))

      for (let step = 1; step <= count; step++) {
        dense.push([
          from[0] + ((to[0] - from[0]) * step) / count,
          from[1] + ((to[1] - from[1]) * step) / count,
        ])
      }
    }

    return dense
  }

  // The distance from a point to the nearest segment of the lines
  const createDistanceIndex = (lines, cellSize = 100) => {
    const grid = createSegmentGrid(cellSize)

    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        const from = toMeters(line[i - 1])
        const to = toMeters(line[i])

        grid.add(from, to, [from, to])
      }
    }

    return {
      distance(point) {
        const [x, y] = toMeters(point)
        const cellX = grid.toCell(x)
        const cellY = grid.toCell(y)
        let nearest = 1e9

        for (
          let ring = 0;
          ring < 60 && nearest > (ring - 1) * cellSize;
          ring++
        ) {
          for (let i = cellX - ring; i <= cellX + ring; i++) {
            for (let j = cellY - ring; j <= cellY + ring; j++) {
              if (Math.max(Math.abs(i - cellX), Math.abs(j - cellY)) !== ring)
                continue

              for (const [from, to] of grid.getCell(i, j)) {
                nearest = Math.min(
                  nearest,
                  projectOnSegment(x, y, from, to).distance
                )
              }
            }
          }
        }

        return nearest
      },
    }
  }

  return {
    toMeters,
    getDistance,
    getLength,
    getAngleDegrees,
    projectOnLine,
    getPointAt,
    sliceLine,
    sliceEdges,
    densify,
    createDistanceIndex,
  }
}
