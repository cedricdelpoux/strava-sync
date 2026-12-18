import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import {afterEach, beforeEach, expect, test, vi} from "vitest"

import {runCommand} from "../lib/cli/commands.js"
import {createFileStore} from "../lib/store.js"

let dir

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "strava-sync-"))
})

afterEach(() => fs.rm(dir, {recursive: true, force: true}))

test("keeps the layout of the Gatsby plugin store", async () => {
  const store = createFileStore({dir})

  await store.writeActivity({id: "1", name: "Ride"})
  await store.writeState({lastFetch: 1})
  await store.writeAthlete({id: "2"})
  await store.writeRoutes([{id: "3"}])
  await store.writeRouteStream("3", {updated_at: 1, latlng: []})

  expect((await fs.readdir(dir)).sort()).toEqual([
    "activities",
    "athlete.json",
    "route-streams",
    "routes.json",
    "state.json",
  ])
  expect(await fs.readdir(path.join(dir, "activities"))).toEqual(["1.json"])
  expect(await store.readActivities()).toEqual([{id: "1", name: "Ride"}])
  expect(await store.readRouteStream("3")).toEqual({updated_at: 1, latlng: []})
})

test("reads what is missing as empty, and deletes quietly", async () => {
  const store = createFileStore({dir})

  expect(await store.readActivities()).toEqual([])
  expect(await store.readActivity("1")).toBeNull()
  expect(await store.readState()).toEqual({})
  await expect(store.deleteActivity("1")).resolves.toBeUndefined()
})

test("names the file when its JSON is broken", async () => {
  const store = createFileStore({dir})

  await fs.mkdir(path.join(dir, "activities"))
  await fs.writeFile(path.join(dir, "activities", "1.json"), "{")

  await expect(store.readActivity("1")).rejects.toThrow("not valid JSON")
})

const ENCODED = "_pqdH_ulL_pR_pR"
const exists = (file) =>
  fs.access(path.join(dir, file)).then(
    () => true,
    () => false
  )
const readRaw = async (file) =>
  JSON.parse(await fs.readFile(path.join(dir, file), "utf8"))

test("writes the streams to one file per type and keeps them out of the activity", async () => {
  const store = createFileStore({dir})

  await store.writeActivity({
    id: "1",
    name: "Ride",
    coordinates: [[1, 1]],
    streams: {latlng: [[48.1, 2.2]], distance: [0]},
  })

  expect(await readRaw("activities/1.json")).toEqual({id: "1", name: "Ride"})
  expect(await readRaw("streams/latlng/1.json")).toEqual({data: [[48.1, 2.2]]})
  expect(await readRaw("streams/distance/1.json")).toEqual({data: [0]})
  expect(await store.readActivity("1")).toEqual({
    id: "1",
    name: "Ride",
    streams: {latlng: [[48.1, 2.2]], distance: [0]},
    coordinates: [[2.2, 48.1]],
  })
})

test("keeps a stream Strava had no data for", async () => {
  const store = createFileStore({dir})

  await store.writeActivity({id: "1", streams: {heartrate: null}})

  expect(await readRaw("streams/heartrate/1.json")).toEqual({data: null})
  expect((await store.readActivity("1")).streams).toEqual({heartrate: null})
})

test("leaves the types a write does not mention", async () => {
  const store = createFileStore({dir})

  await store.writeActivity({id: "1", streams: {latlng: [[1, 2]]}})
  await store.writeActivity({id: "1", streams: {distance: [0]}})

  expect((await store.readActivity("1")).streams).toEqual({
    latlng: [[1, 2]],
    distance: [0],
  })
})

test("loads only the stream types asked", async () => {
  const writer = createFileStore({dir})

  await writer.writeActivity({
    id: "1",
    streams: {latlng: [[48.1, 2.2]], distance: [0]},
  })

  const some = createFileStore({dir, streams: ["distance"]})
  const none = createFileStore({dir, streams: []})

  expect((await some.readActivity("1")).streams).toEqual({distance: [0]})
  expect(await none.readActivity("1")).toEqual({id: "1"})
  expect(await none.readActivities()).toEqual([{id: "1"}])
  expect(
    Object.keys((await createFileStore({dir}).readActivity("1")).streams).sort()
  ).toEqual(["distance", "latlng"])
})

