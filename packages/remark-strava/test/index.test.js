import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

import {afterEach, describe, expect, it, vi} from "vitest"

import remarkStrava, {consoleLogger, silentLogger} from "../index.js"

const link = (url) => ({
  type: "paragraph",
  children: [
    {type: "link", url, children: [{type: "text", value: "ride embed"}]},
  ],
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("remarkStrava", () => {
  it("is a unified plugin returning a transformer", async () => {
    const tree = {
      type: "root",
      children: [link("https://www.strava.com/routes/456")],
    }

    await remarkStrava()(tree)

    expect(tree.children[0].type).toBe("html")
  })

  it("logs nothing by default", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
    const tree = {type: "root", children: []}

    await remarkStrava({output: "pdf"})(tree)

    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it("exports the loggers", () => {
    expect(typeof consoleLogger.warn).toBe("function")
    expect(typeof silentLogger.warn).toBe("function")
  })

  it("fetches an activity once per build without a cache option", async () => {
    const storeDir = await fs.mkdtemp(path.join(os.tmpdir(), "remark-strava-"))
    const fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () => JSON.stringify({id: 789, name: "Evening run"}),
    }))

    vi.stubGlobal("fetch", fetch)

    const options = {
      render: ({name}) => `<p>${name}</p>`,
      storeDir,
      stravaClientId: "1",
      stravaClientSecret: "secret",
      stravaToken: JSON.stringify({
        access_token: "access",
        refresh_token: "refresh",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
      }),
    }

    for (let index = 0; index < 2; index++) {
      const tree = {
        type: "root",
        children: [link("https://www.strava.com/activities/789")],
      }

      await remarkStrava(options)(tree)
      expect(tree.children[0].value).toBe("<p>Evening run</p>")
    }

    expect(fetch).toHaveBeenCalledTimes(1)
    await fs.rm(storeDir, {recursive: true, force: true})
  })
})
