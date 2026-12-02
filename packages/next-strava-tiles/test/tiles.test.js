import {mkdir, mkdtemp, rm, writeFile} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"

import {afterEach, beforeEach, expect, test} from "vitest"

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
  athlete: {parts: {squareSize: 1}},
  routes: {7: {all: [{x: 1, y: 2}], new: []}},
}

test("reads the tiles of an activity", async () => {
  await write(tiles)

  expect(await getActivityTiles("1", paths())).toEqual([{x: 1, y: 2}])
  expect(await getActivityTiles(1, paths())).toEqual([{x: 1, y: 2}])
})

test("reads the tiles of the athlete", async () => {
  await write(tiles)

  expect(await getAthleteTiles(paths())).toEqual({parts: {squareSize: 1}})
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
