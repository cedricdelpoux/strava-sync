import {describe, expect, it} from "vitest"

import {getAthleteTiles} from "../lib/athlete.js"
import {getRouteTiles} from "../lib/route.js"
import {
  getGains,
  getAllClusters,
  getMaxCluster,
  getMonthly,
  getMaxSquare,
  getTileActivities,
} from "../lib/tiles.js"

const LAT = 43.6

// A straight east-west track, a point every ~80 m
const track = (id, fromLng, toLng) => {
  const steps = Math.round((toLng - fromLng) / 0.001)
  const coordinates = Array.from({length: steps + 1}, (_, i) => [
    fromLng + i * 0.001,
    LAT,
  ])

  return {id, coordinates}
}

describe("getTileActivities", () => {
  it("lists every activity crossing each tile", () => {
    const tileActivities = getTileActivities([
      track("ride", 1.37, 1.5),
      track("walk", 1.4, 1.41),
    ])
    const walkTiles = Object.keys(tileActivities).filter((tile) =>
      tileActivities[tile].includes("walk")
    )

    expect(walkTiles.length > 0).toBe(true)
    walkTiles.forEach((tile) => {
      expect(tileActivities[tile].includes("ride")).toBe(true)
    })
  })
})

// A filled w x h block whose top-left tile is (x, y)
const block = (x, y, w, h) =>
  Array.from({length: w * h}, (_, i) => ({
    x: x + (i % w),
    y: y + Math.floor(i / w),
  }))

const keys = (tiles) => tiles.map(({x, y}) => `${x}-${y}`).sort()

describe("getMaxCluster", () => {
  it("keeps the biggest of two separate blobs", () => {
    const tiles = [...block(0, 0, 3, 3), ...block(10, 10, 5, 5)]

    expect(keys(getMaxCluster(tiles).tiles)).toEqual(keys(block(11, 11, 3, 3)))
    expect(getAllClusters(tiles)).toHaveLength(10)
  })

  it("does not connect blobs touching by a corner only", () => {
    const tiles = [...block(0, 0, 4, 4), ...block(4, 4, 3, 3)]

    expect(keys(getMaxCluster(tiles).tiles)).toEqual(keys(block(1, 1, 2, 2)))
  })

  it("splits the clusters of a ring into isolated tiles", () => {
    const ring = block(0, 0, 5, 5).filter(({x, y}) => x !== 2 || y !== 2)

    // The 4 tiles left touch the hole by a corner only
    expect(getAllClusters(ring)).toHaveLength(4)
    expect(getMaxCluster(ring).tiles).toHaveLength(1)
  })

  it("links the cluster tiles around a hole", () => {
    const tiles = block(0, 0, 7, 7).filter(({x, y}) => x !== 3 || y !== 3)

    // The 3x3 ring around the hole is 8 covered tiles minus the 4 touching it
    expect(keys(getMaxCluster(tiles).tiles)).toEqual(
      keys(
        block(1, 1, 5, 5).filter(
          ({x, y}) => !(Math.abs(x - 3) + Math.abs(y - 3) <= 1)
        )
      )
    )
  })

  it("includes the cluster of the square", () => {
    const tiles = block(0, 0, 5, 5)
    const square = getMaxSquare(tiles)
    const maxCluster = getMaxCluster(tiles)
    const maxKeys = new Set(keys(maxCluster.tiles))

    expect(square.size).toBe(5)
    expect(maxCluster.size).toBe(9)
    expect(maxCluster.tiles).toHaveLength(9)
    expect(keys(square.tiles).filter((key) => maxKeys.has(key))).toHaveLength(9)
  })
})

describe("getGains", () => {
  it("returns the square, all clusters and max cluster gains", () => {
    const before = [{x: 0, y: 0}]
    const after = [...before, {x: 1, y: 0}, {x: 0, y: 1}, {x: 1, y: 1}]

    const gains = getGains(before, after)

    expect(Object.keys(gains)).toEqual([
      "maxSquare",
      "allClusters",
      "maxCluster",
    ])
    expect(gains.maxSquare).toHaveLength(3)
    expect(gains.allClusters).toEqual([])
    expect(gains.maxCluster).toEqual([])
  })
})

describe("getRouteTiles", () => {
  it("marks the tiles that the covered tiles array lacks", () => {
    const route = track("route", 1.395, 1.52)
    const {all} = getRouteTiles(route, [])
    const {all: sameAll, new: newTiles} = getRouteTiles(route, all.slice(0, 2))

    expect(sameAll).toEqual(all)
    expect(newTiles).toEqual(all.slice(2))
  })
})

describe("getMonthly", () => {
  it("returns the gains and the new tiles of the month", () => {
    const old = [{x: 0, y: 0}]
    const added = [
      {x: 1, y: 0},
      {x: 0, y: 1},
      {x: 1, y: 1},
    ]

    const [month] = getMonthly({"2024-02": {old, new: added}})

    expect(month.gains.maxSquare).toHaveLength(3)
    expect(month.gains.allClusters).toEqual([])
    expect(month.new.tiles).toEqual(added)
    expect(month.maxRow.size).toBe(2)
  })

  it("returns the max cluster and what joined it this month", () => {
    const old = block(0, 0, 3, 3)
    const added = block(3, 0, 2, 3)

    const [month] = getMonthly({"2024-02": {old, new: added}})

    expect(month.parts.maxCluster.size).toBe(3)
    // The square takes two of the three tiles of the max cluster
    expect(keys(month.parts.maxCluster.tiles)).toEqual(["1-1"])
    expect(keys(month.gains.maxCluster)).toEqual(["2-1", "3-1"])
    expect(month.parts.maxCluster.outline).toBeDefined()
  })
})

describe("getAthleteTiles", () => {
  it("splits the covered tiles in disjoint parts", () => {
    const tiles = [
      ...block(0, 0, 5, 5),
      ...block(10, 0, 7, 7).filter(({x, y}) => x !== 13 || y !== 3),
      ...block(30, 0, 4, 4),
    ]
    const athlete = getAthleteTiles(tiles, {"2024-01": {old: [], new: tiles}})

    ;[athlete.parts, athlete.monthly[0].parts].forEach((parts) => {
      const all = [
        ...parts.maxSquare.tiles,
        ...parts.maxCluster.tiles,
        ...parts.otherClusters.tiles,
        ...parts.rest.tiles,
      ]

      expect(parts.maxSquare.tiles).toHaveLength(25)
      expect(parts.maxSquare.size).toBe(5)
      expect(parts.maxCluster.tiles.length).toBeGreaterThan(
        parts.otherClusters.tiles.length
      )
      expect(parts.otherClusters.tiles).toHaveLength(4)
      expect(parts.maxCluster.size).toBe(parts.maxCluster.tiles.length)
      expect(parts.rest.outline).toBeDefined()
      expect(keys(all)).toEqual(keys(tiles))
      expect(new Set(keys(all)).size).toBe(all.length)
    })
    expect(athlete.maxRow.size).toBeGreaterThan(0)
    expect(athlete.maxColumn.border).toBeDefined()
  })

  it("counts the square tiles in maxCluster.size only", () => {
    const tiles = block(0, 0, 5, 5)
    const {parts} = getAthleteTiles(tiles, {"2024-01": {old: [], new: tiles}})

    expect(parts.maxCluster.size).toBe(9)
    expect(parts.maxCluster.tiles).toEqual([])
    expect(parts.otherClusters.tiles).toEqual([])
  })
})
