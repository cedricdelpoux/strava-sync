import {describe, expect, it} from "vitest"

import {checkPlugins} from "../utils/plugins"

const plugin = (name) => ({name})

describe("checkPlugins", () => {
  it("accepts gatsby-source-strava before", () => {
    const errors = checkPlugins([
      plugin("gatsby-source-strava"),
      plugin("gatsby-strava-match"),
    ])

    expect(errors).toEqual([])
  })

  it("rejects gatsby-source-strava declared after it", () => {
    const errors = checkPlugins([
      plugin("gatsby-strava-match"),
      plugin("gatsby-source-strava"),
    ])

    expect(errors).toEqual([
      "gatsby-source-strava must come before gatsby-strava-match in gatsby-config.js",
    ])
  })

  it("rejects a missing gatsby-source-strava", () => {
    const errors = checkPlugins([plugin("gatsby-strava-match")])

    expect(errors.join()).toMatch(/gatsby-source-strava is missing/)
  })
})
