import {mkdtemp, rm} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {pathToFileURL} from "node:url"

import {afterEach, beforeEach, expect, test, vi} from "vitest"
import {createFileStore} from "strava-sync"
import * as stravaTiles from "strava-tiles"

import {
  createStravaActivityTilesSchema,
  createStravaAthleteTilesSchema,
  createStravaRouteTilesSchema,
  stravaActivityTilesLoader,
  stravaAthleteTilesLoader,
  stravaRouteTilesLoader,
} from "../index.js"

vi.mock("strava-tiles", async (importOriginal) => {
  const actual = await importOriginal()

  return {...actual, computeTiles: vi.fn(actual.computeTiles)}
})

const SYNCS_KEY = Symbol.for("astro-loader-strava")

// A different root for every test, so that the runs are not shared between them
let root
let strava

beforeEach(async () => {
  delete globalThis[SYNCS_KEY]
  vi.mocked(stravaTiles.computeTiles).mockClear()
  root = await mkdtemp(join(tmpdir(), "astro-loader-strava-tiles-"))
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

const walk = (id, start_date, coordinates) => ({
  id,
  id_str: String(id),
  start_date,
  ...(coordinates && {
    streams: {latlng: coordinates.map(([lng, lat]) => [lat, lng])},
  }),
})

const paris = [
  [2.35, 48.85],
  [2.36, 48.86],
]
const lyon = [
  [4.83, 45.76],
  [4.84, 45.77],
]

test("stores one entry per activity, with the tiles it covered first", async () => {
  await strava.writeActivity(walk(1, "2024-01-01T10:00:00Z", paris))
  await strava.writeActivity(walk(2, "2024-01-02T10:00:00Z", paris))
  await strava.writeActivity(walk(3, "2024-01-03T10:00:00Z"))
  const context = createContext()

  await stravaActivityTilesLoader().load(context)

  expect(context.store.keys().sort()).toEqual(["1", "2"])
  expect(context.store.get("1").data.tiles.length).toBeGreaterThan(0)
  expect(context.store.get("2").data).toEqual({id: "2", tiles: []})
})

test("stores the coverage of the athlete under its Strava id", async () => {
  await strava.writeAthlete({id: 42})
  await strava.writeActivity(walk(1, "2024-01-01T10:00:00Z", lyon))
  const context = createContext()

  await stravaAthleteTilesLoader().load(context)

  expect(context.store.keys()).toEqual(["42"])
  expect(context.store.get("42").data).toMatchObject({
    id: "42",
    parts: expect.any(Object),
    monthly: [expect.objectContaining({yearMonth: "2024-01"})],
  })
})

test("skips the athlete tiles and warns without an athlete", async () => {
  await strava.writeActivity(walk(1, "2024-01-01T10:00:00Z", lyon))
  const context = createContext()

  await stravaAthleteTilesLoader().load(context)

  expect(context.store.keys()).toEqual([])
  expect(context.logger.warn).toHaveBeenCalledOnce()
})

test("stores one entry per route, with its tiles", async () => {
  await strava.writeActivity(walk(1, "2024-01-01T10:00:00Z", paris))
  await strava.writeRoutes([
    {id: 7, id_str: "7", name: "A", map: {}, updated_at: "u"},
  ])
  await strava.writeRouteStream("7", {
    updated_at: "u",
    latlng: [
      [45.76, 4.83],
      [45.77, 4.84],
    ],
  })
  const context = createContext()

  await stravaRouteTilesLoader().load(context)

  const {data} = context.store.get("7")

  expect(context.store.keys()).toEqual(["7"])
  expect(data.all.length).toBeGreaterThan(0)
  expect(data.new).toEqual(data.all)
})

test("stores no route without routes in the store", async () => {
  const context = createContext()

  await stravaRouteTilesLoader().load(context)

  expect(context.store.keys()).toEqual([])
})

test("computes once for the three collections", async () => {
  await strava.writeActivity(walk(1, "2024-01-01T10:00:00Z", paris))

  await Promise.all(
    [
      stravaActivityTilesLoader(),
      stravaAthleteTilesLoader(),
      stravaRouteTilesLoader(),
    ].map((loader) => loader.load(createContext()))
  )

  expect(stravaTiles.computeTiles).toHaveBeenCalledTimes(1)
})

test("logs with the logger of Astro", async () => {
  const context = createContext()

  await stravaActivityTilesLoader().load(context)

  expect(context.logger.info).toHaveBeenCalledWith(
    "0 tiles covered by 0 activities"
  )
})

test("reads the store registered by astro-loader-strava", async () => {
  await createFileStore({dir: join(root, "data/strava")}).writeActivity(
    walk(1, "2024-01-01T10:00:00Z", paris)
  )
  globalThis[SYNCS_KEY] = new Map([
    [join(root, "data/strava"), Promise.resolve()],
  ])
  const context = createContext()

  await stravaActivityTilesLoader().load(context)

  expect(context.store.keys()).toEqual(["1"])
})

test("reads the store once the sync of its directory is over", async () => {
  let endSync
  globalThis[SYNCS_KEY] = new Map([
    [join(root, ".strava"), new Promise((done) => (endSync = done))],
  ])
  const context = createContext()
  const load = stravaActivityTilesLoader().load(context)

  await new Promise((done) => setTimeout(done, 20))
  expect(stravaTiles.computeTiles).not.toHaveBeenCalled()

  await strava.writeActivity(walk(1, "2024-01-01T10:00:00Z", paris))
  endSync()
  await load
  expect(context.store.keys()).toEqual(["1"])
})

test("reads .strava and warns when several syncs are registered", async () => {
  globalThis[SYNCS_KEY] = new Map([
    [join(root, "one"), new Promise(() => {})],
    [join(root, "two"), new Promise(() => {})],
  ])
  const context = createContext()

  await stravaActivityTilesLoader().load(context)

  expect(stravaTiles.computeTiles).toHaveBeenCalledOnce()
  expect(context.logger.warn).toHaveBeenCalledOnce()
})

test("computes again after a failure", async () => {
  globalThis[SYNCS_KEY] = new Map([
    [join(root, ".strava"), Promise.reject(new Error("boom"))],
  ])

  await expect(
    stravaActivityTilesLoader().load(createContext())
  ).rejects.toThrow("boom")

  globalThis[SYNCS_KEY] = new Map()
  await stravaActivityTilesLoader().load(createContext())

  expect(stravaTiles.computeTiles).toHaveBeenCalledOnce()
})

test("neither parses nor stores an entry whose digest did not change", async () => {
  await strava.writeActivity(walk(1, "2024-01-01T10:00:00Z", paris))
  const first = createContext()
  await stravaActivityTilesLoader().load(first)
  const second = createContext(createStore({1: first.store.get("1")}))

  await stravaActivityTilesLoader().load(second)

  expect(second.parseData).not.toHaveBeenCalled()
  expect(second.store.set).not.toHaveBeenCalled()
})

test("deletes the entries of the activities that are gone", async () => {
  const context = createContext(createStore({gone: {id: "gone", digest: "x"}}))

  await stravaActivityTilesLoader().load(context)

  expect(context.store.delete).toHaveBeenCalledWith("gone")
})

test("names the loaders and declares their schema", () => {
  const loaders = [
    stravaActivityTilesLoader(),
    stravaAthleteTilesLoader(),
    stravaRouteTilesLoader(),
  ]

  expect(loaders.map(({name}) => name)).toEqual([
    "strava-activity-tiles-loader",
    "strava-athlete-tiles-loader",
    "strava-route-tiles-loader",
  ])
  loaders.forEach(({schema}) => expect(schema).toBeDefined())
})

test("validates the entries", () => {
  const tile = {x: 1, y: 2}

  expect(
    createStravaActivityTilesSchema().parse({id: "1", tiles: [tile]})
  ).toEqual({id: "1", tiles: [tile]})
  expect(
    createStravaRouteTilesSchema().parse({id: "7", all: [tile], new: []})
  ).toEqual({id: "7", all: [tile], new: []})
  expect(
    createStravaAthleteTilesSchema().parse({
      id: "42",
      parts: {},
      monthly: [],
    })
  ).toEqual({id: "42", parts: {}, monthly: []})
  expect(() => createStravaActivityTilesSchema().parse({id: "1"})).toThrow()
})
