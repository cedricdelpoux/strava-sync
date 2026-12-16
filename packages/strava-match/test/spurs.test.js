import {describe, expect, it} from "vitest"

import {trimOutAndBacks} from "../index.js"
import {edge, lineLength, toMeters, walk} from "./helpers.js"

// A street going east, with a 60 m spur north taken out and back at x = 200
const street = () => [
  edge(1, [
    [0, 0],
    [200, 0],
  ]),
  edge(2, [
    [200, 0],
    [200, 60],
  ]),
  edge(2, [
    [200, 60],
    [200, 0],
  ]),
  edge(1, [
    [200, 0],
    [300, 0],
  ]),
]

const alongStreet = () => walk([0, 0], [300, 0])

describe("trimOutAndBacks", () => {
  it("drops an out-and-back the GPS does not enter", () => {
    const trimmed = trimOutAndBacks(street(), alongStreet())

    expect(trimmed.map((e) => e.wayId)).toEqual([1, 1])
  })

  it("keeps whole an out-and-back the GPS follows to the tip", () => {
    const gps = [
      ...walk([0, 0], [200, 0]),
      ...walk([200, 0], [200, 58]),
      ...walk([200, 58], [200, 0]),
      ...walk([200, 0], [300, 0]),
    ]

    expect(trimOutAndBacks(street(), gps)).toEqual(street())
  })

  it("cuts an out-and-back at the farthest point the GPS reaches", () => {
    const gps = [
      ...walk([0, 0], [200, 0]),
      ...walk([200, 0], [200, 30]),
      ...walk([200, 30], [200, 0]),
      ...walk([200, 0], [300, 0]),
    ]
    const trimmed = trimOutAndBacks(street(), gps)
    const [, out, back] = trimmed

    expect(trimmed).toHaveLength(4)
    expect(lineLength(out.coordinates)).toBeCloseTo(30, 0)
    expect(lineLength(back.coordinates)).toBeCloseTo(30, 0)
    expect(toMeters(out.coordinates.at(-1))[1]).toBeCloseTo(30, 0)
    expect(back.coordinates[0]).toEqual(out.coordinates.at(-1))
  })

  it("drops an out-and-back whose reach is under the minimum, and keeps it above", () => {
    const gps = [
      ...walk([0, 0], [200, 0]),
      ...walk([200, 0], [200, 12]),
      ...walk([200, 12], [200, 0]),
      ...walk([200, 0], [300, 0]),
    ]

    expect(
      trimOutAndBacks(street(), gps, {minOutAndBackLength: 15})
    ).toHaveLength(2)
    expect(
      trimOutAndBacks(street(), gps, {minOutAndBackLength: 10})
    ).toHaveLength(4)
  })

  it("ignores the micro out-and-backs", () => {
    const edges = [
      edge(1, [
        [0, 0],
        [100, 0],
      ]),
      edge(2, [
        [100, 0],
        [100, 3],
      ]),
      edge(2, [
        [100, 3],
        [100, 0],
      ]),
      edge(1, [
        [100, 0],
        [200, 0],
      ]),
    ]

    expect(trimOutAndBacks(edges, walk([0, 0], [200, 0]))).toEqual(edges)
  })

  it("returns a path without edges or GPS as it is", () => {
    expect(trimOutAndBacks([], [])).toEqual([])
    expect(trimOutAndBacks(street(), [])).toEqual(street())
  })
})
