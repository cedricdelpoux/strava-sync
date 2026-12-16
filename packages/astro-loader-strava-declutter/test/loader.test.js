import {mkdtemp, rm} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {pathToFileURL} from "node:url"

import {afterEach, beforeEach, expect, test, vi} from "vitest"
import {declutterActivities} from "strava-declutter"
import {createFileStore} from "strava-sync"

import {createStravaDeclutterSchema, stravaDeclutterLoader} from "../index.js"

vi.mock("strava-declutter", async (importOriginal) => ({
  ...(await importOriginal()),
  declutterActivities: vi.fn(),
}))

const SYNCS_KEY = Symbol.for("astro-loader-strava")

let root
let strava

beforeEach(async () => {
  delete globalThis[SYNCS_KEY]
  vi.mocked(declutterActivities).mockReset().mockResolvedValue({
    results: new Map(),
  })
  root = await mkdtemp(join(tmpdir(), "astro-loader-strava-declutter-"))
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

const drawn = {hidden: false, reason: null, parts: [[[2, 48]]], stubs: []}
const covered = {hidden: true, reason: "already-traced"}

test("stores one entry per declutter, identified by its Strava id", async () => {
  vi.mocked(declutterActivities).mockResolvedValue({
    results: new Map([
      ["1", drawn],
      ["2", covered],
    ]),
  })
  const context = createContext()

  await stravaDeclutterLoader().load(context)

  expect(context.store.keys()).toEqual(["1", "2"])
  expect(context.store.get("2")).toEqual({
    id: "2",
    data: covered,
    digest: expect.any(String),
  })
})

test("declutters the activities of the store, normalized", async () => {
  await strava.writeActivity({id: 1, id_str: "1", athlete: {id: 7}})
  const filter = () => true

  await stravaDeclutterLoader({
    filter,
    minZoom: 8,
    maxZoom: 14,
    maxOverlapFactor: 0,
  }).load(createContext())

  expect(declutterActivities).toHaveBeenCalledWith(
    expect.objectContaining({
      activities: [{id: "1", athlete: {id: "7"}}],
      filter,
      minZoom: 8,
      maxZoom: 14,
      maxOverlapFactor: 0,
    })
  )
})

test("keeps the declutter in .strava-declutter, relative to the root", async () => {
  await stravaDeclutterLoader().load(createContext())
  await stravaDeclutterLoader({storeDir: "data/declutter"}).load(
    createContext()
  )

  const dirs = vi
    .mocked(declutterActivities)
    .mock.calls.map(([{store}]) => store.dir)

  expect(dirs).toEqual([
    join(root, ".strava-declutter"),
    join(root, "data/declutter"),
  ])
})

test("logs with the logger of Astro", async () => {
  const context = createContext()

  await stravaDeclutterLoader().load(context)

  expect(declutterActivities).toHaveBeenCalledWith(
    expect.objectContaining({logger: context.logger})
  )
})

test("reads the store once the sync of its directory is over", async () => {
  let endSync
  const syncs = new Map([
    [join(root, "data/strava"), new Promise((done) => (endSync = done))],
  ])
  globalThis[SYNCS_KEY] = syncs
  const load = stravaDeclutterLoader().load(createContext())

  await new Promise((done) => setTimeout(done, 20))
  expect(declutterActivities).not.toHaveBeenCalled()

  endSync()
  await load
  expect(declutterActivities).toHaveBeenCalledOnce()
})

test("reads .strava and warns when several syncs are registered", async () => {
  globalThis[SYNCS_KEY] = new Map([
    [join(root, "one"), new Promise(() => {})],
    [join(root, "two"), new Promise(() => {})],
  ])
  const context = createContext()

  await stravaDeclutterLoader().load(context)

  expect(declutterActivities).toHaveBeenCalledOnce()
  expect(context.logger.warn).toHaveBeenCalledOnce()
})

test("fails like the sync when it fails", async () => {
  globalThis[SYNCS_KEY] = new Map([
    [join(root, ".strava"), Promise.reject(new Error("boom"))],
  ])

  await expect(stravaDeclutterLoader().load(createContext())).rejects.toThrow(
    "boom"
  )
})

test("neither parses nor stores an entry whose digest did not change", async () => {
  vi.mocked(declutterActivities).mockResolvedValue({
    results: new Map([["1", drawn]]),
  })
  const first = createContext()
  await stravaDeclutterLoader().load(first)
  const second = createContext(createStore({1: first.store.get("1")}))

  await stravaDeclutterLoader().load(second)

  expect(second.parseData).not.toHaveBeenCalled()
  expect(second.store.set).not.toHaveBeenCalled()
})

test("deletes the entries of the activities that are gone", async () => {
  const context = createContext(createStore({gone: {id: "gone", digest: "x"}}))

  await stravaDeclutterLoader().load(context)

  expect(context.store.delete).toHaveBeenCalledWith("gone")
  expect(context.store.keys()).toEqual([])
})

test("names the loader and declares its schema", () => {
  const loader = stravaDeclutterLoader()

  expect(loader.name).toBe("strava-declutter-loader")
  expect(loader.schema).toBeDefined()
})

test("validates the declutter of a drawn and of a hidden activity", () => {
  const schema = createStravaDeclutterSchema()

  expect(schema.parse(drawn)).toEqual(drawn)
  expect(schema.parse(covered)).toEqual(covered)
  expect(() => schema.parse({hidden: "yes"})).toThrow()
})
