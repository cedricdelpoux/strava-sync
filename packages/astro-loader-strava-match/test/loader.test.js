import {mkdtemp, rm} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {pathToFileURL} from "node:url"

import {afterEach, beforeEach, expect, test, vi} from "vitest"
import {matchActivities} from "strava-match"
import {createFileStore} from "strava-sync"

import {createStravaMatchSchema, stravaMatchLoader} from "../index.js"
import {loadEngine} from "../lib/engine.js"

vi.mock("strava-match", async (importOriginal) => ({
  ...(await importOriginal()),
  matchActivities: vi.fn(),
}))

vi.mock("../lib/engine.js", () => ({loadEngine: vi.fn()}))

const SYNCS_KEY = Symbol.for("astro-loader-strava")

let root
let strava
let engine
let createEngine

beforeEach(async () => {
  delete globalThis[SYNCS_KEY]
  vi.mocked(matchActivities).mockReset().mockResolvedValue({results: new Map()})
  engine = {match: vi.fn(), close: vi.fn()}
  createEngine = vi.fn().mockResolvedValue(engine)
  vi.mocked(loadEngine).mockReset().mockResolvedValue({createEngine})
  root = await mkdtemp(join(tmpdir(), "astro-loader-strava-match-"))
  strava = createFileStore({dir: join(root, ".strava")})
})

afterEach(async () => {
  await rm(root, {recursive: true, force: true})
})

const createStore = (entries = {}) => {
  const map = new Map(Object.entries(entries))

  return {
    get: (id) => map.get(id),
    set: vi.fn((entry) => map.set(entry.id, entry)),
    delete: vi.fn((id) => map.delete(id)),
    keys: () => [...map.keys()],
  }
}

const createContext = (store = createStore()) => ({
  store,
  parseData: vi.fn(async ({data}) => data),
  generateDigest: vi.fn((value) => `digest:${JSON.stringify(value)}`),
  logger: {debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn()},
  config: {root: pathToFileURL(`${root}/`)},
})

const empty = {type: "FeatureCollection", features: []}
const line = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {kind: "path"},
      geometry: {type: "LineString", coordinates: [[2, 48]]},
    },
  ],
}

test("stores one entry per match, identified by its Strava id", async () => {
  vi.mocked(matchActivities).mockResolvedValue({
    results: new Map([
      ["1", line],
      [2, empty],
    ]),
  })
  const context = createContext()

  await stravaMatchLoader().load(context)

  expect(context.store.keys()).toEqual(["1", "2"])
  expect(context.store.get("2")).toEqual({
    id: "2",
    data: {activityId: "2", geojson: empty},
    digest: expect.any(String),
  })
})

test("matches the activities of the store, normalized", async () => {
  await strava.writeActivity({id: 1, id_str: "1", athlete: {id: 7}})
  const filter = () => true

  await stravaMatchLoader({
    filter,
    maxDistanceFromGps: 30,
    minFallbackLength: 50,
    minOutAndBackLength: 5,
  }).load(createContext())

  expect(matchActivities).toHaveBeenCalledWith(
    expect.objectContaining({
      activities: [{id: "1", athlete: {id: "7"}}],
      engine,
      filter,
      maxDistanceFromGps: 30,
      minFallbackLength: 50,
      minOutAndBackLength: 5,
    })
  )
})

test("keeps the match in .strava-match, relative to the root", async () => {
  await stravaMatchLoader().load(createContext())
  await stravaMatchLoader({storeDir: "data/match"}).load(createContext())

  const dirs = vi
    .mocked(matchActivities)
    .mock.calls.map(([{store}]) => store.dir)

  expect(dirs).toEqual([join(root, ".strava-match"), join(root, "data/match")])
})

test("starts the valhalla engine by default, with its options untouched", async () => {
  const context = createContext()

  await stravaMatchLoader({engineOptions: {python: "/venv/bin/python"}}).load(
    context
  )

  expect(loadEngine).toHaveBeenCalledWith("valhalla")
  expect(createEngine).toHaveBeenCalledWith({
    python: "/venv/bin/python",
    dir: join(root, ".strava-match-valhalla"),
    logger: context.logger,
  })
})

