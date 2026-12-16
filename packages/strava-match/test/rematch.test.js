import path from "node:path"

import {beforeEach, describe, expect, it, vi} from "vitest"

import {matchActivity} from "../index.js"
import {
  assertContinuous,
  at,
  lineLength,
  makeTempDir,
  toMeters,
  walk,
  writeWays,
} from "./helpers.js"

// A straight street of 200 m on way 11, where the first pass cannot match 80 m to 120 m
const points = walk([0, 0], [200, 0], 10)
const makeActivity = (list) => ({
  id: 1,
  sport_type: "Run",
  coordinates: list.slice(0, 5),
  streams: {latlng: list.map(([lng, lat]) => [lat, lng])},
})
const activity = makeActivity(points)

const whole = {
  edges: [{wayId: 11, coordinates: [at(0, 0), at(200, 0)]}],
  points: (list) =>
    list.map((point) => ({
      matched: !(toMeters(point)[0] > 75 && toMeters(point)[0] < 125),
    })),
}

// The second pass answer, from the points it was sent
const line = (list, shift = 0) => [
  at(toMeters(list[0])[0], shift),
  at(toMeters(list[list.length - 1])[0], shift),
]
const matchedAll = (list) => list.map(() => ({matched: true}))

const makeEngine = (dir, noisyAnswer) => {
  const engine = {
    dir,
    calls: [],
    close: vi.fn(),
    match: vi.fn(async ({points: list, profile, noisy}) => {
      engine.calls.push({points: list, profile, noisy})

      if (noisy) return noisyAnswer(list)

      return {edges: whole.edges, points: whole.points(list)}
    }),
  }

  return engine
}

const matchWith = async (
  dir,
  noisyAnswer,
  logger = messages,
  track = activity
) => {
  const engine = makeEngine(dir, noisyAnswer)
  const result = await matchActivity(track, {engine, logger})

  return {engine, result}
}

const sources = (result) =>
  result.features.map(({properties}) => properties.source)

const logger = () => ({
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
})

let dir
let messages

beforeEach(async () => {
  messages = logger()
  dir = path.join(await makeTempDir(), "engine")
  await writeWays(dir, {11: {highway: "residential"}})
})

describe("second pass", () => {
  it("does not call the engine again when nothing fell back to the GPS", async () => {
    const engine = makeEngine(dir, () => {
      throw new Error("not expected")
    })

    engine.match.mockImplementation(async ({points: list}) => ({
      edges: whole.edges,
      points: matchedAll(list),
    }))

    await matchActivity(activity, {engine})

    expect(engine.match).toHaveBeenCalledTimes(1)
  })

  it("matches a GPS stretch again with noisy points, joined with no gap", async () => {
    const {engine, result} = await matchWith(
      dir,
      (list) => ({
        edges: [{wayId: 11, coordinates: line(list, 3)}],
        points: matchedAll(list),
      }),
      messages
    )

    expect(engine.calls.map(({noisy}) => noisy)).toEqual([undefined, true])
    // The stretch is sent with 100 m of margin, cut at the ends of the track
    expect(engine.calls[1].points[0]).toEqual(at(0, 0))
    expect(engine.calls[1].points.at(-1)).toEqual(at(200, 0))
    expect(sources(result)).toEqual(["matched"])
    assertContinuous(result, expect)

    const coordinates = result.features[0].geometry.coordinates

    expect(coordinates[0]).toEqual(at(0, 0))
    expect(coordinates.at(-1)).toEqual(at(200, 0))
    expect(lineLength(coordinates)).toBeGreaterThan(190)
    expect(messages.debug).toHaveBeenCalledWith(
      expect.stringContaining("1 tried, 1 accepted")
    )
    expect(messages.info).not.toHaveBeenCalled()
  })

  it("keeps the GPS when a point of the stretch is still unmatched", async () => {
    const {result} = await matchWith(dir, (list) => ({
      edges: [{wayId: 11, coordinates: line(list, 3)}],
      points: whole.points(list),
    }))

    expect(sources(result)).toContain("gps")
    expect(messages.debug).toHaveBeenCalledWith(
      expect.stringContaining("rejected: 1 unmatched")
    )
    assertContinuous(result, expect)
  })

  it("keeps the GPS when the new path has a break", async () => {
    const {result} = await matchWith(dir, (list) => {
      const [a, b] = line(list, 3)
      const middle = (toMeters(a)[0] + toMeters(b)[0]) / 2

      return {
        edges: [
          {wayId: 11, coordinates: [a, at(middle - 5, 3)]},
          {wayId: 11, coordinates: [at(middle + 5, 3), b]},
        ],
        points: matchedAll(list),
      }
    })

    expect(sources(result)).toContain("gps")
    expect(messages.debug).toHaveBeenCalledWith(
      expect.stringContaining("rejected: 1 unmatched")
    )
  })

  it("keeps the GPS when the new path strays more than 25 m from it", async () => {
    const {result} = await matchWith(dir, (list) => ({
      edges: [{wayId: 11, coordinates: line(list, 40)}],
      points: matchedAll(list),
    }))

    expect(sources(result)).toContain("gps")
    expect(messages.debug).toHaveBeenCalledWith(
      expect.stringContaining("rejected: 1 far")
    )
    assertContinuous(result, expect)
  })

  it("keeps the GPS when the new path is much longer than the stretch", async () => {
    const {result} = await matchWith(dir, (list) => {
      const [a, b] = line(list)
      const x0 = toMeters(a)[0]
      const x1 = toMeters(b)[0]
      const zigzag = [at(x0, 0)]

      // Teeth of 15 m on both sides, 1 m apart in x: about 30 m of path per meter
      for (let x = x0 + 1, side = 1; x < x1; x += 1, side = -side) {
        zigzag.push(at(x, 15 * side))
      }

      zigzag.push(at(x1, 0))

      return {
        edges: [{wayId: 11, coordinates: zigzag}],
        points: matchedAll(list),
      }
    })

    expect(sources(result)).toContain("gps")
    expect(messages.debug).toHaveBeenCalledWith(
      expect.stringContaining("rejected: 1 length")
    )
  })

  it("keeps the GPS when the new path is much shorter than the stretch", async () => {
    // The GPS wiggles 8 m on each side between 80 m and 120 m, the straight path is under 0.8 of its length
    const wiggly = walk([0, 0], [200, 0], 5).map((point) => {
      const [x] = toMeters(point)

      return x > 80 && x < 120 ? at(x, Math.round(x / 5) % 2 ? 8 : -8) : point
    })
    const {result} = await matchWith(
      dir,
      (list) => ({
        edges: [{wayId: 11, coordinates: line(list)}],
        points: matchedAll(list),
      }),
      messages,
      makeActivity(wiggly)
    )

    expect(sources(result)).toContain("gps")
    expect(messages.debug).toHaveBeenCalledWith(
      expect.stringContaining("rejected: 1 length")
    )
  })

  it("keeps the GPS, warns and does not fail when the engine fails", async () => {
    const {result} = await matchWith(
      dir,
      () => {
        throw new Error("boom")
      },
      messages
    )

    expect(sources(result)).toContain("gps")
    assertContinuous(result, expect)
    expect(messages.warn).toHaveBeenCalledWith(expect.stringContaining("boom"))
  })
})
