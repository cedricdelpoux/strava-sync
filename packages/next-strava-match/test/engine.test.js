import {expect, test} from "vitest"

import {loadEngine} from "../lib/engine.js"

test("loads the package of the engine", async () => {
  const engine = {createEngine: () => {}}

  expect(await loadEngine("x", async () => engine)).toBe(engine)
})

test("tells to install an engine that is missing", async () => {
  const missing = Object.assign(
    new Error("Cannot find package 'strava-match-x'"),
    {
      code: "ERR_MODULE_NOT_FOUND",
    }
  )

  await expect(
    loadEngine("x", async () => {
      throw missing
    })
  ).rejects.toThrow("npm install strava-match-x")
})

test("rethrows the other errors", async () => {
  await expect(
    loadEngine("x", async () => {
      throw new Error("boom")
    })
  ).rejects.toThrow("boom")
})