test("starts the engine that is named, in its own directory", async () => {
  await stravaMatchLoader({
    engine: "osrm",
    engineOptions: {dir: "data/osrm"},
  }).load(createContext())

  expect(loadEngine).toHaveBeenCalledWith("osrm")
  expect(createEngine.mock.calls[0][0].dir).toBe(join(root, "data/osrm"))
})

test("closes the engine, also when the match fails", async () => {
  await stravaMatchLoader().load(createContext())
  expect(engine.close).toHaveBeenCalledOnce()

  vi.mocked(matchActivities).mockRejectedValue(new Error("boom"))
  await expect(stravaMatchLoader().load(createContext())).rejects.toThrow(
    "boom"
  )
  expect(engine.close).toHaveBeenCalledTimes(2)
})

test("logs with the logger of Astro", async () => {
  const context = createContext()

  await stravaMatchLoader().load(context)

  expect(matchActivities).toHaveBeenCalledWith(
    expect.objectContaining({logger: context.logger})
  )
})

test("reads the store once the sync of its directory is over", async () => {
  let endSync
  globalThis[SYNCS_KEY] = new Map([
    [join(root, "data/strava"), new Promise((done) => (endSync = done))],
  ])
  const load = stravaMatchLoader().load(createContext())

  await new Promise((done) => setTimeout(done, 20))
  expect(matchActivities).not.toHaveBeenCalled()

  endSync()
  await load
  expect(matchActivities).toHaveBeenCalledOnce()
})

test("reads .strava and warns when several syncs are registered", async () => {
  globalThis[SYNCS_KEY] = new Map([
    [join(root, "one"), new Promise(() => {})],
    [join(root, "two"), new Promise(() => {})],
  ])
  const context = createContext()

  await stravaMatchLoader().load(context)

  expect(matchActivities).toHaveBeenCalledOnce()
  expect(context.logger.warn).toHaveBeenCalledOnce()
})

test("fails like the sync when it fails", async () => {
  globalThis[SYNCS_KEY] = new Map([
    [join(root, ".strava"), Promise.reject(new Error("boom"))],
  ])

  await expect(stravaMatchLoader().load(createContext())).rejects.toThrow(
    "boom"
  )
})

test("neither parses nor stores an entry whose digest did not change", async () => {
  vi.mocked(matchActivities).mockResolvedValue({
    results: new Map([["1", line]]),
  })
  const first = createContext()
  await stravaMatchLoader().load(first)
  const second = createContext(createStore({1: first.store.get("1")}))

  await stravaMatchLoader().load(second)

  expect(second.parseData).not.toHaveBeenCalled()
  expect(second.store.set).not.toHaveBeenCalled()
})

test("deletes the entries of the activities that are gone", async () => {
  const context = createContext(createStore({gone: {id: "gone", digest: "x"}}))

  await stravaMatchLoader().load(context)

  expect(context.store.delete).toHaveBeenCalledWith("gone")
  expect(context.store.keys()).toEqual([])
})

test("rejects options of the wrong type", () => {
  expect(() => stravaMatchLoader({engine: 1})).toThrow("engine")
  expect(() => stravaMatchLoader({engineOptions: "x"})).toThrow("engineOptions")
  expect(() => stravaMatchLoader({filter: "x"})).toThrow("filter")
  expect(() => stravaMatchLoader({storeDir: 1})).toThrow("storeDir")
  expect(() => stravaMatchLoader({maxDistanceFromGps: -1})).toThrow(
    "maxDistanceFromGps"
  )
})

test("names the loader and declares its schema", () => {
  const loader = stravaMatchLoader()

  expect(loader.name).toBe("strava-match-loader")
  expect(loader.schema).toBeDefined()
})

test("validates the match of an activity", () => {
  const schema = createStravaMatchSchema()
  const data = {activityId: "1", geojson: line}

  expect(schema.parse(data)).toEqual(data)
  expect(() => schema.parse({activityId: "1", geojson: {}})).toThrow()
})
