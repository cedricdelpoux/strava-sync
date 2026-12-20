import {
  cellsAlongLine,
  distanceInMeters,
  lngToX,
  latToY,
  lngToXf,
  latToYf,
  xToLng,
  yToLat,
} from "./map.js"
import {roundTo5Decimals} from "./utils.js"
import {getActivityTrack} from "./track.js"

// Beyond this, two consecutive points are a GPS pause (train, ferry...)
// and the tiles between them don't count
const MAX_GAP_METERS = 10000

function getTile({x, y}) {
  return {x, y}
}

function tileKey({x, y}) {
  return `${x}-${y}`
}

function uniqueTiles(tiles) {
  const seen = new Set()
  return tiles.filter((tile) => {
    const key = tileKey(tile)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

function distinctTiles(tiles) {
  const excluded = new Set(tiles.map(tileKey))
  return (tile) => !excluded.has(tileKey(tile))
}

// `size` for the square, `width`/`height` for the max row and column
function tileToCoords({x, y, size = 1, width = size, height = size}) {
  const topLng = xToLng(x)
  const topLat = yToLat(y)
  const bottomLng = xToLng(x + width)
  const bottomLat = yToLat(y + height)

  return [
    [bottomLng, bottomLat],
    [bottomLng, topLat],
    [topLng, topLat],
    [topLng, bottomLat],
    [bottomLng, bottomLat],
  ]
}

function pointsToTiles(points, {detectGaps = false} = {}) {
  const tiles = []

  points.forEach((point, index) => {
    const [lng, lat] = point
    tiles.push(getTile({x: lngToX(lng), y: latToY(lat)}))

    if (index === 0) return

    const prevPoint = points[index - 1]

    // A pause: both recorded points count, the ground between them does not
    if (detectGaps && distanceInMeters(prevPoint, point) > MAX_GAP_METERS) {
      return
    }

    const [prevLng, prevLat] = prevPoint
    const cells = cellsAlongLine(
      lngToXf(prevLng),
      latToYf(prevLat),
      lngToXf(lng),
      latToYf(lat)
    )

    cells.forEach(({x, y}) => tiles.push(getTile({x, y})))
  })

  return uniqueTiles(tiles)
}

// Every activity crossing each tile, not only the first one
function getTileActivities(activities) {
  const tileActivities = {}

  activities.forEach((activity) => {
    const {id} = activity

    pointsToTiles(getActivityTrack(activity).points).forEach((tile) => {
      const key = tileKey(tile)
      if (!tileActivities[key]) tileActivities[key] = []
      tileActivities[key].push(id)
    })
  })

  return tileActivities
}

// Clockwise, so `(dir + 1) % 4` turns right and `(dir + 3) % 4` left
const DIRECTIONS = [
  {dx: 1, dy: 0}, // 0 east
  {dx: 0, dy: 1}, // 1 south
  {dx: -1, dy: 0}, // 2 west
  {dx: 0, dy: -1}, // 3 north
]

// Each tile side: the neighbour whose absence puts it on the boundary, its
// start corner and direction, with the covered tile on the right
const SIDES = [
  {nx: 0, ny: -1, vx: 0, vy: 0, dir: 0}, // north side, runs east
  {nx: 1, ny: 0, vx: 1, vy: 0, dir: 1}, // east side, runs south
  {nx: 0, ny: 1, vx: 1, vy: 1, dir: 2}, // south side, runs west
  {nx: -1, ny: 0, vx: 0, vy: 1, dir: 3}, // west side, runs north
]

function edgeKey({x, y, dir}) {
  return `${x}-${y}-${dir}`
}

// The 4-connected groups of tiles, so each group's holes are its own
function getComponents(tiles) {
  const tilesSet = new Set(tiles.map(tileKey))
  const visited = new Set()
  const components = []

  tiles.forEach((tile) => {
    if (visited.has(tileKey(tile))) return
    visited.add(tileKey(tile))

    const component = []
    const queue = [tile]

    while (queue.length > 0) {
      const {x, y} = queue.pop()
      component.push({x, y})

      DIRECTIONS.forEach(({dx, dy}) => {
        const neighbour = {x: x + dx, y: y + dy}
        const key = tileKey(neighbour)
        if (!tilesSet.has(key) || visited.has(key)) return
        visited.add(key)
        queue.push(neighbour)
      })
    }

    components.push(component)
  })

  return components
}

// Every boundary ring of one group: clockwise rings are outer boundaries,
// counter-clockwise ones are holes
function getRings(component) {
  const tilesSet = new Set(component.map(tileKey))
  const edges = new Map()

  component.forEach(({x, y}) => {
    SIDES.forEach(({nx, ny, vx, vy, dir}) => {
      if (tilesSet.has(tileKey({x: x + nx, y: y + ny}))) return
      const edge = {x: x + vx, y: y + vy, dir}
      edges.set(edgeKey(edge), edge)
    })
  })

  const used = new Set()
  const rings = []

  edges.forEach((_, startKey) => {
    if (used.has(startKey)) return

    const ringEdges = []
    let key = startKey

    // Covered tiles on the right. Each step consumes an edge, so this ends
    while (edges.has(key) && !used.has(key)) {
      used.add(key)

      const edge = edges.get(key)
      ringEdges.push(edge)

      const {dx, dy} = DIRECTIONS[edge.dir]
      const corner = {x: edge.x + dx, y: edge.y + dy}

      // Right, straight, then left: traces diagonal pinches, not across them
      key = [(edge.dir + 1) % 4, edge.dir, (edge.dir + 3) % 4]
        .map((dir) => edgeKey({...corner, dir}))
        .find((candidate) => edges.has(candidate) && !used.has(candidate))
    }

    // Only the corners, not one point per tile edge
    const ring = ringEdges
      .filter((edge, index) => {
        const previous = ringEdges[(index || ringEdges.length) - 1]
        return edge.dir !== previous.dir
      })
      .map(({x, y}) => ({x, y}))

    rings.push(ring)
  })

  return rings
}

// Shoelace formula, exact on integer tile corners
function ringArea(ring) {
  return ring.reduce((area, {x, y}, index) => {
    const next = ring[(index + 1) % ring.length]
    return area + x * next.y - next.x * y
  }, 0)
}

function ringToCoords(ring) {
  // A metre of precision is plenty for 2.4 km tiles
  const coords = ring.map(({x, y}) => [
    roundTo5Decimals(xToLng(x)),
    roundTo5Decimals(yToLat(y)),
  ])

  // Latitude runs opposite to y, so reverse to keep GeoJSON's winding
  coords.reverse()

  return [...coords, coords[0]]
}

// The union of the tiles as GeoJSON MultiPolygon coordinates, holes included
function tilesToOutline(tiles) {
  return getComponents(uniqueTiles(tiles)).map((component) => {
    const rings = getRings(component)
    const outer = rings.filter((ring) => ringArea(ring) > 0)
    const holes = rings.filter((ring) => ringArea(ring) < 0)

    return [...outer, ...holes].map(ringToCoords)
  })
}

// Every tile of an axis-aligned rectangle, both corners included
function runToTiles({from, to}) {
  const tiles = []

  for (let x = from.x; x <= to.x; x++) {
    for (let y = from.y; y <= to.y; y++) {
      tiles.push(getTile({x, y}))
    }
  }

  return tiles
}

// Largest fully covered square, by the classic dynamic program, walking
// the tiles in decreasing x, then decreasing y
function getMaxSquare(tiles) {
  const dp = new Map()
  let maxSquare = {size: 0}

  const sorted = [...tiles].sort((a, b) => b.x - a.x || b.y - a.y)

  sorted.forEach(({x, y}) => {
    const size =
      1 +
      Math.min(
        dp.get(`${x + 1}-${y}`) || 0,
        dp.get(`${x}-${y + 1}`) || 0,
        dp.get(`${x + 1}-${y + 1}`) || 0
      )
    dp.set(`${x}-${y}`, size)

    if (size > maxSquare.size) {
      maxSquare = {x, y, size}
    }
  })

  return {
    size: maxSquare.size,
    tiles: runToTiles({
      from: maxSquare,
      to: {
        x: maxSquare.x + maxSquare.size - 1,
        y: maxSquare.y + maxSquare.size - 1,
      },
    }),
    // As one `size`-wide tile, in the usual grid coordinates
    border: maxSquare,
  }
}

// Longest unbroken run along one axis: `fixed` stays constant, `varying`
// steps by one
function getMaxRun(tiles, {fixed, varying}) {
  const lines = new Map()

  tiles.forEach((tile) => {
    const line = lines.get(tile[fixed]) || new Set()
    line.add(tile[varying])
    lines.set(tile[fixed], line)
  })

  let maxRun = {position: 0, start: 0, size: 0}

  lines.forEach((line, position) => {
    const sorted = [...line].sort((a, b) => a - b)
    let start = sorted[0]

    sorted.forEach((value, index) => {
      // A gap in the line starts a new run
      if (index > 0 && value !== sorted[index - 1] + 1) start = value

      const size = value - start + 1
      if (size > maxRun.size) maxRun = {position, start, size}
    })
  })

  return maxRun
}

// Longest east-west line of consecutive covered tiles: the "max row"
function getMaxRow(tiles) {
  const {
    position: y,
    start: x,
    size,
  } = getMaxRun(tiles, {
    fixed: "y",
    varying: "x",
  })

  return {
    size,
    tiles: runToTiles({from: {x, y}, to: {x: x + size - 1, y}}),
    // As one tile `size` long and one tile thick
    border: {x, y, width: size, height: 1},
  }
}

// Longest north-south line of consecutive covered tiles: the "max column"
function getMaxColumn(tiles) {
  const {
    position: x,
    start: y,
    size,
  } = getMaxRun(tiles, {
    fixed: "x",
    varying: "y",
  })

  return {
    size,
    tiles: runToTiles({from: {x, y}, to: {x, y: y + size - 1}}),
    border: {x, y, width: 1, height: size},
  }
}

// Every covered tile whose four orthogonal neighbours are covered too
function getAllClusters(tiles) {
  const tilesSet = new Set(tiles.map(tileKey))
  const allClusters = []

  tiles.forEach(({x, y}) => {
    if (
      tilesSet.has(`${x - 1}-${y}`) &&
      tilesSet.has(`${x + 1}-${y}`) &&
      tilesSet.has(`${x}-${y - 1}`) &&
      tilesSet.has(`${x}-${y + 1}`)
    ) {
      allClusters.push({x, y})
    }
  })

  return allClusters
}

// Largest 4-connected group of tiles, the first one on ties
function getLargestComponent(tiles) {
  return getComponents(tiles).reduce(
    (largest, group) => (group.length > largest.length ? group : largest),
    []
  )
}

// Largest 4-connected group of all clusters, the square included
function getMaxCluster(tiles) {
  const maxCluster = getLargestComponent(getAllClusters(tiles))

  return {size: maxCluster.length, tiles: maxCluster}
}

function getPart(tiles, extra = {}) {
  return {...extra, tiles, outline: tilesToOutline(tiles)}
}

// The covered tiles split in disjoint parts, as Statshunters does
function getParts(tiles, square, allClusters, fullMaxCluster) {
  const maxClusterTiles = fullMaxCluster.filter(distinctTiles(square.tiles))
  const otherClusters = allClusters.filter(
    distinctTiles([...square.tiles, ...fullMaxCluster])
  )
  const rest = tiles.filter(distinctTiles([...square.tiles, ...allClusters]))

  return {
    maxSquare: getPart(square.tiles, {
      size: square.size,
      border: square.border,
    }),
    maxCluster: getPart(maxClusterTiles, {size: fullMaxCluster.length}),
    otherClusters: getPart(otherClusters),
    rest: getPart(rest),
  }
}

// Max square, max cluster, max row and max column of a set of tiles, with all the clusters
// and the whole max cluster for the gains
function getCoverage(tiles) {
  const square = getMaxSquare(tiles)
  const allClusters = getAllClusters(tiles)
  const fullMaxCluster = getLargestComponent(allClusters)

  return {
    parts: getParts(tiles, square, allClusters, fullMaxCluster),
    maxRow: getMaxRow(tiles),
    maxColumn: getMaxColumn(tiles),
    maxSquare: square,
    allClusters,
    fullMaxCluster,
  }
}

function getGainsBetween(before, after, afterAllClusters, afterMaxCluster) {
  const beforeAllClusters = getAllClusters(before)

  return {
    maxSquare: getMaxSquare(after).tiles.filter(
      distinctTiles(getMaxSquare(before).tiles)
    ),
    allClusters: afterAllClusters.filter(distinctTiles(beforeAllClusters)),
    maxCluster: afterMaxCluster.filter(
      distinctTiles(getLargestComponent(beforeAllClusters))
    ),
  }
}

// The tiles `after` adds to `before`, on whole shapes
function getGains(before, after) {
  const afterAllClusters = getAllClusters(after)

  return getGainsBetween(
    before,
    after,
    afterAllClusters,
    getLargestComponent(afterAllClusters)
  )
}

function getMonthly(tilesByMonth) {
  return Object.keys(tilesByMonth).map((yearMonth) => {
    const {old: oldTiles, new: newTiles} = tilesByMonth[yearMonth]
    const allTiles = [...oldTiles, ...newTiles]
    const {parts, maxRow, maxColumn, allClusters, fullMaxCluster} =
      getCoverage(allTiles)

    return {
      yearMonth,
      year: yearMonth.substring(0, 4),
      month: yearMonth.substring(5, 7),
      parts,
      maxRow,
      maxColumn,
      new: getPart(newTiles),
      gains: getGainsBetween(oldTiles, allTiles, allClusters, fullMaxCluster),
    }
  })
}

export {
  getCoverage,
  getAllClusters,
  getMaxCluster,
  getMaxColumn,
  getMaxRow,
  tilesToOutline,
  getMaxSquare,
  getGains,
  getMonthly,
  uniqueTiles,
  distinctTiles,
  pointsToTiles,
  getTileActivities,
  tileToCoords,
}
