import path from "node:path"

import {describe, expect, it, vi} from "vitest"

import {runUpdate} from "../utils/update"

const setup = ({results = new Map(), matchError, existingNodes = []} = {}) => {
  const engine = {match: vi.fn(), close: vi.fn()}
  const createEngine = vi.fn().mockResolvedValue(engine)
  const createMatchStore = vi.fn((options) => ({options}))
  const matchActivities = matchError
    ? vi.fn().mockRejectedValue(matchError)
    : vi.fn().mockResolvedValue({results})
  const activities = [{id: "1"}, {id: "2"}]
  const args = {
    actions: {createNode: vi.fn(), deleteNode: vi.fn()},
    createContentDigest: () => "digest",
    getNodesByType: (type) =>
      type === "StravaActivity" ? activities : existingNodes,
    store: {getState: () => ({program: {directory: "/site"}})},
  }
  const loadEngine = vi.fn().mockResolvedValue({createEngine})
  const logger = {info() {}, warn() {}, error() {}}
  const deps = {
    core: {createMatchStore, matchActivities},
    loadEngine,
    logger,
  }

  return {
    args,
    deps,
    engine,
    createEngine,
    createMatchStore,
    matchActivities,
    loadEngine,
    logger,
  }
}

const featureCollection = {type: "FeatureCollection", features: []}

describe("runUpdate", () => {
  it("creates one StravaMatch node per result", async () => {
    const {args, deps} = setup({results: new Map([["1", featureCollection]])})

    await runUpdate(args, {}, deps)

    expect(args.actions.createNode).toHaveBeenCalledWith({
      activityId: "1",
      geojson: featureCollection,
      id: "match-1",
      internal: {type: "StravaMatch", contentDigest: "digest"},
    })
  })

  it("deletes the nodes without a result any more", async () => {
    const stale = {id: "match-9"}
    const {args, deps} = setup({
      results: new Map([["1", featureCollection]]),
      existingNodes: [{id: "match-1"}, stale],
    })

    await runUpdate(args, {}, deps)

    expect(args.actions.deleteNode).toHaveBeenCalledTimes(1)
    expect(args.actions.deleteNode).toHaveBeenCalledWith(stale)
  })

  it("loads the valhalla engine and passes the options through", async () => {
    const {args, deps, loadEngine, createEngine, matchActivities, logger} =
      setup()
    const filter = () => true

    await runUpdate(
      args,
      {
        engineOptions: {url: "http://localhost:8002", python: "py"},
        filter,
        maxDistanceFromGps: 30,
        minFallbackLength: 50,
        minOutAndBackLength: 5,
      },
      deps
    )

    expect(loadEngine).toHaveBeenCalledWith("valhalla")
    expect(createEngine).toHaveBeenCalledWith({
      url: "http://localhost:8002",
      python: "py",
      dir: path.resolve("/site", ".strava-match-valhalla"),
      logger,
    })
    expect(matchActivities).toHaveBeenCalledWith(
      expect.objectContaining({
        filter,
        maxDistanceFromGps: 30,
        minFallbackLength: 50,
        minOutAndBackLength: 5,
        activities: [{id: "1"}, {id: "2"}],
      })
    )
  })

  it("loads another engine, with its own data folder and the given dir", async () => {
    const {args, deps, loadEngine, createEngine} = setup()

    await runUpdate(args, {engine: "osrm"}, deps)
    await runUpdate(args, {engine: "osrm", engineOptions: {dir: "data"}}, deps)

    expect(loadEngine).toHaveBeenCalledWith("osrm")
    expect(createEngine.mock.calls[0][0].dir).toBe(
      path.resolve("/site", ".strava-match-osrm")
    )
    expect(createEngine.mock.calls[1][0].dir).toBe(
      path.resolve("/site", "data")
    )
  })

  it("keeps the match store in storeDir", async () => {
    const {args, deps, createMatchStore} = setup()

    await runUpdate(args, {}, deps)
    await runUpdate(args, {storeDir: "cache/match"}, deps)

    expect(createMatchStore).toHaveBeenNthCalledWith(1, {
      dir: path.resolve("/site", ".strava-match"),
    })
    expect(createMatchStore).toHaveBeenNthCalledWith(2, {
      dir: path.resolve("/site", "cache/match"),
    })
  })

  it("replaces the activity of a refetched node", async () => {
    const {args, deps, matchActivities} = setup()

    await runUpdate({...args, node: {id: "2", fresh: true}}, {}, deps)

    expect(matchActivities.mock.calls[0][0].activities).toEqual([
      {id: "1"},
      {id: "2", fresh: true},
    ])
  })

  it("closes the engine after a success", async () => {
    const {args, deps, engine} = setup()

    await runUpdate(args, {}, deps)

    expect(engine.close).toHaveBeenCalledTimes(1)
  })

  it("closes the engine when the matching fails", async () => {
    const {args, deps, engine} = setup({matchError: new Error("boom")})

    await expect(runUpdate(args, {}, deps)).rejects.toThrow("boom")
    expect(engine.close).toHaveBeenCalledTimes(1)
    expect(args.actions.deleteNode).not.toHaveBeenCalled()
  })

  it("fails before creating anything when the engine is not installed", async () => {
    const {args, deps, createEngine} = setup()

    deps.loadEngine.mockRejectedValue(new Error("not installed"))

    await expect(runUpdate(args, {}, deps)).rejects.toThrow("not installed")
    expect(createEngine).not.toHaveBeenCalled()
  })
})
