import {describe, expect, it} from "vitest"

import {fallBackToGps} from "../index.js"
import {assertContinuous, at, edge, lineLength, walk} from "./helpers.js"

const matchedProps = {source: "matched", kind: "road", isPrivate: false}

describe("fallBackToGps", () => {
  it("returns the matched path as it is when everything is reliable", () => {
    const edges = [
      edge(1, [
        [0, 0],
        [200, 0],
      ]),
      edge(2, [
        [200, 0],
        [400, 0],
      ]),
    ]
    const result = fallBackToGps(edges, walk([0, 0], [400, 0], 10))

    expect(result.features).toHaveLength(1)
    expect(result.features[0].properties).toEqual(matchedProps)
    expect(lineLength(result.features[0].geometry.coordinates)).toBeCloseTo(
      400,
      0
    )
  })

  it("keeps the kind of each stretch", () => {
    const edges = [
      edge(1, [
        [0, 0],
        [200, 0],
      ]),
      edge(
        2,
        [
          [200, 0],
          [400, 0],
        ],
        {kind: "track", isPrivate: true}
      ),
    ]
    const result = fallBackToGps(edges, walk([0, 0], [400, 0], 10))

    expect(result.features.map((f) => f.properties)).toEqual([
      matchedProps,
      {source: "matched", kind: "track", isPrivate: true},
    ])
    assertContinuous(result, expect)
  })

  it("replaces an unmapped stretch with the GPS, joined with no gap", () => {
    const edges = [
      edge(1, [
        [0, 0],
        [200, 0],
      ]),
      edge(2, [
        [400, 0],
        [600, 0],
      ]),
    ]
    const points = walk([0, 0], [600, 0], 10)
    const matchedPoints = points.map((_, i) => ({
      matched: i * 10 < 200 || i * 10 > 400,
    }))
    const result = fallBackToGps(edges, points, matchedPoints)

    expect(result.features.map((f) => f.properties.source)).toEqual([
      "matched",
      "gps",
      "matched",
    ])
    expect(result.features[1].properties).toEqual({source: "gps"})
    assertContinuous(result, expect)
    expect(result.features[0].geometry.coordinates[0]).toEqual(at(0, 0))
    expect(lineLength(result.features[1].geometry.coordinates)).toBeGreaterThan(
      190
    )
    expect(result.features[2].geometry.coordinates.at(-1)).toEqual(at(600, 0))
  })

  it("replaces a break of the matched path with the GPS", () => {
    const edges = [
      edge(1, [
        [0, 0],
        [200, 0],
      ]),
      edge(2, [
        [260, 0],
        [400, 0],
      ]),
    ]
    const result = fallBackToGps(edges, walk([0, 0], [400, 0], 10))

    expect(result.features.map((f) => f.properties.source)).toEqual([
      "matched",
      "gps",
      "matched",
    ])
    assertContinuous(result, expect)
  })

  // The matched path leaves the GPS by 40 m, over `length` meters
  const detour = (length) => [
    edge(1, [
      [0, 0],
      [100, 0],
    ]),
    edge(2, [
      [100, 0],
      [100, 40],
    ]),
    edge(3, [
      [100, 40],
      ...Array.from({length: length / 20}, (_, i) => [100 + (i + 1) * 20, 40]),
    ]),
    edge(4, [
      [100 + length, 40],
      [100 + length, 0],
    ]),
    edge(5, [
      [100 + length, 0],
      [500, 0],
    ]),
  ]

  it("replaces a stretch far from the GPS for long", () => {
    const result = fallBackToGps(detour(200), walk([0, 0], [500, 0], 10))
    const gps = result.features.filter((f) => f.properties.source === "gps")

    expect(gps.length).toBeGreaterThan(0)
    expect(
      Math.max(...gps.map((f) => lineLength(f.geometry.coordinates)))
    ).toBeGreaterThan(150)
    assertContinuous(result, expect)
  })

  it("keeps a stretch far from the GPS for less than the minimum", () => {
    const short = fallBackToGps(detour(60), walk([0, 0], [500, 0], 10))
    const strict = fallBackToGps(
      detour(60),
      walk([0, 0], [500, 0], 10),
      undefined,
      {
        minFallbackLength: 20,
      }
    )

    expect(short.features.every((f) => f.properties.source === "matched")).toBe(
      true
    )
    expect(strict.features.some((f) => f.properties.source === "gps")).toBe(
      true
    )
  })

  it("keeps a stretch within the maximum distance", () => {
    const result = fallBackToGps(
      detour(200),
      walk([0, 0], [500, 0], 10),
      undefined,
      {
        maxDistanceFromGps: 60,
      }
    )

    expect(
      result.features.every((f) => f.properties.source === "matched")
    ).toBe(true)
  })

  it("draws the GPS when nothing is matched", () => {
    const points = walk([0, 0], [300, 0], 10)
    const result = fallBackToGps(
      [],
      points,
      points.map(() => ({matched: false}))
    )

    expect(result.features).toHaveLength(1)
    expect(result.features[0].properties).toEqual({source: "gps"})
    expect(result.features[0].geometry.coordinates).toEqual(points)
  })
})
