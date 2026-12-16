import fs from "node:fs/promises"
import path from "node:path"

import {beforeEach, describe, expect, it, vi} from "vitest"

import {createMatchStore, matchActivities, matchActivity} from "../index.js"
import {
  assertContinuous,
  at,
  makeTempDir,
  toMeters,
  walk,
  writeWays,
} from "./helpers.js"

// An L-shaped street: 200 m east on way 11, then 200 m north on a gravel way 12
const corner = [200, 0]
const east = walk([0, 0], corner, 10)
const north = walk(corner, [200, 200], 10)

const latlng = (points) => points.map(([lng, lat]) => [lat, lng])

const makeActivity = (
  id,
  {sport_type = "Run", shift = 0, spike = false} = {}
) => {
  const points = [...east, ...north.slice(1)].map(([lng, lat]) => [
    lng,
    lat + shift / 111320,
  ])

  if (spike) points[20] = at(100, 120)

  const distances = [0]

  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = toMeters(points[i - 1])
    const [bx, by] = toMeters(points[i])

    distances.push(distances[i - 1] + Math.hypot(bx - ax, by - ay))
  }

  return {
    id,
    sport_type,
    coordinates: points.slice(0, 5),
    streams: {latlng: latlng(points), distance: distances},
  }
}

const makeEngine = async (dir) => {
  await writeWays(dir, {
    11: {highway: "residential"},
    12: {highway: "unclassified", surface: "gravel"},
  })

  const engine = {
    dir,
    calls: [],
    close: vi.fn(),
    match: vi.fn(async ({points, profile}) => {
      engine.calls.push({points, profile})

      return {
        edges: [
          {wayId: 11, coordinates: [at(0, 0), at(200, 0)]},
          {wayId: 12, coordinates: [at(200, 0), at(200, 200)]},
        ],
        points: points.map(() => ({matched: true})),
      }
    }),
  }

  return engine
}

let dir
let engine

beforeEach(async () => {
  dir = await makeTempDir()
  engine = await makeEngine(path.join(dir, "engine"))
})

describe("matchActivity", () => {
  it("matches the cleaned track and classifies the ways", async () => {
    const result = await matchActivity(makeActivity(1, {spike: true}), {engine})

    expect(engine.calls[0].profile).toBe("foot")
    expect(engine.calls[0].points.length).toBeLessThan(
      east.length + north.length - 1
    )
    expect(result.features.map((f) => f.properties)).toEqual([
      {source: "matched", kind: "road", isPrivate: false},
      {source: "matched", kind: "track", isPrivate: false},
    ])
    assertContinuous(result, expect)
  })

  it("uses the bicycle profile for the rides", async () => {
    await matchActivity(makeActivity(1, {sport_type: "GravelRide"}), {engine})

    expect(engine.calls[0].profile).toBe("bicycle")
  })

  it("falls back to the coordinates without a latlng stream", async () => {
    const activity = {
      id: 1,
      sport_type: "Run",
      coordinates: [...east, ...north.slice(1)],
    }

    await matchActivity(activity, {engine})

    expect(engine.calls[0].points).toEqual(activity.coordinates)
  })

  it("does not clean the spikes without a distance stream", async () => {
    const activity = makeActivity(1, {spike: true})

    delete activity.streams.distance
    await matchActivity(activity, {engine})

    expect(engine.calls[0].points).toHaveLength(east.length + north.length - 1)
  })

  it("fails when the road data was not prepared", async () => {
    const bare = {...engine, dir: path.join(dir, "missing")}

    await expect(
      matchActivity(makeActivity(1), {engine: bare})
    ).rejects.toThrow(/run `prepare`/)
  })

  it("fails when the engine answers with the wrong number of points", async () => {
    engine.match.mockResolvedValueOnce({edges: [], points: []})

    await expect(matchActivity(makeActivity(1), {engine})).rejects.toThrow(
      /points/
    )
  })
})

