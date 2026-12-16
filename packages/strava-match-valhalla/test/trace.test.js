import {describe, expect, it} from "vitest"

import {decodePolyline} from "../lib/polyline.js"
import {
  buildRequest,
  getTraceOptions,
  mapResponse,
  matchPoints,
} from "../lib/trace.js"
import {encodePolyline, fakeResponse, makePoints} from "./helpers.js"

const DEFAULT = {turn_penalty_factor: 200, search_radius: 25, gps_accuracy: 10}
const NOISY = {turn_penalty_factor: 300, search_radius: 50, gps_accuracy: 25}

describe("decodePolyline", () => {
  it("decodes what was encoded, negative values included", () => {
    const points = [
      [1.44, 43.6],
      [1.440123, 43.599876],
      [-0.5, -12.25],
    ]

    expect(decodePolyline(encodePolyline(points))).toEqual(points)
  })
})

describe("getTraceOptions", () => {
  it("uses the default options, whatever the spacing of the points", () => {
    expect(getTraceOptions()).toEqual(DEFAULT)
    expect(getTraceOptions(false)).toEqual(DEFAULT)
  })

  it("widens the search for noisy points", () => {
    expect(getTraceOptions(true)).toEqual(NOISY)
  })
})

describe("buildRequest", () => {
  const points = makePoints(5)

  it("traces on foot with the mountain paths allowed", () => {
    const request = buildRequest(points, "foot")

    expect(request).toMatchObject({
      costing: "pedestrian",
      costing_options: {pedestrian: {max_hiking_difficulty: 6}},
      shape_match: "map_snap",
    })
    expect(request.shape[1]).toEqual({lat: 43.6, lon: 1.4401})
  })

  it("traces a ride with a hybrid bicycle", () => {
    expect(buildRequest(points, "bicycle")).toMatchObject({
      costing: "bicycle",
      costing_options: {bicycle: {bicycle_type: "Hybrid"}},
    })
  })

  it("sends 200 / 25 / 10 by default and 300 / 50 / 25 for noisy points", () => {
    expect(buildRequest(points, "foot").trace_options).toEqual(DEFAULT)
    expect(buildRequest(points, "foot", true).trace_options).toEqual(NOISY)
  })

  it("asks only for the attributes it reads", () => {
    expect(buildRequest(points, "foot").filters).toEqual({
      action: "include",
      attributes: expect.arrayContaining([
        "edge.way_id",
        "edge.begin_shape_index",
        "edge.end_shape_index",
        "shape",
        "matched.type",
      ]),
    })
  })
})

describe("mapResponse", () => {
  it("gives an edge per Valhalla edge with its slice of the shape", () => {
    const shape = makePoints(4)
    const {edges} = mapResponse(fakeResponse(shape), 4)

    expect(edges).toEqual([
      {wayId: 0, coordinates: [shape[0], shape[1]]},
      {wayId: 1, coordinates: [shape[1], shape[2]]},
      {wayId: 2, coordinates: [shape[2], shape[3]]},
    ])
  })

  it("flags the unmatched points only", () => {
    const {points} = mapResponse(
      fakeResponse(makePoints(4), {unmatched: [2]}),
      4
    )

    expect(points).toEqual([
      {matched: true},
      {matched: true},
      {matched: false},
      {matched: true},
    ])
  })

  it("refuses an answer that does not have one point per input point", () => {
    expect(() => mapResponse(fakeResponse(makePoints(4)), 5)).toThrow(
      "matched 4 points out of 5"
    )
  })
})

describe("matchPoints", () => {
  const echoShape = async (request) =>
    fakeResponse(request.shape.map(({lat, lon}) => [lon, lat]))

  it("sends a short trace in one request", async () => {
    const requests = []
    const result = await matchPoints({
      points: makePoints(10),
      profile: "foot",
      send: (request) => {
        requests.push(request)

        return echoShape(request)
      },
    })

    expect(requests).toHaveLength(1)
    expect(result.edges).toHaveLength(9)
    expect(result.points).toHaveLength(10)
  })

  it("splits a long trace and joins it in one ordered list", async () => {
    const requests = []
    const points = makePoints(100)
    const result = await matchPoints({
      points,
      profile: "foot",
      maxPoints: 40,
      send: (request) => {
        requests.push(request)

        return echoShape(request)
      },
    })

    expect(requests.map((request) => request.shape.length)).toEqual([
      40, 40, 40,
    ])
    expect(result.points).toHaveLength(100)
    expect(result.edges.map((edge) => edge.wayId)).toEqual(
      Array.from({length: 99}, (_, i) => i)
    )
    expect(result.edges[50].coordinates[0][0]).toBeCloseTo(points[50][0], 6)
  })

  it("keeps the unmatched flags of the chunk that holds the point", async () => {
    const points = makePoints(100)
    const result = await matchPoints({
      points,
      profile: "foot",
      maxPoints: 40,
      send: async (request) =>
        fakeResponse(
          request.shape.map(({lat, lon}) => [lon, lat]),
          {unmatched: [0, 39]}
        ),
    })

    const unmatched = result.points.flatMap((point, i) =>
      point.matched ? [] : [i]
    )

    // The points at the ends of the inner chunks are in an overlap, where the
    // neighbour chunk, which has them in its middle, wins
    expect(unmatched).toEqual([0, 99])
  })

  it("rejects when Valhalla fails", async () => {
    await expect(
      matchPoints({
        points: makePoints(3),
        profile: "foot",
        send: async () => {
          throw new Error("No suitable edges near location")
        },
      })
    ).rejects.toThrow("No suitable edges")
  })
})
