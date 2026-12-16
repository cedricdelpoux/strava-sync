import {mkdir, mkdtemp, readFile, rm, writeFile} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"

import {afterEach, beforeEach, expect, test, vi} from "vitest"
import {createMatchStore} from "strava-match"

import {getMatch, getMatches} from "../lib/match.js"

vi.mock("node:fs/promises", async (importOriginal) => {
  const original = await importOriginal()

  return {...original, readFile: vi.fn(original.readFile)}
})

let storeDir

beforeEach(async () => {
  delete process.env.NEXT_STRAVA_MATCH_DIR
  storeDir = await mkdtemp(join(tmpdir(), "next-strava-match-"))
})

afterEach(async () => {
  await rm(storeDir, {recursive: true, force: true})
})

const FC = {type: "FeatureCollection", features: []}
const FC2 = {type: "FeatureCollection", features: [{type: "Feature"}]}

const paths = () => ({storeDir})

const write = (results) =>
  createMatchStore({dir: storeDir}).write("digest", {
    entries: [],
    results: new Map(Object.entries(results)),
  })

test("reads the match of an activity", async () => {
  await write({1: FC})

  expect(await getMatch("1", paths())).toEqual(FC)
  expect(await getMatch(1, paths())).toEqual(FC)
})

test("returns undefined for an activity without match", async () => {
  await write({})

  expect(await getMatch("1", paths())).toBeUndefined()
})

test("reads every match by activity id", async () => {
  await write({
    1: FC,
    2: FC2,
  })

  expect(await getMatches(paths())).toEqual({
    1: FC,
    2: FC2,
  })
})

test("reads nothing before the first match", async () => {
  expect(await getMatches(paths())).toEqual({})
  expect(await getMatch("1", paths())).toBeUndefined()
})

test("reads again a store that changed", async () => {
  await write({1: FC})
  await getMatches(paths())

  await new Promise((done) => setTimeout(done, 20))
  await write({1: FC2})

  expect(await getMatch("1", paths())).toEqual(FC2)
})

test("reads the directory the config handed over", async () => {
  await write({1: FC})
  process.env.NEXT_STRAVA_MATCH_DIR = storeDir

  expect(await getMatch("1")).toEqual(FC)
})

test("fails on a file that is not readable", async () => {
  await mkdir(storeDir, {recursive: true})
  await writeFile(join(storeDir, "results.json"), "{")

  await expect(getMatches(paths())).rejects.toThrow()
})

test("shares one read between parallel calls", async () => {
  await write({1: FC})
  vi.mocked(readFile).mockClear()

  await Promise.all(Array.from({length: 50}, () => getMatch("1", paths())))

  expect(readFile).toHaveBeenCalledTimes(1)
})

test("reads again after a failed read", async () => {
  await write({1: FC})
  vi.mocked(readFile).mockRejectedValueOnce(new Error("busy"))

  await expect(getMatch("1", paths())).rejects.toThrow("busy")
  expect(await getMatch("1", paths())).toEqual(FC)
})
