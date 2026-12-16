import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import {afterEach, beforeEach, describe, expect, it, vi} from "vitest"

import {createNodeTableBuilder} from "../lib/node-table.js"
import {createEngine} from "../index.js"

const osrmMatch = vi.fn()
const osrmConstructor = vi.fn()

vi.mock("@project-osrm/osrm", () => ({
  default: class {
    constructor(options) {
      osrmConstructor(options)
    }

    match(...args) {
      osrmMatch(...args)
    }
  },
}))

let dir

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "strava-match-osrm-"))

  const builder = createNodeTableBuilder()

  builder.add(10, [1, 2, 3])
  await builder.write(path.join(dir, "nodes.bin"))
  osrmMatch.mockImplementation((options, callback) =>
    callback(null, {
      matchings: [
        {
          geometry: {
            coordinates: [
              [1, 43],
              [1.0001, 43],
              [1.0002, 43],
            ],
          },
          legs: [{distance: 17, annotation: {nodes: [1, 2, 3]}}],
        },
      ],
      tracepoints: [
        {matchings_index: 0, waypoint_index: 0},
        {matchings_index: 0, waypoint_index: 1},
      ],
    })
  )
})

afterEach(async () => {
  vi.clearAllMocks()
  await fs.rm(dir, {recursive: true, force: true})
})

describe("createEngine", () => {
  it("matches a trace and returns the edges and points", async () => {
    const engine = await createEngine({dir})
    const result = await engine.match({
      points: [
        [1, 43],
        [1.0002, 43],
      ],
      profile: "foot",
    })

    expect(result.edges).toHaveLength(1)
    expect(result.edges[0].wayId).toBe(10)
    expect(result.points).toEqual([{matched: true}, {matched: true}])
    expect(osrmConstructor).toHaveBeenCalledWith(
      expect.objectContaining({
        path: path.join(dir, "foot", "map.osrm"),
        algorithm: "MLD",
      })
    )
    expect(osrmMatch.mock.calls[0][0]).toMatchObject({
      radiuses: [15, 15],
      tidy: true,
    })
    expect(osrmMatch.mock.calls[0][0]).not.toHaveProperty("timestamps")
    await engine.close()
  })

  it("widens the radius of noisy points", async () => {
    const engine = await createEngine({dir})

    await engine.match({
      points: [
        [1, 43],
        [1.0002, 43],
      ],
      profile: "bicycle",
      noisy: true,
    })

    expect(osrmMatch.mock.calls[0][0].radiuses).toEqual([30, 30])
    await engine.close()
  })

  it("rejects an unknown profile and a failing match", async () => {
    const engine = await createEngine({dir})

    await expect(engine.match({points: [], profile: "car"})).rejects.toThrow(
      /Unknown profile/
    )
    osrmMatch.mockImplementation((options, callback) =>
      callback(new Error("NoMatch"))
    )
    await expect(
      engine.match({points: [[1, 43]], profile: "foot"})
    ).rejects.toThrow("NoMatch")
    await engine.close()
  })
})
