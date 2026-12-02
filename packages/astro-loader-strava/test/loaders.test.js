import {mkdtemp, rm} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {pathToFileURL} from "node:url"

import {afterEach, beforeEach, expect, test, vi} from "vitest"
import {createFileStore, syncStrava} from "strava-sync"

import {
  stravaActivitiesLoader,
  stravaAthleteLoader,
  stravaRoutesLoader,
} from "../index.js"

vi.mock("strava-sync", async (importOriginal) => ({
  ...(await importOriginal()),
  syncStrava: vi.fn(),
}))

const SYNCS_KEY = Symbol.for("astro-loader-strava")

let root
let storeDir
let strava

beforeEach(async () => {
  delete globalThis[SYNCS_KEY]
  vi.mocked(syncStrava).mockReset().mockResolvedValue(undefined)
  root = await mkdtemp(join(tmpdir(), "astro-loader-strava-"))
  storeDir = join(root, ".strava")
  strava = createFileStore({dir: storeDir})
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

const options = (more = {}) => ({
  stravaClientId: "ID",
  stravaClientSecret: "SECRET",
  stravaToken: "TOKEN",
  ...more,
})

const activity = (id, more = {}) => ({
  id,
  name: `Activity ${id}`,
  athlete: {id: 7},
  ...more,
})

test("stores one entry per activity, identified by its Strava id", async () => {
  await strava.writeActivity(activity(1))
  await strava.writeActivity(activity(2))
  const context = createContext()

  await stravaActivitiesLoader(options()).load(context)

  expect(context.store.keys().sort()).toEqual(["1", "2"])
  expect(context.store.get("1")).toEqual({
    id: "1",
    data: {id: "1", name: "Activity 1", athlete: {id: "7"}},
    digest: expect.any(String),
  })
  expect(context.parseData).toHaveBeenCalledWith({
    id: "1",
    data: expect.objectContaining({name: "Activity 1"}),
  })
})

test("syncs into the store directory, relative to the root of the site", async () => {
  const context = createContext()
  const loaderOptions = options({storeDir: "data/strava"})

  await stravaActivitiesLoader(loaderOptions).load(context)

  expect(syncStrava).toHaveBeenCalledWith(
    expect.objectContaining({
      ...loaderOptions,
      storeDir: join(root, "data/strava"),
    })
  )
})

test("uses .strava by default", async () => {
  await stravaActivitiesLoader(options()).load(createContext())

  expect(syncStrava).toHaveBeenCalledWith(expect.objectContaining({storeDir}))
})

test("syncs once for the three collections", async () => {
  let resolveSync
  vi.mocked(syncStrava).mockReturnValue(new Promise((r) => (resolveSync = r)))
  const loads = [
    stravaActivitiesLoader(options()),
    stravaRoutesLoader(options()),
    stravaAthleteLoader(options()),
  ].map((loader) => loader.load(createContext()))

  await Promise.resolve()
  expect(syncStrava).toHaveBeenCalledTimes(1)
  expect(globalThis[SYNCS_KEY].get(storeDir)).toBeInstanceOf(Promise)

  resolveSync()
  await Promise.all(loads)
  expect(syncStrava).toHaveBeenCalledTimes(1)
})

test("reads the store only once the sync is over", async () => {
  let resolveSync
  vi.mocked(syncStrava).mockReturnValue(new Promise((r) => (resolveSync = r)))
  const context = createContext()
  const load = stravaActivitiesLoader(options()).load(context)

  await strava.writeActivity(activity(1))
  await new Promise((r) => setTimeout(r, 20))
  expect(context.store.set).not.toHaveBeenCalled()

  resolveSync()
  await load
  expect(context.store.set).toHaveBeenCalledOnce()
})

test("syncs again after a failure", async () => {
  vi.mocked(syncStrava).mockRejectedValueOnce(new Error("boom"))

  await expect(
    stravaActivitiesLoader(options()).load(createContext())
  ).rejects.toThrow("boom")
  await stravaActivitiesLoader(options()).load(createContext())

  expect(syncStrava).toHaveBeenCalledTimes(2)
})

test("maps the logger of the sync to the logger of Astro", async () => {
  const context = createContext()

  await stravaActivitiesLoader(options()).load(context)
  const {logger} = vi.mocked(syncStrava).mock.calls[0][0]
  logger.info("info")
  logger.warn("warn")
  logger.debug("debug")

  expect(context.logger.info).toHaveBeenCalledWith("info")
  expect(context.logger.warn).toHaveBeenCalledWith("warn")
  expect(context.logger.debug).toHaveBeenCalledWith("debug")
})

test("shows the debug messages with the debug option", async () => {
  const context = createContext()

  await stravaActivitiesLoader(options({debug: true})).load(context)
  vi.mocked(syncStrava).mock.calls[0][0].logger.debug("debug")

  expect(context.logger.info).toHaveBeenCalledWith("debug")
})

test("lets the extend option add fields to the activities", async () => {
  await strava.writeActivity(activity(1, {gear_id: "b1"}))
  const context = createContext()
  const extend = ({activity}) => {
    activity.isMountainBike = activity.gear_id === "b1"
  }

  await stravaActivitiesLoader(options({activities: {extend}})).load(context)

  expect(context.store.get("1").data.isMountainBike).toBe(true)
})

test("neither parses nor stores an entry whose digest did not change", async () => {
  await strava.writeActivity(activity(1))
  const first = createContext()
  await stravaActivitiesLoader(options()).load(first)
  const second = createContext(createStore({1: first.store.get("1")}))

  await stravaActivitiesLoader(options()).load(second)

  expect(second.parseData).not.toHaveBeenCalled()
  expect(second.store.set).not.toHaveBeenCalled()
})

test("deletes the entries of the activities that are gone", async () => {
  await strava.writeActivity(activity(1))
  const context = createContext(createStore({gone: {id: "gone", digest: "x"}}))

  await stravaActivitiesLoader(options()).load(context)

  expect(context.store.delete).toHaveBeenCalledWith("gone")
  expect(context.store.keys()).toEqual(["1"])
})

test("stores one entry per route, with the coordinates of its stream", async () => {
  await strava.writeRoutes([
    {id: 1, id_str: "1", name: "A", updated_at: "u", map: {}},
  ])
  await strava.writeRouteStream("1", {updated_at: "u", latlng: [[48, 2]]})
  const context = createContext()

  await stravaRoutesLoader(options()).load(context)

  expect(context.store.keys()).toEqual(["1"])
  expect(context.store.get("1").data.coordinates).toEqual([[2, 48]])
})

test("stores no route without routes in the store", async () => {
  const context = createContext()

  await stravaRoutesLoader(options()).load(context)

  expect(context.store.keys()).toEqual([])
})

test("stores the athlete as a single entry, linked to its routes", async () => {
  await strava.writeAthlete({id: 7, firstname: "Ada", lastname: "L"})
  await strava.writeRoutes([{id: 1, id_str: "1", name: "A", map: {}}])
  const context = createContext()

  await stravaAthleteLoader(options({athlete: {withRoutes: true}})).load(
    context
  )

  expect(context.store.keys()).toEqual(["7"])
  expect(context.store.get("7").data).toEqual({
    id: "7",
    firstname: "Ada",
    lastname: "L",
    routes: ["1"],
  })
})

test("lets the extend option of the athlete read the activities", async () => {
  await strava.writeAthlete({id: 7, firstname: "Ada", lastname: "L"})
  await strava.writeActivity(activity(1, {max_heartrate: 180}))
  await strava.writeActivity(activity(2, {max_heartrate: 190}))
  const context = createContext()
  const extend = ({activities, athlete}) => {
    athlete.heartrateMax = Math.max(...activities.map((a) => a.max_heartrate))
  }

  await stravaAthleteLoader(options({athlete: {extend}})).load(context)

  expect(context.store.get("7").data.heartrateMax).toBe(190)
})

test("stores no athlete before the first sync", async () => {
  const context = createContext()

  await stravaAthleteLoader(options()).load(context)

  expect(context.store.keys()).toEqual([])
})

test("names the loaders and declares their schema", () => {
  const loaders = [
    stravaActivitiesLoader(options()),
    stravaRoutesLoader(options()),
    stravaAthleteLoader(options()),
  ]

  expect(loaders.map(({name}) => name)).toEqual([
    "strava-activities-loader",
    "strava-routes-loader",
    "strava-athlete-loader",
  ])
  loaders.forEach(({schema}) => expect(schema).toBeDefined())
})
