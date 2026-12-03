import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import {compile} from "@mdx-js/mdx"
import {afterEach, beforeEach, describe, expect, it} from "vitest"

import remarkStrava from "../index.js"

describe("mdx compilation", () => {
  let storeDir

  beforeEach(async () => {
    storeDir = await fs.mkdtemp(path.join(os.tmpdir(), "remark-strava-"))
    await fs.mkdir(path.join(storeDir, "activities"))
    await fs.writeFile(
      path.join(storeDir, "activities", "123.json"),
      JSON.stringify({id: 123, name: "Morning ride", resource_state: 3})
    )
  })

  afterEach(async () => {
    await fs.rm(storeDir, {recursive: true, force: true})
  })

  const compileWith = (options) =>
    compile("[ride embed](https://www.strava.com/activities/123)\n", {
      remarkPlugins: [[remarkStrava, {output: "mdx", storeDir, ...options}]],
    })

  it("compiles the default embed", async () => {
    const file = await compileWith()

    expect(String(file)).toContain("strava-embed-placeholder")
  })

  it("compiles a render with an expression attribute", async () => {
    const file = await compileWith({
      render: ({id}) => `<strava id="${id}" style={{width: "100%"}} />`,
    })

    expect(String(file)).toContain('width: "100%"')
  })
})
