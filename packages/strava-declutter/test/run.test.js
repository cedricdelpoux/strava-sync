import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import {describe, expect, it, vi} from "vitest"

import {declutterActivities} from "../lib/run.js"
import {createDeclutterStore} from "../lib/store.js"

const line = (id, startDate, fromLng, toLng) => ({
  id,
  start_date: startDate,
  coordinates: [
    [fromLng, 43.6],
    [toLng, 43.6],
  ],
})

const walk = line("walk", "2024-01-10T08:00:00Z", 1.4, 1.41)
const ride = line("ride", "2024-03-05T08:00:00Z", 1.37, 1.5)
const point = {
  id: "point",
  start_date: "2024-01-01T00:00:00Z",
  coordinates: [[1, 1]],
}

const createTemporaryStore = () =>
  createDeclutterStore({
    dir: path.join(
      fs.mkdtempSync(path.join(os.tmpdir(), "strava-declutter-")),
      "cache"
    ),
  })

describe("declutterActivities", () => {
  it("ignores the activities without a track or out of the filter", async () => {
    const {results} = await declutterActivities({
      activities: [walk, ride, point],
      filter: ({id}) => id !== "ride",
    })

    expect([...results.keys()]).toEqual(["walk"])
  })

  it("counts and logs what it did", async () => {
    const logger = {info: vi.fn(), warn: vi.fn(), error: vi.fn()}
    const counts = await declutterActivities({activities: [walk, ride], logger})

    expect(counts.shownCount + counts.hiddenCount).toBe(2)
    expect(counts.declutteredCount).toBe(2)
    expect(logger.info).toHaveBeenCalledOnce()
  })

  it("reuses the store on the next run", async () => {
    const store = createTemporaryStore()
    const options = {activities: [walk, ride], store}
    const first = await declutterActivities(options)
    const second = await declutterActivities(options)

    expect(second.declutteredCount).toBe(0)
    expect(second.results).toEqual(first.results)
  })

  it("declutters again when the zooms change", async () => {
    const store = createTemporaryStore()

    await declutterActivities({activities: [walk, ride], store})

    const {declutteredCount} = await declutterActivities({
      activities: [walk, ride],
      store,
      minZoom: 8,
    })

    expect(declutteredCount).toBe(2)
  })

  describe("getCoordinates", () => {
    const shifted = [
      [1.4, 43.7],
      [1.41, 43.7],
    ]
    const other = line("other", "2023-12-01T08:00:00Z", 1.2, 1.3)

    it("declutters the returned line instead of the GPS", async () => {
      const {results} = await declutterActivities({
        activities: [walk, ride],
        getCoordinates: ({id}) => (id === "walk" ? shifted : null),
      })

      // Away from the ride on the shifted line, so no longer hidden by it
      expect(results.get("walk").hidden).toBe(false)
      expect(results.get("walk").parts[0][0][1]).toBe(43.7)
      expect(results.get("ride").parts[0][0][1]).toBe(43.6)
    })

    it("keeps the GPS when it returns null or undefined", async () => {
      const plain = await declutterActivities({activities: [walk, ride]})
      const {results} = await declutterActivities({
        activities: [walk, ride],
        getCoordinates: ({id}) => (id === "walk" ? null : undefined),
      })

      expect(results).toEqual(plain.results)
    })

    it("declutters again only the activity whose line changed", async () => {
      const store = createTemporaryStore()
      const run = (walkLine) =>
        declutterActivities({
          activities: [walk, other],
          store,
          getCoordinates: ({id}) => (id === "walk" ? walkLine : null),
        })

      await run(shifted)

      expect((await run(shifted)).declutteredCount).toBe(0)
      expect((await run(null)).declutteredCount).toBe(1)
    })

    it.each([
      ["a string", "line"],
      ["one point", [[1, 43]]],
      [
        "a bad point",
        [
          [1, 43],
          ["1", 43],
        ],
      ],
      [
        "a 3D point",
        [
          [1, 43],
          [1, 43, 5],
        ],
      ],
    ])("rejects %s, naming the activity", async (_, value) => {
      await expect(
        declutterActivities({activities: [walk], getCoordinates: () => value})
      ).rejects.toThrow(/getCoordinates result for activity walk/)
    })

    it("rejects a getCoordinates that is not a function", async () => {
      await expect(
        declutterActivities({activities: [walk], getCoordinates: "no"})
      ).rejects.toThrow(/getCoordinates/)
    })
  })
})
