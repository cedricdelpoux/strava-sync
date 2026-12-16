import {mkdtemp, rm} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join, resolve} from "node:path"

import {afterEach, beforeEach, expect, test, vi} from "vitest"
import {declutterActivities} from "strava-declutter"
import {createFileStore} from "strava-sync"

vi.mock("strava-declutter", async (importOriginal) => ({
  ...(await importOriginal()),
  declutterActivities: vi.fn(),
}))

const BUILD = "phase-production-build"
const SYNC_KEY = Symbol.for("next-strava")

let withStravaDeclutter
let root
let strava

beforeEach(async () => {
  vi.resetModules()
  delete process.env.NEXT_STRAVA_DECLUTTERED
  delete process.env.NEXT_STRAVA_DECLUTTER_DIR
  delete globalThis[SYNC_KEY]
  vi.mocked(declutterActivities).mockReset().mockResolvedValue({results: {}})
  ;({withStravaDeclutter} = await import("../lib/with-strava-declutter.js"))
  root = await mkdtemp(join(tmpdir(), "next-strava-declutter-"))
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

test("declutters the stored activities once the sync is over", async () => {
  await strava.writeActivity({id: 1, id_str: "1", name: "A", coordinates: []})
  let endSync
  const config = withStravaDeclutter(
    synced(new Promise((done) => (endSync = done))),
    {logger: logger()}
  )

  const loading = config(BUILD, {})
  await new Promise((done) => setTimeout(done, 20))
  expect(declutterActivities).not.toHaveBeenCalled()

  endSync()
  await loading
  expect(declutterActivities).toHaveBeenCalledOnce()
  expect(vi.mocked(declutterActivities).mock.calls[0][0].activities).toEqual([
    {id: "1", name: "A", coordinates: []},
  ])
})

test("passes the options and the declutter store", async () => {
  const options = {
    filter: () => true,
    minZoom: 8,
    maxZoom: 14,
    maxOverlapFactor: 0,
    storeDir: join(root, "declutter"),
    logger: logger(),
  }

  await withStravaDeclutter(synced(), options)(BUILD, {})

  const call = vi.mocked(declutterActivities).mock.calls[0][0]

  expect(call).toMatchObject({
    filter: options.filter,
    minZoom: 8,
    maxZoom: 14,
    maxOverlapFactor: 0,
    logger: options.logger,
  })
  expect(call.store.dir).toBe(join(root, "declutter"))
})

test("keeps the store in .strava-declutter by default", async () => {
  await withStravaDeclutter(synced())(BUILD, {})

  expect(vi.mocked(declutterActivities).mock.calls[0][0].store.dir).toBe(
    resolve(".strava-declutter")
  )
})

test("logs with a strava-declutter prefix by default", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {})

  await withStravaDeclutter(synced())(BUILD, {})
  vi.mocked(declutterActivities).mock.calls[0][0].logger.info("hello")

  expect(log).toHaveBeenCalledWith("strava-declutter: hello")
  log.mockRestore()
})

test("fails when withStrava is not inside", async () => {
  await expect(withStravaDeclutter({})(BUILD, {})).rejects.toThrow(
    "withStrava must be inside withStravaDeclutter"
  )
  expect(declutterActivities).not.toHaveBeenCalled()
})

test("declutters once when the config is loaded again", async () => {
  const config = withStravaDeclutter(synced(), {logger: logger()})

  await Promise.all([config(BUILD, {}), config(BUILD, {})])
  await config("phase-development-server", {})

  expect(declutterActivities).toHaveBeenCalledTimes(1)
})

test("does nothing in a worker that inherits the environment", async () => {
  process.env.NEXT_STRAVA_DECLUTTERED = "1"

  await withStravaDeclutter({})(BUILD, {})

  expect(declutterActivities).not.toHaveBeenCalled()
})

test("does nothing outside of dev and build", async () => {
  await withStravaDeclutter({})("phase-production-server", {})

  expect(declutterActivities).not.toHaveBeenCalled()
})

test("fails the build when the declutter fails", async () => {
  vi.mocked(declutterActivities).mockRejectedValue(new Error("boom"))

  await expect(withStravaDeclutter(synced())(BUILD, {})).rejects.toThrow("boom")
})

test("returns the resolved config, with its phase and context", async () => {
  const context = {defaultConfig: {}}
  const nextConfig = vi.fn(async () => ({output: "export"}))

  const config = await withStravaDeclutter(
    async (phase, ctx) => {
      synced()

      return nextConfig(phase, ctx)
    },
    {logger: logger()}
  )(BUILD, context)

  expect(nextConfig).toHaveBeenCalledWith(BUILD, context)
  expect(config).toEqual({output: "export"})
})

test("accepts a config object", async () => {
  synced()

  expect(await withStravaDeclutter({output: "export"})(BUILD, {})).toEqual({
    output: "export",
  })
})

test("hands the store directory to the pages", async () => {
  await withStravaDeclutter(synced(), {storeDir: join(root, "declutter")})(
    BUILD,
    {}
  )

  expect(process.env.NEXT_STRAVA_DECLUTTER_DIR).toBe(join(root, "declutter"))
})
