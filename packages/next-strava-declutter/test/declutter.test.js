import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"

import {afterEach, beforeEach, expect, test, vi} from "vitest"
import {createDeclutterStore} from "strava-declutter"

import {getDeclutter, getDeclutters} from "../lib/declutter.js"

vi.mock("node:fs/promises", async (importOriginal) => {
  const original = await importOriginal()

  return {...original, readFile: vi.fn(original.readFile)}
})

let storeDir

beforeEach(async () => {
  delete process.env.NEXT_STRAVA_DECLUTTER_DIR
  storeDir = await mkdtemp(join(tmpdir(), "next-strava-declutter-"))
})

afterEach(async () => {
  await rm(storeDir, {recursive: true, force: true})
})

const paths = () => ({storeDir})

const write = (results) =>
  createDeclutterStore({dir: storeDir}).write("digest", {
    entries: [],
    results: new Map(Object.entries(results)),
  })

test("reads the declutter of an activity", async () => {
  await write({1: {hidden: true, reason: "covered"}})

  expect(await getDeclutter("1", paths())).toEqual({
    hidden: true,
    reason: "covered",
  })
  expect(await getDeclutter(1, paths())).toEqual({
    hidden: true,
    reason: "covered",
  })
})

test("returns null for an activity without declutter", async () => {
  await write({})

  expect(await getDeclutter("1", paths())).toBeNull()
})

test("reads every declutter by activity id", async () => {
  await write({
    1: {hidden: false, reason: null},
    2: {hidden: true, reason: "x"},
  })

  expect(await getDeclutters(paths())).toEqual({
    1: {hidden: false, reason: null},
    2: {hidden: true, reason: "x"},
  })
})

test("reads nothing before the first declutter", async () => {
  expect(await getDeclutters(paths())).toEqual({})
  expect(await getDeclutter("1", paths())).toBeNull()
})

test("reads again a store that changed", async () => {
  await write({1: {hidden: false, reason: null}})
  await getDeclutters(paths())

  await new Promise((done) => setTimeout(done, 20))
  await write({1: {hidden: true, reason: "x"}})

  expect((await getDeclutter("1", paths())).hidden).toBe(true)
})

test("reads the directory the config handed over", async () => {
  await write({1: {hidden: false, reason: null}})
  process.env.NEXT_STRAVA_DECLUTTER_DIR = storeDir

  expect(await getDeclutter("1")).toEqual({hidden: false, reason: null})
})

test("fails on a file that is not readable", async () => {
  await mkdir(storeDir, {recursive: true})
  await writeFile(join(storeDir, "results.json"), "{")

  await expect(getDeclutters(paths())).rejects.toThrow()
})

test("shares one read between parallel calls", async () => {
  await write({1: {hidden: true, reason: "covered"}})
  vi.mocked(readFile).mockClear()

  await Promise.all(Array.from({length: 50}, () => getDeclutter("1", paths())))

  expect(readFile).toHaveBeenCalledTimes(1)
})

test("reads again after a failed read", async () => {
  await write({1: {hidden: true, reason: "covered"}})
  vi.mocked(readFile).mockRejectedValueOnce(new Error("busy"))

  await expect(getDeclutter("1", paths())).rejects.toThrow("busy")
  expect(await getDeclutter("1", paths())).toEqual({
    hidden: true,
    reason: "covered",
  })
})
