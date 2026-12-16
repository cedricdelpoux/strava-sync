import {describe, expect, it, vi} from "vitest"

import {loadEngine} from "../utils/engine"

describe("loadEngine", () => {
  it("imports the package of the engine", async () => {
    const importModule = vi.fn().mockResolvedValue({createEngine: () => {}})

    await loadEngine("valhalla", importModule)

    expect(importModule).toHaveBeenCalledWith("strava-match-valhalla")
  })

  it("says how to install an engine that is missing", async () => {
    const importModule = vi
      .fn()
      .mockRejectedValue(
        Object.assign(
          new Error("Cannot find package 'strava-match-osrm' imported from x"),
          {code: "ERR_MODULE_NOT_FOUND"}
        )
      )

    await expect(loadEngine("osrm", importModule)).rejects.toThrow(
      "The engine strava-match-osrm is not installed, run `npm install strava-match-osrm`"
    )
  })

  it("keeps the other errors", async () => {
    const importModule = vi.fn().mockRejectedValue(new Error("boom"))

    await expect(loadEngine("valhalla", importModule)).rejects.toThrow("boom")
  })
})
