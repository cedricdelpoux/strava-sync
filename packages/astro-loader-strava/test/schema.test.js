import {expect, test} from "vitest"

import {
  createStravaActivitySchema,
  createStravaAthleteSchema,
  createStravaRouteSchema,
} from "../index.js"

test("validates an activity and keeps the fields it does not know", () => {
  const data = createStravaActivitySchema().parse({
    id: "1",
    name: "Morning run",
    type: "Run",
    distance: 5000,
    moving_time: 1500,
    elapsed_time: 1600,
    total_elevation_gain: 30,
    start_date: "2026-01-01T07:00:00Z",
    start_date_local: "2026-01-01T08:00:00Z",
    coordinates: [[2.1, 48.8]],
    laps: [{id: "2"}],
  })

  expect(data.start_date).toBeInstanceOf(Date)
  expect(data.laps).toEqual([{id: "2"}])
})

test("rejects an activity without a name", () => {
  expect(() => createStravaActivitySchema().parse({id: "1"})).toThrow()
})

test("validates a route, with or without coordinates", () => {
  const schema = createStravaRouteSchema()

  expect(
    schema.parse({id: "1", name: "A", distance: 10, updated_at: "2026-01-01"})
      .updated_at
  ).toBeInstanceOf(Date)
  expect(
    schema.parse({id: "1", name: "A", distance: 10, description: null})
      .coordinates
  ).toBeUndefined()
})

test("validates an athlete", () => {
  expect(
    createStravaAthleteSchema().parse({
      id: "7",
      firstname: "Ada",
      lastname: "L",
      stats: {},
    }).stats
  ).toEqual({})
})
