import {EventEmitter} from "node:events"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import {PassThrough} from "node:stream"

import {spawn} from "node:child_process"
import {prepareOsm} from "strava-match"
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest"

import {prepare} from "../index.js"

vi.mock("node:child_process", () => ({spawn: vi.fn()}))
vi.mock("strava-match", () => ({prepareOsm: vi.fn()}))

let dir

// A process that prints `stdout` and ends with `code`
const fakeProcess = ({stdout = "", stderr = "", code = 0, error}) => {
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
  })

  setImmediate(() => {
    if (error) return child.emit("error", error)

    child.stdout.end(stdout)
    child.stderr.end(stderr)
    setImmediate(() => child.emit("close", code))
  })

  return child
}

const info = {
  home: "/venv/lib/valhalla",
  config: {
    mjolnir: {
      tile_dir: "",
      admin: "/default",
      timezone: "/tz",
      max_cache_size: 1,
    },
    service_limits: {trace: {max_shape: 16000, max_distance: 200000}},
  },
}

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "strava-match-valhalla-"))
  vi.mocked(prepareOsm).mockImplementation(async ({dir: folder}) => {
    const network = path.join(folder, "network.osm.pbf")

    await fs.writeFile(network, "pbf")

    return {pbf: network}
  })
})

afterEach(async () => {
  vi.mocked(spawn).mockReset()
  vi.mocked(prepareOsm).mockReset()
  await fs.rm(dir, {recursive: true, force: true})
})

describe("prepare", () => {
  it("filters the data, writes the configuration and builds the tiles", async () => {
    vi.mocked(spawn).mockImplementation((command) =>
      fakeProcess({
        stdout: command.endsWith("python") ? JSON.stringify(info) : "",
      })
    )

    const logger = {info: vi.fn(), warn: vi.fn(), error: vi.fn()}

    await prepare({
      pbf: ["a.osm.pbf", "b.osm.pbf"],
      bbox: [-2, 42.3, 4, 45],
      dir,
      logger,
      python: "/venv/bin/python",
    })

    expect(prepareOsm).toHaveBeenCalledWith({
      pbf: ["a.osm.pbf", "b.osm.pbf"],
      bbox: [-2, 42.3, 4, 45],
      dir,
      logger,
    })

    const network = path.join(dir, "network.osm.pbf")
    const config = path.join(dir, "valhalla.json")

    expect(
      vi
        .mocked(spawn)
        .mock.calls.map(([command, args]) => [command, ...args.slice(-3)])
    ).toEqual([
      [
        "/venv/bin/python",
        expect.stringMatching(/actor\.py$/),
        "info",
        path.join(dir, "tiles"),
      ],
      ["/venv/lib/valhalla/bin/valhalla_build_admins", "-c", config, network],
      ["/venv/lib/valhalla/bin/valhalla_build_tiles", "-c", config, network],
    ])
    // No shell, the arguments go as an array
    expect(
      vi
        .mocked(spawn)
        .mock.calls.every(
          ([, args, options]) => Array.isArray(args) && !options.shell
        )
    ).toBe(true)
  })

  it("writes the configuration the matching needs", async () => {
    vi.mocked(spawn).mockImplementation(() =>
      fakeProcess({stdout: JSON.stringify(info)})
    )
    await prepare({pbf: "a.osm.pbf", dir})

    const config = JSON.parse(
      await fs.readFile(path.join(dir, "valhalla.json"), "utf8")
    )

    expect(config.mjolnir).toMatchObject({
      admin: path.join(dir, "admins.sqlite"),
      timezone: "",
      landmarks: "",
      traffic_extract: "",
      transit_dir: "",
      transit_feeds_dir: "",
      max_cache_size: 1,
    })
    expect(config.service_limits.trace).toEqual({
      max_shape: 20000,
      max_distance: 500000,
      max_search_radius: 200,
      max_gps_accuracy: 200,
    })
  })

  it("removes the filtered file it built the tiles from", async () => {
    vi.mocked(spawn).mockImplementation(() =>
      fakeProcess({stdout: JSON.stringify(info)})
    )
    await prepare({pbf: "a.osm.pbf", dir})

    await expect(fs.access(path.join(dir, "network.osm.pbf"))).rejects.toThrow()
  })

  it("stops with what the tool says when the tiles fail", async () => {
    vi.mocked(spawn).mockImplementation((command) =>
      command.endsWith("valhalla_build_tiles")
        ? fakeProcess({code: 1, stderr: "out of memory"})
        : fakeProcess({stdout: JSON.stringify(info)})
    )

    await expect(prepare({pbf: "a.osm.pbf", dir})).rejects.toThrow(
      "valhalla_build_tiles failed (1): out of memory"
    )
  })

  it("keeps the filtered file and says how to go on without pyvalhalla", async () => {
    vi.mocked(spawn).mockImplementation(() => fakeProcess({code: 3}))

    const logger = {info: vi.fn(), warn: vi.fn(), error: vi.fn()}

    await prepare({pbf: "a.osm.pbf", dir, logger})

    expect(spawn).toHaveBeenCalledTimes(1)
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining(path.join(dir, "network.osm.pbf"))
    )
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining("pip install pyvalhalla")
    )

    const config = JSON.parse(
      await fs.readFile(path.join(dir, "valhalla.json"), "utf8")
    )

    expect(config.service_limits.trace.max_shape).toBe(20000)
    await expect(
      fs.access(path.join(dir, "network.osm.pbf"))
    ).resolves.toBeUndefined()
  })

  it("says so when Python is not found", async () => {
    vi.mocked(spawn).mockImplementation(() =>
      fakeProcess({error: Object.assign(new Error("spawn"), {code: "ENOENT"})})
    )

    await expect(
      prepare({pbf: "a.osm.pbf", dir, python: "nopython"})
    ).rejects.toThrow("nopython was not found")
  })
})