test("computes the coordinates on read, from the latlng stream or the polyline", async () => {
  const store = createFileStore({dir})

  await store.writeActivity({id: "1", map: {summary_polyline: ENCODED}})
  await store.writeActivity({
    id: "2",
    map: {summary_polyline: ENCODED},
    streams: {latlng: [[10, 20]]},
  })

  expect((await store.readActivity("1")).coordinates).toHaveLength(2)
  expect((await store.readActivity("2")).coordinates).toEqual([[20, 10]])
  expect((await readRaw("activities/2.json")).coordinates).toBeUndefined()
  expect(
    (await createFileStore({dir, streams: []}).readActivity("2")).coordinates
  ).toHaveLength(2)
})

test("reads the old layout, ignoring its coordinates and filtering its streams", async () => {
  await fs.mkdir(path.join(dir, "activities"))
  await fs.writeFile(
    path.join(dir, "activities", "1.json"),
    JSON.stringify({
      id: "1",
      coordinates: [[9, 9]],
      streams: {latlng: [[10, 20]], distance: [0]},
    })
  )

  const store = createFileStore({dir})

  expect(await store.readActivity("1")).toEqual({
    id: "1",
    coordinates: [[20, 10]],
    streams: {latlng: [[10, 20]], distance: [0]},
  })
  expect(
    (await createFileStore({dir, streams: ["distance"]}).readActivity("1"))
      .streams
  ).toEqual({distance: [0]})
  expect(
    (await createFileStore({dir, streams: []}).readActivity("1")).streams
  ).toBeUndefined()
})

test("prefers the stream file over the inline stream", async () => {
  await fs.mkdir(path.join(dir, "activities"))
  await fs.writeFile(
    path.join(dir, "activities", "1.json"),
    JSON.stringify({id: "1", streams: {distance: [1]}})
  )
  await fs.mkdir(path.join(dir, "streams", "distance"), {recursive: true})
  await fs.writeFile(
    path.join(dir, "streams", "distance", "1.json"),
    JSON.stringify({data: [2]})
  )

  expect((await createFileStore({dir}).readActivity("1")).streams).toEqual({
    distance: [2],
  })
})

test("deletes the stream files with the activity", async () => {
  const store = createFileStore({dir})

  await store.writeActivity({id: "1", streams: {latlng: [[1, 2]]}})
  await store.writeActivity({id: "2", streams: {latlng: [[1, 2]]}})
  await store.deleteActivity("1")

  expect(await exists("activities/1.json")).toBe(false)
  expect(await exists("streams/latlng/1.json")).toBe(false)
  expect(await exists("streams/latlng/2.json")).toBe(true)
})

test("migrate moves an old store to the new layout, and can run again", async () => {
  await fs.mkdir(path.join(dir, "activities"))
  await fs.writeFile(
    path.join(dir, "activities", "1.json"),
    JSON.stringify({
      id: "1",
      coordinates: [[20, 10]],
      streams: {latlng: [[10, 20]], heartrate: null},
    })
  )

  const run = async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {})

    try {
      await runCommand("migrate", ["--dir", dir, "--no-config"])

      return log.mock.calls[0][0]
    } finally {
      log.mockRestore()
    }
  }

  expect(await run()).toContain("1 of 1 activities moved")
  expect(await readRaw("activities/1.json")).toEqual({id: "1"})
  expect(await readRaw("streams/latlng/1.json")).toEqual({data: [[10, 20]]})
  expect(await readRaw("streams/heartrate/1.json")).toEqual({data: null})
  expect(await run()).toContain("0 of 1 activities moved")
  expect((await createFileStore({dir}).readActivity("1")).coordinates).toEqual([
    [20, 10],
  ])
})
