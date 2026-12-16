import {describe, expect, it} from "vitest"

import {cleanSpikes} from "../index.js"
import {at, lineLength, toMeters, walk} from "./helpers.js"

const cumulative = (points) => {
  const distances = [0]

  for (let i = 1; i < points.length; i++) {
    distances.push(distances[i - 1] + lineLength([points[i - 1], points[i]]))
  }

  return distances
}

describe("cleanSpikes", () => {
  it("removes a spike that the distance stream also records", () => {
    const points = walk([0, 0], [400, 0], 10)
    const spike = points.length >> 1

    points[spike] = at(200, 150)

    const {kept, removed} = cleanSpikes(points, cumulative(points))

    expect(removed).toContain(spike)
    expect(removed.length).toBeLessThanOrEqual(8)
    expect(kept).toHaveLength(points.length - removed.length)
    expect(kept.every((i) => Math.abs(toMeters(points[i])[1]) < 1)).toBe(true)
  })

  it("removes a group of several points", () => {
    const points = walk([0, 0], [400, 0], 10)

    points[20] = at(200, 140)
    points[21] = at(205, 150)
    points[22] = at(210, 140)

    const {kept} = cleanSpikes(points, cumulative(points))

    expect([20, 21, 22].some((i) => kept.includes(i))).toBe(false)
    expect(kept.every((i) => Math.abs(toMeters(points[i])[1]) < 1)).toBe(true)
  })

  it("keeps a jump the distance stream does not record", () => {
    const points = walk([0, 0], [400, 0], 10)

    points[20] = at(200, 150)

    expect(
      cleanSpikes(
        points,
        walk([0, 0], [400, 0], 10).map((_, i) => i * 10)
      ).removed
    ).toEqual([])
  })

  it("keeps a slow and irregular genuine bend", () => {
    const points = [
      ...walk([0, 0], [100, 0], 10),
      ...walk([103, 6], [108, 18], 3),
      ...walk([108, 24], [108, 60], 8),
      ...walk([114, 66], [200, 66], 10),
    ]

    expect(cleanSpikes(points, cumulative(points)).removed).toEqual([])
  })

  it("does nothing without a distance stream", () => {
    const points = walk([0, 0], [400, 0], 10)

    points[20] = at(200, 150)

    expect(cleanSpikes(points, null).removed).toEqual([])
    expect(cleanSpikes(points, null).kept).toHaveLength(points.length)
  })
})