describe("matchActivities", () => {
  const activities = () => [
    makeActivity(1),
    makeActivity(2, {sport_type: "Ride"}),
    makeActivity(3, {sport_type: "VirtualRide"}),
    {id: 4, sport_type: "Run", coordinates: []},
  ]

  it("matches the activities with a track and skips the others", async () => {
    const {results, matchedCount, reusedCount, failedCount} =
      await matchActivities({activities: activities(), engine})

    expect([...results.keys()]).toEqual([1, 2])
    expect({matchedCount, reusedCount, failedCount}).toEqual({
      matchedCount: 2,
      reusedCount: 0,
      failedCount: 0,
    })
    expect(results.get(1).type).toBe("FeatureCollection")
  })

  it("applies the filter", async () => {
    const {results} = await matchActivities({
      activities: activities(),
      engine,
      filter: (activity) => activity.id === 2,
    })

    expect([...results.keys()]).toEqual([2])
  })

  it("sends only the new or changed activities to the engine", async () => {
    const store = createMatchStore({dir: path.join(dir, "store")})

    await matchActivities({activities: activities(), engine, store})
    engine.match.mockClear()

    const again = await matchActivities({
      activities: activities(),
      engine,
      store,
    })

    expect(engine.match).not.toHaveBeenCalled()
    expect(again.reusedCount).toBe(2)
    expect(again.results.get(1)).toBeDefined()

    const changed = [
      makeActivity(1, {shift: 30}),
      ...activities().slice(1),
      makeActivity(5),
    ]
    const third = await matchActivities({activities: changed, engine, store})

    // The shifted track is far from the road: a second pass runs on it too
    const firstPasses = engine.match.mock.calls.filter(([{noisy}]) => !noisy)

    expect(firstPasses).toHaveLength(2)
    expect(third).toMatchObject({matchedCount: 2, reusedCount: 1})
  })

  it("matches again when the thresholds change", async () => {
    const store = createMatchStore({dir: path.join(dir, "store")})

    await matchActivities({activities: activities(), engine, store})
    engine.match.mockClear()
    await matchActivities({
      activities: activities(),
      engine,
      store,
      maxDistanceFromGps: 40,
    })

    expect(engine.match).toHaveBeenCalledTimes(2)
  })

  it("matches again when the road data is prepared again", async () => {
    const store = createMatchStore({dir: path.join(dir, "store")})

    await matchActivities({activities: activities(), engine, store})
    engine.match.mockClear()
    await writeWays(engine.dir, {
      11: {highway: "residential"},
      12: {highway: "track", tracktype: "grade1"},
    })
    await matchActivities({activities: activities(), engine, store})

    expect(engine.match).toHaveBeenCalledTimes(2)
  })

  it("warns once about the activities not matched, and goes on", async () => {
    const logger = {
      info: vi.fn(),
      warn: vi.fn(),
      error: vi.fn(),
      debug: vi.fn(),
    }

    engine.match.mockRejectedValueOnce(new Error("no route"))

    const {results, failedCount, matchedCount} = await matchActivities({
      activities: activities(),
      engine,
      logger,
    })

    expect(failedCount).toBe(1)
    expect(matchedCount).toBe(1)
    expect([...results.keys()]).toEqual([2])
    expect(logger.error).not.toHaveBeenCalled()
    expect(logger.warn).toHaveBeenCalledWith(
      "1 activity not matched, kept as GPS: 1"
    )
    expect(logger.debug).toHaveBeenCalledWith(
      "Activity 1 not matched: no route"
    )
  })

  it("logs an error when no activity is matched at all", async () => {
    const logger = {info: vi.fn(), warn: vi.fn(), error: vi.fn()}

    engine.match.mockRejectedValue(new Error("no data"))
    await matchActivities({activities: activities(), engine, logger})

    expect(logger.error).toHaveBeenCalledWith(
      "2 activities not matched, kept as GPS: 1, 2"
    )
    expect(logger.warn).not.toHaveBeenCalled()
  })

  it("shares the cache between a strava-sync store and Gatsby nodes", async () => {
    const store = createMatchStore({dir: path.join(dir, "store")})
    const asNode = (activity) => ({...activity, id: String(activity.id)})

    await matchActivities({activities: activities(), engine, store})
    engine.match.mockClear()

    const {reusedCount, matchedCount} = await matchActivities({
      activities: activities().map(asNode),
      engine,
      store,
    })
    const {entries} = JSON.parse(
      await fs.readFile(path.join(dir, "store", "state.json"), "utf8")
    )

    expect(engine.match).not.toHaveBeenCalled()
    expect(matchedCount).toBe(0)
    expect(reusedCount).toBe(2)
    expect(Object.keys(entries)).toEqual(["1", "2"])
  })

  it("forgets the activities that are gone from the store", async () => {
    const store = createMatchStore({dir: path.join(dir, "store")})

    await matchActivities({activities: activities(), engine, store})

    const {results} = await matchActivities({
      activities: activities().slice(1),
      engine,
      store,
    })

    expect([...results.keys()]).toEqual([2])
    expect(
      (
        await store.read(
          JSON.parse(
            await fs.readFile(path.join(dir, "store", "state.json"), "utf8")
          ).digest
        )
      ).results.size
    ).toBe(1)
  })
})

describe("createMatchStore", () => {
  it("reads nothing before a write, or with another digest", async () => {
    const store = createMatchStore({dir: path.join(dir, "store")})

    expect(await store.read("a")).toBeNull()

    await store.write("a", {entries: {1: "x"}, results: new Map([[1, {}]])})

    expect(await store.read("b")).toBeNull()
    expect(await store.read("a")).toEqual({
      entries: {1: "x"},
      results: new Map([[1, {}]]),
    })
  })

  it("is in .strava-match by default", () => {
    expect(createMatchStore().dir).toBe(".strava-match")
  })
})
