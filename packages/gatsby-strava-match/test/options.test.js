import {describe, expect, it} from "vitest"

import {pluginOptionsSchema} from "../gatsby-node"

// Joi is not a dependency of the monorepo: a stand-in that records the types
const rule = (type) => {
  const result = {type}

  result.min = () => result

  return result
}
const Joi = {
  object: (keys) => ({type: "object", keys}),
  string: () => rule("string"),
  number: () => rule("number"),
  function: () => rule("function"),
}

describe("pluginOptionsSchema", () => {
  const {keys} = pluginOptionsSchema({Joi})

  it("declares every option with its type", () => {
    expect(
      Object.fromEntries(
        Object.entries(keys).map(([key, rule]) => [key, rule.type])
      )
    ).toEqual({
      engine: "string",
      engineOptions: "object",
      filter: "function",
      maxDistanceFromGps: "number",
      minFallbackLength: "number",
      minOutAndBackLength: "number",
      storeDir: "string",
    })
  })

  it("never validates the keys of the engine", () => {
    expect(keys.engineOptions.keys).toBeUndefined()
  })
})
