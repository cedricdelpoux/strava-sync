import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import {spawn} from "node:child_process"
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest"

import {createEngine} from "../index.js"
import {fakeChild, fakeResponse, makePoints} from "./helpers.js"

vi.mock("node:child_process", () => ({spawn: vi.fn()}))

let dir

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "strava-match-valhalla-"))
  await fs.writeFile(path.join(dir, "valhalla.json"), "{}")
})

afterEach(async () => {
  vi.mocked(spawn).mockReset()
  await fs.rm(dir, {recursive: true, force: true})
})

const echoActor = (message, child) => {
  const {shape} = message.request

  child.say({
    id: message.id,
    result: fakeResponse(shape.map(({lat, lon}) => [lon, lat])),
  })
}

describe("createEngine with pyvalhalla", () => {
  it("starts one process, answers each request by id and closes it", async () => {
    const child = fakeChild(echoActor)

    vi.mocked(spawn).mockImplementation(() => {
      setImmediate(() => child.say({ready: true}))

      return child
    })

    const engine = await createEngine({dir, python: "/venv/bin/python"})
    const points = makePoints(6)
    const [first, second] = await Promise.all([
      engine.match({points, profile: "foot"}),
      engine.match({points: points.slice(0, 3), profile: "bicycle"}),
    ])

    expect(spawn).toHaveBeenCalledTimes(1)
    expect(spawn).toHaveBeenCalledWith(
      "/venv/bin/python",
      [
        expect.stringMatching(/actor\.py$/),
        "serve",
        path.join(dir, "valhalla.json"),
      ],
      expect.anything()
    )
    expect(first.edges).toHaveLength(5)
    expect(second.edges).toHaveLength(2)
    expect(child.written.map((message) => message.id)).toEqual([1, 2])
    expect(child.written[1].request.costing).toBe("bicycle")

    await engine.close()
    expect(child.stdin.writableEnded).toBe(true)
  })

  it("rejects the activity that Valhalla fails on and goes on", async () => {
    const child = fakeChild((message, fakeProcess) =>
      message.id === 1
        ? fakeProcess.say({id: 1, error: "No suitable edges near location"})
        : echoActor(message, fakeProcess)
    )

    vi.mocked(spawn).mockImplementation(() => {
      setImmediate(() => child.say({ready: true}))

      return child
    })

    const engine = await createEngine({dir})

    await expect(
      engine.match({points: makePoints(3), profile: "foot"})
    ).rejects.toThrow("No suitable edges")
    await expect(
      engine.match({points: makePoints(3), profile: "foot"})
    ).resolves.toHaveProperty("edges")
  })

  it("says to install pyvalhalla when the module is missing", async () => {
    const child = fakeChild()

    vi.mocked(spawn).mockImplementation(() => {
      setImmediate(() => child.emit("close", 3))

      return child
    })

    await expect(createEngine({dir, python: "python3"})).rejects.toThrow(
      /pip install pyvalhalla.*url/s
    )
  })

  it("says so when Python is not found", async () => {
    const child = fakeChild()

    vi.mocked(spawn).mockImplementation(() => {
      setImmediate(() =>
        child.emit("error", Object.assign(new Error("spawn"), {code: "ENOENT"}))
      )

      return child
    })

    await expect(createEngine({dir, python: "nopython"})).rejects.toThrow(
      "nopython was not found"
    )
  })

  it("reports a Valhalla that cannot start, with its message", async () => {
    const child = fakeChild()

    vi.mocked(spawn).mockImplementation(() => {
      setImmediate(() => child.say({fatal: "Failed to load tiles"}))

      return child
    })

    await expect(createEngine({dir})).rejects.toThrow("Failed to load tiles")
  })

  it("rejects the pending requests when the process dies", async () => {
    const child = fakeChild((message, fakeProcess) => {
      fakeProcess.stderr.write("Segmentation fault")
      setImmediate(() => fakeProcess.emit("close", 139))
    })

    vi.mocked(spawn).mockImplementation(() => {
      setImmediate(() => child.say({ready: true}))

      return child
    })

    const engine = await createEngine({dir})

    await expect(
      engine.match({points: makePoints(3), profile: "foot"})
    ).rejects.toThrow(/stopped \(139\).*Segmentation fault/)
    await expect(
      engine.match({points: makePoints(3), profile: "foot"})
    ).rejects.toThrow("closed")
  })

  it("logs the lines the Python process prints as warnings", async () => {
    const logger = {info: vi.fn(), warn: vi.fn(), error: vi.fn()}
    const child = fakeChild()

    vi.mocked(spawn).mockImplementation(() => {
      setImmediate(() => {
        child.stderr.write("tiles are old\n\nsecond line\n")
        child.say({ready: true})
      })

      return child
    })

    const engine = await createEngine({dir, logger})

    await vi.waitFor(() => expect(logger.warn).toHaveBeenCalledTimes(2))
    expect(logger.warn).toHaveBeenNthCalledWith(1, "tiles are old")
    expect(logger.warn).toHaveBeenNthCalledWith(2, "second line")
    await engine.close()
  })

  it("asks for prepare when the configuration is missing", async () => {
    await fs.rm(path.join(dir, "valhalla.json"))

    await expect(createEngine({dir})).rejects.toThrow("prepare")
    expect(spawn).not.toHaveBeenCalled()
  })
})
