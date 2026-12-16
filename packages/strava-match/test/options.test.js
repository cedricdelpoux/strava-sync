import {describe, expect, it} from "vitest"

import {checkMatchOptions} from "../index.js"

describe("checkMatchOptions", () => {
  it("accepts no option and valid ones", () => {
    expect(() => checkMatchOptions({})).not.toThrow()
    expect(() =>
      checkMatchOptions({
        engine: "osrm",
        engineOptions: {},
        filter: () => true,
        storeDir: "dir",
        maxDistanceFromGps: 0,
        minFallbackLength: 10,
        minOutAndBackLength: 5,
      })
    ).not.toThrow()
  })

  it.each([
    [{engine: 1}, "engine must be a string"],
    [{engineOptions: null}, "engineOptions must be an object"],
    [{engineOptions: "x"}, "engineOptions must be an object"],
    [{filter: "x"}, "filter must be a function"],
    [{storeDir: 1}, "storeDir must be a string"],
    [{maxDistanceFromGps: -1}, "maxDistanceFromGps must be a number of 0"],
    [{minFallbackLength: "5"}, "minFallbackLength must be a number of 0"],
    [{minOutAndBackLength: NaN}, "minOutAndBackLength must be a number of 0"],
  ])("rejects %j", (options, message) => {
    expect(() => checkMatchOptions(options)).toThrow(message)
  })
})
