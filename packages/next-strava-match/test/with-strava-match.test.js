import {mkdtemp, rm} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join, resolve} from "node:path"

import {afterEach, beforeEach, expect, test, vi} from "vitest"
import {matchActivities} from "strava-match"
import {createFileStore} from "strava-sync"

import {loadEngine} from "../lib/engine.js"

vi.mock("strava-match", async (importOriginal) => ({
  ...(await importOriginal()),
  matchActivities: vi.fn(),
}))

vi.mock("../lib/engine.js", () => ({loadEngine: vi.fn()}))

const BUILD = "phase-production-build"
const SYNC_KEY = Symbol.for("next-strava")

let withStravaMatch
let root
let strava
let engine
let createEngine

beforeEach(async () => {
  vi.resetModules()
  delete process.env.NEXT_STRAVA_MATCHED
  delete process.env.NEXT_STRAVA_MATCH_DIR
  delete globalThis[SYNC_KEY]
  vi.mocked(matchActivities).mockReset().mockResolvedValue({results: new Map()})
  engine = {match: vi.fn(), close: vi.fn()}
  createEngine = vi.fn().mockResolvedValue(engine)
  vi.mocked(loadEngine).mockReset().mockResolvedValue({createEngine})
  ;({withStravaMatch} = await import("../lib/with-strava-match.js"))
  root = await mkdtemp(join(tmpdir(), "next-strava-match-"))
  strava = createFileStore({dir: join(root, ".strava")})
})

afterEach(async () => {
  await rm(root, {recursive: true, force: true})
})

const logger = () => ({info: vi.fn(), warn: vi.fn(), error: vi.fn()})

// What `withStrava` does in the process that syncs
const synced = (promise = Promise.resolve()) => {
  globalThis[SYNC_KEY] = {storeDir: join(root, ".strava"), promise}

  return async () => ({reactStrictMode: true})
}

test("matches the stored activities once the sync is over", async () => {
  await strava.writeActivity({id: 1, id_str: "1", name: "A", coordinates: []})
  let endSync
  const config = withStravaMatch(
    synced(new Promise((done) => (endSync = done))),
    {logger: logger()}
  )

  const loading = config(BUILD, {})
  await new Promise((done) => setTimeout(done, 20))
  expect(matchActivities).not.toHaveBeenCalled()

  endSync()
  await loading
  expect(matchActivities).toHaveBeenCalledOnce()
  expect(vi.mocked(matchActivities).mock.calls[0][0].activities).toEqual([
    {id: "1", name: "A", coordinates: []},
  ])
})

test("passes the options, the engine and the match store", async () => {
  const options = {
    filter: () => true,
    maxDistanceFromGps: 30,
    minFallbackLength: 50,
    minOutAndBackLength: 5,
    storeDir: join(root, "match"),
    logger: logger(),
  }

  await withStravaMatch(synced(), options)(BUILD, {})

  const call = vi.mocked(matchActivities).mock.calls[0][0]

  expect(call).toMatchObject({
    engine,
    filter: options.filter,
    maxDistanceFromGps: 30,
    minFallbackLength: 50,
    minOutAndBackLength: 5,
    logger: options.logger,
  })
  expect(call.store.dir).toBe(join(root, "match"))
})

test("keeps the store in .strava-match by default", async () => {
  await withStravaMatch(synced())(BUILD, {})

  expect(vi.mocked(matchActivities).mock.calls[0][0].store.dir).toBe(
    resolve(".strava-match")
  )
})

test("loads the valhalla engine by default, with its options untouched", async () => {
  const log = logger()

  await withStravaMatch(synced(), {
    engineOptions: {python: "/venv/bin/python"},
    logger: log,
  })(BUILD, {})

  expect(loadEngine).toHaveBeenCalledWith("valhalla")
  expect(createEngine).toHaveBeenCalledWith({
    python: "/venv/bin/python",
    dir: resolve(".strava-match-valhalla"),
    logger: log,
  })
})

test("loads the engine that is named, in its own directory", async () => {
  await withStravaMatch(synced(), {
    engine: "osrm",
    engineOptions: {dir: join(root, "osrm")},
    logger: logger(),
  })(BUILD, {})

  expect(loadEngine).toHaveBeenCalledWith("osrm")
  expect(createEngine.mock.calls[0][0].dir).toBe(join(root, "osrm"))
})

test("closes the engine when the match fails", async () => {
  vi.mocked(matchActivities).mockRejectedValue(new Error("boom"))

  await expect(withStravaMatch(synced())(BUILD, {})).rejects.toThrow("boom")
  expect(engine.close).toHaveBeenCalledOnce()
})

test("closes the engine when the match is over", async () => {
  await withStravaMatch(synced())(BUILD, {})

  expect(engine.close).toHaveBeenCalledOnce()
})

test("logs with a strava-match prefix by default", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {})

  await withStravaMatch(synced())(BUILD, {})
  vi.mocked(matchActivities).mock.calls[0][0].logger.info("hello")

  expect(log).toHaveBeenCalledWith("strava-match: hello")
  log.mockRestore()
})

test("fails when withStrava is not inside", async () => {
  await expect(withStravaMatch({})(BUILD, {})).rejects.toThrow(
    "withStrava must be inside withStravaMatch"
  )
  expect(matchActivities).not.toHaveBeenCalled()
})

test("matches once when the config is loaded again", async () => {
  const config = withStravaMatch(synced(), {logger: logger()})

  await Promise.all([config(BUILD, {}), config(BUILD, {})])
  await config("phase-development-server", {})

  expect(matchActivities).toHaveBeenCalledTimes(1)
})

test("does nothing in a worker that inherits the environment", async () => {
  process.env.NEXT_STRAVA_MATCHED = "1"

  await withStravaMatch({})(BUILD, {})

  expect(matchActivities).not.toHaveBeenCalled()
})

test("does nothing outside of dev and build", async () => {
  await withStravaMatch({})("phase-production-server", {})

  expect(matchActivities).not.toHaveBeenCalled()
})

test("returns the resolved config, with its phase and context", async () => {
  const context = {defaultConfig: {}}
  const nextConfig = vi.fn(async () => ({output: "export"}))

  const config = await withStravaMatch(
    async (phase, ctx) => {
      synced()

      return nextConfig(phase, ctx)
    },
    {logger: logger()}
  )(BUILD, context)

  expect(nextConfig).toHaveBeenCalledWith(BUILD, context)
  expect(config).toEqual({output: "export"})
})

test("hands the store directory to the pages", async () => {
  await withStravaMatch(synced(), {storeDir: join(root, "match")})(BUILD, {})

  expect(process.env.NEXT_STRAVA_MATCH_DIR).toBe(join(root, "match"))
})

test("rejects options of the wrong type", () => {
  expect(() => withStravaMatch({}, {engine: 1})).toThrow("engine")
  expect(() => withStravaMatch({}, {engineOptions: "x"})).toThrow(
    "engineOptions"
  )
  expect(() => withStravaMatch({}, {filter: "x"})).toThrow("filter")
  expect(() => withStravaMatch({}, {storeDir: 1})).toThrow("storeDir")
  expect(() => withStravaMatch({}, {minFallbackLength: -1})).toThrow(
    "minFallbackLength"
  )
})
