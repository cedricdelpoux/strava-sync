import {rm} from "node:fs/promises"
import {resolve} from "node:path"

import {afterEach, beforeEach, expect, test, vi} from "vitest"

import {syncStrava} from "strava-sync"

vi.mock("strava-sync", () => ({syncStrava: vi.fn()}))

const BUILD = "phase-production-build"
const SYNC_KEY = Symbol.for("next-strava")

let withStrava

beforeEach(async () => {
  vi.resetModules()
  delete process.env.NEXT_STRAVA_SYNCED
  delete process.env.NEXT_STRAVA_STORE_DIR
  delete globalThis[SYNC_KEY]
  vi.mocked(syncStrava).mockReset().mockResolvedValue(undefined)
  ;({withStrava} = await import("../lib/with-strava.js"))
})

afterEach(async () => {
  await rm(resolve(".strava-test"), {recursive: true, force: true})
})

const createOptions = (more = {}) => ({
  stravaClientId: "ID",
  stravaClientSecret: "SECRET",
  stravaToken: "TOKEN",
  storeDir: ".strava-test",
  logger: {debug: vi.fn(), info: vi.fn(), warn: vi.fn()},
  ...more,
})

test("syncs once on build and passes the options through", async () => {
  const options = createOptions()

  await withStrava({reactStrictMode: true}, options)(BUILD, {})

  expect(syncStrava).toHaveBeenCalledTimes(1)
  expect(syncStrava).toHaveBeenCalledWith({
    ...options,
    storeDir: resolve(".strava-test"),
  })
})

test("logs with a strava prefix by default", async () => {
  const options = createOptions({logger: undefined})
  const log = vi.spyOn(console, "log").mockImplementation(() => {})

  await withStrava({}, {...options, debug: true})(BUILD, {})

  const {logger: defaultLogger} = vi.mocked(syncStrava).mock.calls[0][0]
  defaultLogger.info("hello")
  defaultLogger.debug("details")

  expect(log).toHaveBeenCalledWith("strava: hello")
  expect(log).toHaveBeenCalledWith("strava: details")
  log.mockRestore()
})

test("keeps the debug messages quiet without the debug option", async () => {
  const options = createOptions({logger: undefined})
  const log = vi.spyOn(console, "log").mockImplementation(() => {})

  await withStrava({}, options)(BUILD, {})
  vi.mocked(syncStrava).mock.calls[0][0].logger.debug("details")

  expect(log).not.toHaveBeenCalled()
  log.mockRestore()
})

test("does not sync again when the config is loaded again", async () => {
  const config = withStrava({}, createOptions())

  await Promise.all([config(BUILD, {}), config(BUILD, {})])
  await config("phase-development-server", {})

  expect(syncStrava).toHaveBeenCalledTimes(1)
})

test("does not sync in a worker that inherits the environment", async () => {
  process.env.NEXT_STRAVA_SYNCED = "1"

  await withStrava({}, createOptions())(BUILD, {})

  expect(syncStrava).not.toHaveBeenCalled()
  expect(globalThis[SYNC_KEY]).toBeUndefined()
})

test("does not sync outside of dev and build", async () => {
  await withStrava({}, createOptions())("phase-production-server", {})

  expect(syncStrava).not.toHaveBeenCalled()
})

test("records the sync and its store directory for the wrappers that follow", async () => {
  await withStrava({}, createOptions())(BUILD, {})

  expect(globalThis[SYNC_KEY].storeDir).toBe(resolve(".strava-test"))
  await expect(globalThis[SYNC_KEY].promise).resolves.toBeUndefined()
})

test("hands the store directory to the pages", async () => {
  await withStrava({}, createOptions())(BUILD, {})

  expect(process.env.NEXT_STRAVA_STORE_DIR).toBe(resolve(".strava-test"))
})

test("uses .strava by default", async () => {
  await withStrava({}, {...createOptions(), storeDir: undefined})(BUILD, {})

  expect(globalThis[SYNC_KEY].storeDir).toBe(resolve(".strava"))
})

test("fails the build when the sync fails", async () => {
  vi.mocked(syncStrava).mockRejectedValue(new Error("boom"))

  await expect(withStrava({}, createOptions())(BUILD, {})).rejects.toThrow(
    "boom"
  )
})

test("returns the config, with strava-sync kept out of the server bundle", async () => {
  const nextConfig = {reactStrictMode: true, serverExternalPackages: ["sharp"]}

  const config = await withStrava(nextConfig, createOptions())(BUILD, {})

  expect(config).toEqual({
    reactStrictMode: true,
    serverExternalPackages: ["sharp", "strava-sync"],
  })
  expect(nextConfig.serverExternalPackages).toEqual(["sharp"])
})

test("resolves a config function with its phase and context", async () => {
  const nextConfig = vi.fn(async () => ({output: "export"}))
  const context = {defaultConfig: {}}

  const config = await withStrava(nextConfig, createOptions())(BUILD, context)

  expect(nextConfig).toHaveBeenCalledWith(BUILD, context)
  expect(config).toEqual({
    output: "export",
    serverExternalPackages: ["strava-sync"],
  })
})
