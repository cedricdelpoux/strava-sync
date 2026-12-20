import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"

import {afterEach, beforeEach, expect, test, vi} from "vitest"

vi.mock("node:fs/promises", async (importOriginal) => {
  const original = await importOriginal()

  return {...original, readFile: vi.fn(original.readFile)}
})

import {getActivityTiles, getAthleteTiles, getRouteTiles} from "../lib/tiles.js"

let storeDir

beforeEach(async () => {
  delete process.env.NEXT_STRAVA_TILES_DIR
  storeDir = await mkdtemp(join(tmpdir(), "next-strava-tiles-"))
})

afterEach(async () => {
  await rm(storeDir, {recursive: true, force: true})
})

const paths = () => ({storeDir})

const write = (tiles) =>
  writeFile(join(storeDir, "tiles.json"), JSON.stringify(tiles))

const tiles = {
  activities: {1: [{x: 1, y: 2}]},
  athlete: {parts: {maxSquare: {size: 1}}},
  routes: {7: {all: [{x: 1, y: 2}], new: []}},
}

test("reads the tiles of an activity", async () => {
  await write(tiles)

  expect(await getActivityTiles("1", paths())).toEqual([{x: 1, y: 2}])
  expect(await getActivityTiles(1, paths())).toEqual([{x: 1, y: 2}])
})

test("reads the tiles of the athlete", async () => {
  await write(tiles)

  expect(await getAthleteTiles(paths())).toEqual({
    parts: {maxSquare: {size: 1}},
  })
})

test("reads the tiles of a route", async () => {
  await write(tiles)

  expect(await getRouteTiles("7", paths())).toEqual({
    all: [{x: 1, y: 2}],
    new: [],
  })
})

test("returns null for what has no tiles", async () => {
  await write({activities: {}, athlete: null, routes: {}})

  expect(await getActivityTiles("1", paths())).toBeNull()
  expect(await getAthleteTiles(paths())).toBeNull()
  expect(await getRouteTiles("7", paths())).toBeNull()
})

test("reads nothing before the first computation", async () => {
  expect(await getActivityTiles("1", paths())).toBeNull()
  expect(await getAthleteTiles(paths())).toBeNull()
  expect(await getRouteTiles("7", paths())).toBeNull()
})

test("reads again a file that changed", async () => {
  await write(tiles)
  await getActivityTiles("1", paths())

  await new Promise((done) => setTimeout(done, 20))
  await write({...tiles, activities: {1: []}})

  expect(await getActivityTiles("1", paths())).toEqual([])
})

test("reads the directory the config handed over", async () => {
  await write(tiles)
  process.env.NEXT_STRAVA_TILES_DIR = storeDir

  expect(await getActivityTiles("1")).toEqual([{x: 1, y: 2}])
})

test("fails on a file that is not readable", async () => {
  await mkdir(storeDir, {recursive: true})
  await writeFile(join(storeDir, "tiles.json"), "{")

  await expect(getAthleteTiles(paths())).rejects.toThrow()
})

test("shares one read between parallel calls", async () => {
  await write(tiles)
  vi.mocked(readFile).mockClear()

  await Promise.all(
    Array.from({length: 50}, () => getActivityTiles("1", paths()))
  )

  expect(readFile).toHaveBeenCalledTimes(1)
})

test("reads again after a failed read", async () => {
  await write(tiles)
  vi.mocked(readFile).mockRejectedValueOnce(new Error("busy"))

  await expect(getActivityTiles("1", paths())).rejects.toThrow("busy")
  expect(await getActivityTiles("1", paths())).toEqual([{x: 1, y: 2}])
})
