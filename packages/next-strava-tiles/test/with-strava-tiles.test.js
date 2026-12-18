import {mkdtemp, readFile, rm} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join, resolve} from "node:path"

import {afterEach, beforeEach, expect, test, vi} from "vitest"
import {createFileStore} from "strava-sync"

const BUILD = "phase-production-build"
const SYNC_KEY = Symbol.for("next-strava")

let withStravaTiles
let root
let strava

beforeEach(async () => {
  vi.resetModules()
  delete process.env.NEXT_STRAVA_TILES_COMPUTED
  delete process.env.NEXT_STRAVA_TILES_DIR
  delete globalThis[SYNC_KEY]
  ;({withStravaTiles} = await import("../lib/with-strava-tiles.js"))
  root = await mkdtemp(join(tmpdir(), "next-strava-tiles-"))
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

const readTiles = async (dir = join(root, "tiles")) =>
  JSON.parse(await readFile(join(dir, "tiles.json"), "utf8"))

const walk = (id, start_date) => ({
  id,
  id_str: String(id),
  start_date,
  streams: {
    latlng: [
      [48.85, 2.35],
      [48.86, 2.36],
    ],
  },
})

test("writes the tiles of the activities once the sync is over", async () => {
  await strava.writeActivity(walk(1, "2024-01-01T10:00:00Z"))
  let endSync
  const config = withStravaTiles(
    synced(new Promise((done) => (endSync = done))),
    {storeDir: join(root, "tiles"), logger: logger()}
  )

  const loading = config(BUILD, {})
  await new Promise((done) => setTimeout(done, 20))
  await expect(readTiles()).rejects.toThrow()

  endSync()
  await loading
  const tiles = await readTiles()

  expect(tiles.activities["1"].length).toBeGreaterThan(0)
  expect(tiles.athlete.parts).toBeDefined()
  expect(tiles.routes).toEqual({})
})

test("tiles the routes of Strava, after the activities", async () => {
  await strava.writeActivity(walk(1, "2024-01-01T10:00:00Z"))
  await strava.writeRoutes([
    {
      id: 7,
      id_str: "7",
      name: "A",
      map: {},
      streams: undefined,
    },
  ])
  await strava.writeRouteStream("7", {
    updated_at: undefined,
    latlng: [
      [48.85, 2.35],
      [48.86, 2.36],
    ],
  })

  await withStravaTiles(synced(), {
    storeDir: join(root, "tiles"),
    logger: logger(),
  })(BUILD, {})

  expect(Object.keys((await readTiles()).routes)).toEqual(["7"])
})

test("skips the routes with routes.strava: false", async () => {
  await strava.writeRoutes([{id: 7, id_str: "7", name: "A", map: {}}])

  await withStravaTiles(synced(), {
    storeDir: join(root, "tiles"),
    routes: {strava: false},
    logger: logger(),
  })(BUILD, {})

  expect((await readTiles()).routes).toEqual({})
})

test("logs with a strava-tiles prefix by default", async () => {
  const log = vi.spyOn(console, "log").mockImplementation(() => {})

  await withStravaTiles(synced(), {storeDir: join(root, "tiles")})(BUILD, {})

  expect(log).toHaveBeenCalledWith(
    expect.stringMatching(/^strava-tiles: 0 tiles covered/)
  )
  log.mockRestore()
})

test("keeps the tiles in .strava-tiles by default", async () => {
  const cwd = process.cwd()

  process.chdir(root)
  try {
    await withStravaTiles(synced(), {logger: logger()})(BUILD, {})
  } finally {
    process.chdir(cwd)
  }

  expect((await readTiles(join(root, ".strava-tiles"))).routes).toEqual({})
})

test("fails when withStrava is not inside", async () => {
  await expect(withStravaTiles({})(BUILD, {})).rejects.toThrow(
    "withStrava must be inside withStravaTiles"
  )
})

test("computes once when the config is loaded again", async () => {
  const info = vi.fn()
  const config = withStravaTiles(synced(), {
    storeDir: join(root, "tiles"),
    logger: {...logger(), info},
  })

  await Promise.all([config(BUILD, {}), config(BUILD, {})])
  await config("phase-development-server", {})

  expect(info).toHaveBeenCalledTimes(1)
})

test("does nothing in a worker that inherits the environment", async () => {
  process.env.NEXT_STRAVA_TILES_COMPUTED = "1"

  await withStravaTiles({}, {storeDir: join(root, "tiles")})(BUILD, {})

  await expect(readTiles()).rejects.toThrow()
})

test("does nothing outside of dev and build", async () => {
  await withStravaTiles({}, {storeDir: join(root, "tiles")})(
    "phase-production-server",
    {}
  )

  await expect(readTiles()).rejects.toThrow()
})

test("returns the resolved config, with its phase and context", async () => {
  const context = {defaultConfig: {}}
  const nextConfig = vi.fn(async () => ({output: "export"}))

  const config = await withStravaTiles(
    async (phase, ctx) => {
      synced()

      return nextConfig(phase, ctx)
    },
    {storeDir: join(root, "tiles"), logger: logger()}
  )(BUILD, context)

  expect(nextConfig).toHaveBeenCalledWith(BUILD, context)
  expect(config).toEqual({output: "export"})
})

test("hands the directory to the pages", async () => {
  await withStravaTiles(synced(), {
    storeDir: join(root, "tiles"),
    logger: logger(),
  })(BUILD, {})

  expect(process.env.NEXT_STRAVA_TILES_DIR).toBe(resolve(root, "tiles"))
})
