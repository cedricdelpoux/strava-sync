import {describe, expect, it} from "vitest"

import {findDetourLegs, getEdges, getMatchedPoints} from "../lib/trace.js"

const line = [
  [1, 43],
  [1.0001, 43],
  [1.0002, 43],
]

describe("getEdges", () => {
  it("joins the node pairs of one way and splits at another", async () => {
    const matching = {
      geometry: {coordinates: line},
      legs: [{annotation: {nodes: [1, 2, 3]}}],
    }
    const getWayId = async (from) => (from === 1 ? 10 : 11)
    const {edges, lines} = await getEdges(matching, getWayId)

    expect(edges.map((edge) => edge.wayId)).toEqual([10, 11])
    expect(lines).toEqual([line])
  })

  it("leaves out the skipped legs", async () => {
    const leg = {annotation: {nodes: [1, 2, 3]}}
    const {edges} = await getEdges(
      {geometry: {coordinates: line}, legs: [leg]},
      async () => 1,
      new Set([leg])
    )

    expect(edges).toEqual([])
  })
})

describe("findDetourLegs", () => {
  it("flags a leg much longer than the GPS between its points", () => {
    const points = [
      [1, 43],
      [1.0001, 43],
    ]
    const short = {distance: 9}
    const long = {distance: 400}
    const tracepoints = [
      {matchings_index: 0, waypoint_index: 0},
      {matchings_index: 0, waypoint_index: 1},
    ]

    expect(findDetourLegs([{legs: [short]}], tracepoints, points).size).toBe(0)
    expect(
      findDetourLegs([{legs: [long]}], tracepoints, points).has(long)
    ).toBe(true)
  })
})

describe("getMatchedPoints", () => {
  it("accepts tidied points that lie within the radius of the path", () => {
    const points = [
      [1, 43],
      [1.00005, 43.00001],
      [1.0001, 43.001],
    ]
    const result = getMatchedPoints(
      points,
      [{}, undefined, undefined],
      [line],
      15
    )

    expect(result.map((point) => point.matched)).toEqual([true, true, false])
  })
})
