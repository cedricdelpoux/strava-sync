import {expect, test} from "vitest"

import {normalizeActivity, normalizeAthlete} from "../lib/normalize.js"

test("normalizes the ids, the coordinates and the backlinks of an activity", () => {
  const activity = normalizeActivity({
    id: 1,
    id_str: "1",
    coordinates: [[1.234567, 2.345678]],
    start_latlng: ["43.5", 1.5],
    laps: [{id: 2, activity: {id: 1}, athlete: {id: 3}}],
  })

  expect(activity).toEqual({
    id: "1",
    coordinates: [[1.23457, 2.34568]],
    start_latlng: [43.5, 1.5],
    laps: [{id: "2"}],
  })
})

test("normalizes an athlete and drops the stored raw routes", () => {
  const athlete = normalizeAthlete({
    id: 1,
    routes: [{id: 9}],
    koms: [{id: 2, athlete: {id: 1}, activity: {id: 5}}],
  })

  expect(athlete).toEqual({id: "1", koms: [{id: "2", activity: {id: "5"}}]})
})
