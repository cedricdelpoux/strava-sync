import {mkdtemp, rm} from "node:fs/promises"
import {tmpdir} from "node:os"
import {join} from "node:path"

import {afterEach, beforeEach, expect, test} from "vitest"
import {createFileStore} from "strava-sync"

import {
  getActivities,
  getActivity,
  getAthlete,
  getRoute,
  getRoutes,
} from "../lib/activities.js"

let storeDir
let store

beforeEach(async () => {
  delete process.env.NEXT_STRAVA_STORE_DIR
  storeDir = await mkdtemp(join(tmpdir(), "next-strava-"))
  store = createFileStore({dir: storeDir})
})

afterEach(async () => {
  await rm(storeDir, {recursive: true, force: true})
})

const paths = () => ({storeDir})

const activity = (id, startDate, more = {}) => ({
  id,
  name: `Activity ${id}`,
  athlete: {id: 7},
  start_date: startDate,
  ...more,
})

test("returns the activities newest first, with their ids as strings", async () => {
  await store.writeActivity(activity(1, "2026-01-01T10:00:00Z"))
  await store.writeActivity(activity(2, "2026-02-01T10:00:00Z"))

  const activities = await getActivities(paths())

  expect(activities.map(({id}) => id)).toEqual(["2", "1"])
  expect(activities[0].athlete).toEqual({id: "7"})
})

test("returns no activity before the first sync", async () => {
  expect(await getActivities(paths())).toEqual([])
})

test("removes what the laps repeat of their activity", async () => {
  await store.writeActivity(
    activity(1, "2026-01-01T10:00:00Z", {
      laps: [{id: 5, activity: {id: 1}, athlete: {id: 7}, name: "Lap 1"}],
    })
  )

  expect((await getActivity("1", paths())).laps).toEqual([
    {id: "5", name: "Lap 1"},
  ])
})

test("rounds the coordinates and turns the stored ones back into numbers", async () => {
  await store.writeActivity(
    activity(1, "2026-01-01T10:00:00Z", {
      streams: {latlng: [[48.987654321, 2.123456789]]},
      start_latlng: ["48.5", 2.5],
    })
  )

  const {coordinates, start_latlng} = await getActivity(1, paths())

  expect(coordinates).toEqual([[2.12346, 48.98765]])
  expect(start_latlng).toEqual([48.5, 2.5])
})

test("returns null for an activity that is not synced", async () => {
  expect(await getActivity("404", paths())).toBeNull()
})

test("reads the store directory the config handed over", async () => {
  await store.writeActivity(activity(1, "2026-01-01T10:00:00Z"))
  process.env.NEXT_STRAVA_STORE_DIR = storeDir

  expect(await getActivities()).toHaveLength(1)
})

test("returns the routes, with the coordinates of their stream when it is current", async () => {
  await store.writeRoutes([
    {id: 1, id_str: "1", name: "A", updated_at: "u1", map: {}},
    {id: 2, id_str: "2", name: "B", updated_at: "u2", map: {}},
  ])
  await store.writeRouteStream("1", {
    updated_at: "u1",
    latlng: [[48, 2]],
  })
  await store.writeRouteStream("2", {updated_at: "old", latlng: [[1, 1]]})

  const routes = await getRoutes(paths())

  expect(routes.map(({id}) => id)).toEqual(["1", "2"])
  expect(routes[0].coordinates).toEqual([[2, 48]])
  expect(routes[1].coordinates).toBeUndefined()
  expect((await getRoute("2", paths())).name).toBe("B")
  expect(await getRoute("3", paths())).toBeNull()
})

test("returns no route without routes in the store", async () => {
  expect(await getRoutes(paths())).toEqual([])
})

test("returns the athlete without its raw routes", async () => {
  await store.writeAthlete({
    id: 7,
    firstname: "Ada",
    routes: [{id: 1}],
    koms: [{id: 3, athlete: {id: 7}, activity: {id: 9}}],
  })

  expect(await getAthlete(paths())).toEqual({
    id: "7",
    firstname: "Ada",
    koms: [{id: "3", activity: {id: "9"}}],
  })
})

test("returns null for an athlete that is not synced", async () => {
  expect(await getAthlete(paths())).toBeNull()
})

test("loads only the stream types asked", async () => {
  await store.writeActivity(
    activity(1, "2026-01-01T10:00:00Z", {
      streams: {latlng: [[10, 20]], distance: [0]},
    })
  )

  const [some] = await getActivities({...paths(), streams: ["distance"]})
  const [none] = await getActivities({...paths(), streams: []})
  const one = await getActivity(1, {...paths(), streams: ["latlng"]})

  expect(some.streams).toEqual({distance: [0]})
  expect(none.streams).toBeUndefined()
  expect(one.streams).toEqual({latlng: [[10, 20]]})
  expect(none.coordinates).toBeUndefined()
})
