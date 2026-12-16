import {EventEmitter} from "node:events"
import fs from "node:fs/promises"
import path from "node:path"
import {PassThrough, Readable} from "node:stream"

import {beforeEach, describe, expect, it, vi} from "vitest"

vi.mock("node:child_process", () => ({spawn: vi.fn()}))

const {spawn} = await import("node:child_process")
const {parseWayLine, prepareOsm} = await import("../lib/osm.js")
const {readWays, getWayTags} = await import("../lib/ways.js")
const {makeTempDir} = await import("./helpers.js")

const SIDEWALKS = [
  "n1 v1 x1.0 y2.0",
  "w100 v1 dV c1 t2020-01-01T00:00:00Z i1 uu Thighway=footway,footway=sidewalk Nn1,n2",
  "w101 v1 dV c1 t2020-01-01T00:00:00Z i1 uu Thighway=footway,footway=sidewalk Nn3,n4",
]
const NETWORK = [
  "w200 v1 dV c1 t2020-01-01T00:00:00Z i1 uu Thighway=residential,name=Rue%20%de%2c%%20%la%25%Paix%3d%x Nn1,n2",
  "w201 v1 dV c1 t2020-01-01T00:00:00Z i1 uu Thighway=track,tracktype=grade1,surface=asphalt Nn2,n3",
  "w202 v1 dV c1 t2020-01-01T00:00:00Z i1 uu Thighway=residential Nn3,n4",
  "w203 v1 dV c1 t2020-01-01T00:00:00Z i1 uu Thighway=service,access=private Nn4,n5",
]

let calls

// Stands in for osmium: it writes the outputs it is asked for and prints the OPL lines of the `cat`
const stubOsmium = ({sidewalks = SIDEWALKS, network = NETWORK} = {}) => {
  spawn.mockImplementation((command, args) => {
    calls.push([command, ...args])

    const child = new EventEmitter()
    const output = args[args.indexOf("-o") + 1]
    const isCat = args[0] === "cat"
    const lines = isCat
      ? output === "-" && args.at(-1).includes("sidewalks")
        ? sidewalks
        : network
      : []

    child.stderr = new PassThrough()
    child.stdout = isCat
      ? Readable.from(lines.map((line) => `${line}\n`))
      : null

    if (isCat) {
      child.stdout.on("end", () => setImmediate(() => child.emit("close", 0)))
    } else {
      setImmediate(async () => {
        await fs.writeFile(output, "pbf")
        child.emit("close", 0)
      })
    }

    return child
  })
}

beforeEach(() => {
  calls = []
  spawn.mockReset()
})

describe("parseWayLine", () => {
  it("reads the id and the decoded tags of a way", () => {
    expect(parseWayLine(NETWORK[0])).toEqual({
      id: 200,
      tags: {highway: "residential", name: "Rue de, la%Paix=x"},
    })
  })

  it("reads a way without tags and ignores the other objects", () => {
    expect(parseWayLine("w5 v1 dV c1 T Nn1,n2")).toEqual({id: 5, tags: {}})
    expect(parseWayLine("n1 v1 x1 y2")).toBeNull()
  })
})

describe("prepareOsm", () => {
  it("merges, extracts, filters, removes the sidewalks and writes the way tags", async () => {
    const dir = await makeTempDir()

    stubOsmium()

    const result = await prepareOsm({
      pbf: ["/data/a.osm.pbf", "/data/b.osm.pbf"],
      bbox: [-2, 42.3, 4, 45],
      dir,
    })

    expect(result).toEqual({pbf: path.join(dir, "network.osm.pbf")})
    expect(
      calls.map(([, ...args]) =>
        args.filter((a) => !a.startsWith(dir)).join(" ")
      )
    ).toEqual([
      "merge /data/a.osm.pbf /data/b.osm.pbf -O -o",
      "extract -b -2,42.3,4,45 -O -o",
      "tags-filter w/highway -O -o",
      "tags-filter -O -o w/footway=sidewalk",
      "cat -t way -f opl -o -",
      "removeid -i -O -o",
      "cat -t way -f opl -o -",
    ])
    expect(
      await fs
        .readFile(path.join(dir, "sidewalk-ids.txt"), "utf8")
        .catch(() => null)
    ).toBeNull()

    const table = await readWays(dir)

    expect(table.ways.size).toBe(4)
    expect(getWayTags(table, 201)).toEqual({
      highway: "track",
      tracktype: "grade1",
      surface: "asphalt",
      bicycle: undefined,
      access: undefined,
    })
    expect(getWayTags(table, 203).access).toBe("private")
    expect(getWayTags(table, 999)).toEqual({})
    expect((await fs.readdir(dir)).sort()).toEqual([
      "network.osm.pbf",
      "ways.json",
    ])
  })

  it("stores each distinct set of tags once", async () => {
    const dir = await makeTempDir()

    stubOsmium({
      sidewalks: [],
      network: [
        "w1 Thighway=path Nn1",
        "w2 Thighway=path Nn2",
        "w3 Thighway=track Nn3",
      ],
    })
    await prepareOsm({pbf: "/data/a.osm.pbf", dir})

    const content = JSON.parse(
      await fs.readFile(path.join(dir, "ways.json"), "utf8")
    )

    expect(content).toEqual({
      version: 1,
      tags: [
        ["path", "", "", "", ""],
        ["track", "", "", "", ""],
      ],
      ways: [1, 0, 2, 0, 3, 1],
    })
  })

  it("skips the merge, the extract and the removal when not needed", async () => {
    const dir = await makeTempDir()

    stubOsmium({sidewalks: []})
    await prepareOsm({pbf: "/data/a.osm.pbf", dir})

    expect(calls.map(([, command]) => command)).toEqual([
      "tags-filter",
      "tags-filter",
      "cat",
      "cat",
    ])
    expect(await fs.readFile(path.join(dir, "network.osm.pbf"), "utf8")).toBe(
      "pbf"
    )
  })

  it("logs each step", async () => {
    const logger = {info: vi.fn(), warn: vi.fn(), error: vi.fn()}

    stubOsmium()
    await prepareOsm({pbf: "/data/a.osm.pbf", dir: await makeTempDir(), logger})

    expect(logger.info.mock.calls.map(([message]) => message)).toEqual([
      "Keeping the highways",
      "Listing the sidewalks",
      "Removing 2 sidewalks",
      "Writing the way tags",
      "4 ways written to ways.json",
    ])
  })

  it("explains that osmium is needed", async () => {
    spawn.mockImplementation(() => {
      const child = new EventEmitter()

      child.stderr = new PassThrough()
      setImmediate(() =>
        child.emit("error", Object.assign(new Error("spawn"), {code: "ENOENT"}))
      )

      return child
    })

    await expect(
      prepareOsm({pbf: "/data/a.osm.pbf", dir: await makeTempDir()})
    ).rejects.toThrow(/osmium is required/)
  })

  it("reports an osmium failure with its message", async () => {
    spawn.mockImplementation(() => {
      const child = new EventEmitter()

      child.stderr = new PassThrough()
      setImmediate(() => {
        child.stderr.write("cannot open file")
        child.emit("close", 1)
      })

      return child
    })

    await expect(
      prepareOsm({pbf: "/data/a.osm.pbf", dir: await makeTempDir()})
    ).rejects.toThrow("osmium tags-filter failed: cannot open file")
  })
})
