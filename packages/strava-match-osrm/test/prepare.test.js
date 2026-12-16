import {EventEmitter} from "node:events"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import {PassThrough} from "node:stream"

import {spawn} from "node:child_process"
import {prepareOsm} from "strava-match"
import {afterEach, beforeEach, describe, expect, it, vi} from "vitest"

import {parseWayNodes} from "../lib/prepare.js"
import {openNodeTable} from "../lib/node-table.js"
import {prepare} from "../index.js"

vi.mock("node:child_process", () => ({spawn: vi.fn()}))
vi.mock("strava-match", () => ({prepareOsm: vi.fn()}))

let dir

const fakeProcess = ({stdout = "", stderr = "", code = 0}) => {
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
  })

  setImmediate(() => {
    child.stdout.end(stdout)
    child.stderr.end(stderr)
    setImmediate(() => child.emit("close", code))
  })

  return child
}

const opl =
  "w10 v1 T highway=path Nn1,n2,n3\nn5 v1 x1 y2\nw11 v1 T highway=track Nn3,n4\n"

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "strava-match-osrm-"))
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

describe("parseWayNodes", () => {
  it("reads the nodes of a way line and skips the others", () => {
    expect(parseWayNodes("w10 v1 T highway=path Nn1,n2,n3")).toEqual({
      id: 10,
      nodes: [1, 2, 3],
    })
    expect(parseWayNodes("n5 v1 x1 y2")).toBeNull()
  })
})

describe("prepare", () => {
  it("writes the node table and builds both profiles", async () => {
    vi.mocked(spawn).mockImplementation((command) =>
      fakeProcess({stdout: command === "osmium" ? opl : ""})
    )

    await prepare({pbf: "a.osm.pbf", dir})

    const commands = vi
      .mocked(spawn)
      .mock.calls.map(([command]) => path.basename(command))

    expect(commands).toEqual([
      "osmium",
      ...["foot", "bicycle"].flatMap(() => [
        "osrm-extract",
        "osrm-partition",
        "osrm-customize",
      ]),
    ])
    expect(
      vi
        .mocked(spawn)
        .mock.calls.every(
          ([, args, options]) => Array.isArray(args) && !options.shell
        )
    ).toBe(true)

    const table = await openNodeTable(path.join(dir, "nodes.bin"))

    expect(await table.getWayId(1, 2)).toBe(10)
    expect(await table.getWayId(3, 4)).toBe(11)
    expect(await table.getWayId(1, 4)).toBeNull()
    await table.close()
    await expect(fs.access(path.join(dir, "network.osm.pbf"))).rejects.toThrow()
  })

  it("reports a failing tool", async () => {
    vi.mocked(spawn).mockImplementation(() =>
      fakeProcess({stderr: "boom", code: 1})
    )

    await expect(prepare({pbf: "a.osm.pbf", dir})).rejects.toThrow(
      /osmium failed \(1\): boom/
    )
  })
})
