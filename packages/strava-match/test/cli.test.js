import fs from "node:fs/promises"
import path from "node:path"

import {createFileStore} from "strava-sync"
import {beforeEach, describe, expect, it, vi} from "vitest"

import {runCli} from "../lib/cli.js"
import {silentLogger} from "../lib/logger.js"
import {at, makeTempDir, walk, writeWays} from "./helpers.js"

const fakeEngine = vi.hoisted(() => ({
  prepare: vi.fn(),
  createEngine: vi.fn(),
  close: vi.fn(),
}))

vi.mock("strava-match-fake", () => fakeEngine)

let dir

beforeEach(async () => {
  dir = await makeTempDir()
  fakeEngine.prepare.mockReset()
  fakeEngine.close.mockReset()
  fakeEngine.createEngine.mockReset()
})

const run = (args) => runCli(args, {logger: silentLogger})

describe("runCli prepare", () => {
  it("passes the data to the engine, with its own flags in camelCase", async () => {
    await run([
      "prepare",
      "--engine",
      "fake",
      "--pbf",
      "a.osm.pbf",
      "--pbf",
      "b.osm.pbf",
      "--bbox",
      "-2.0,42.3,4.0,45.0",
      "--dir",
      path.join(dir, "data"),
      "--python",
      "python3.12",
      "--tile-size=big",
      "--verbose",
    ])

    expect(fakeEngine.prepare).toHaveBeenCalledWith({
      pbf: ["a.osm.pbf", "b.osm.pbf"],
      bbox: [-2, 42.3, 4, 45],
      dir: path.join(dir, "data"),
      logger: silentLogger,
      python: "python3.12",
      tileSize: "big",
      verbose: true,
    })
  })

  it("keeps the data of an engine in its own folder by default", async () => {
    await run(["prepare", "--engine", "fake", "--pbf", "a.osm.pbf"])

    expect(fakeEngine.prepare.mock.calls[0][0].dir).toBe(
      path.resolve(".strava-match-fake")
    )
    expect(fakeEngine.prepare.mock.calls[0][0].bbox).toBeUndefined()
  })

  it("needs a PBF file and a valid bbox", async () => {
    await expect(run(["prepare", "--engine", "fake"])).rejects.toThrow(
      "--pbf is required"
    )
    await expect(
      run(["prepare", "--engine", "fake", "--pbf", "a", "--bbox", "1,2"])
    ).rejects.toThrow("--bbox needs four numbers")
  })
})

describe("runCli match", () => {
  it("matches a store, writes the result and closes the engine", async () => {
    const store = createFileStore({dir: path.join(dir, ".strava")})
    const data = path.join(dir, "data")
    const points = walk([0, 0], [200, 0], 10)

    await store.writeActivity({
      id: 1,
      sport_type: "Run",
      streams: {latlng: points.map(([lng, lat]) => [lat, lng])},
    })
    await writeWays(data, {7: {highway: "residential"}})

    const match = vi.fn(async ({points: given}) => ({
      edges: [{wayId: 7, coordinates: [at(0, 0), at(200, 0)]}],
      points: given.map(() => ({matched: true})),
    }))

    fakeEngine.createEngine.mockResolvedValue({
      dir: data,
      match,
      close: fakeEngine.close,
    })

    const out = path.join(dir, "out", "matched.json")

    await run([
      "match",
      "--engine",
      "fake",
      "--dir",
      data,
      "--store",
      path.join(dir, ".strava"),
      "--cache",
      path.join(dir, "cache"),
      "--out",
      out,
      "--max-distance-from-gps",
      "30",
      "--url",
      "http://localhost:8002",
    ])

    expect(fakeEngine.createEngine).toHaveBeenCalledWith({
      dir: data,
      logger: silentLogger,
      url: "http://localhost:8002",
    })
    expect(fakeEngine.close).toHaveBeenCalledOnce()

    const written = JSON.parse(await fs.readFile(out, "utf8"))

    expect(Object.keys(written)).toEqual(["1"])
    expect(written[1].type).toBe("FeatureCollection")
    expect((await fs.readdir(path.join(dir, "cache"))).sort()).toEqual([
      "results.json",
      "state.json",
    ])
  })

  it("closes the engine when matching fails", async () => {
    fakeEngine.createEngine.mockResolvedValue({
      dir: path.join(dir, "data"),
      match: vi.fn(),
      close: fakeEngine.close,
    })

    await expect(
      run([
        "match",
        "--engine",
        "fake",
        "--store",
        path.join(dir, "nothing"),
        "--cache",
        path.join(dir, "cache"),
        "--out",
        path.join(dir, "o.json"),
      ])
    ).resolves.toBeUndefined()
    expect(fakeEngine.close).toHaveBeenCalledOnce()
  })
})

describe("runCli errors", () => {
  it("says when the engine package is not installed", async () => {
    await expect(
      run(["match", "--engine", "not-installed-engine"])
    ).rejects.toThrow(
      "The engine strava-match-not-installed-engine is not installed, run `npm install strava-match-not-installed-engine`"
    )
  })

  it("needs an engine and a known command", async () => {
    await expect(run(["match"])).rejects.toThrow("--engine is required")
    await expect(run(["other"])).rejects.toThrow("Unknown command other")
  })

  it("prints the help", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {})

    await run(["--help"])
    await run(["match", "--help"])

    expect(log).toHaveBeenCalledTimes(2)
    expect(log.mock.calls[0][0]).toContain("Usage: strava-match")
    log.mockRestore()
  })
})
