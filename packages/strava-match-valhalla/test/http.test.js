import {afterEach, describe, expect, it, vi} from "vitest"

import {createHttpSender} from "../lib/http.js"
import {createEngine} from "../index.js"
import {fakeResponse, makePoints} from "./helpers.js"

const answer = (body, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), {status}))

afterEach(() => vi.unstubAllGlobals())

describe("createHttpSender", () => {
  it.each([
    "http://localhost:8002",
    "http://127.0.0.1:8002",
    "http://[::1]:8002",
    "http://valhalla.localhost:8002",
  ])("accepts %s", (url) => {
    expect(() => createHttpSender(url)).not.toThrow()
  })

  it.each([
    "http://valhalla.example.com",
    "https://valhalla.openstreetmap.de",
    "http://192.168.1.20:8002",
    "http://localhost.example.com",
    "ftp://localhost",
  ])("refuses %s, the traces never leave the machine", (url) => {
    expect(() => createHttpSender(url)).toThrow(/never leave your machine/)
  })

  it("refuses what is not a URL", () => {
    expect(() => createHttpSender("localhost:8002 ")).toThrow()
  })

  it("posts the request to trace_attributes, even after a trailing slash", async () => {
    const fetch = answer({ok: true})

    vi.stubGlobal("fetch", fetch)

    const result = await createHttpSender("http://localhost:8002/").send({a: 1})

    expect(result).toEqual({ok: true})
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:8002/trace_attributes",
      expect.objectContaining({method: "POST", body: '{"a":1}'})
    )
  })

  it("rejects with what Valhalla says", async () => {
    vi.stubGlobal("fetch", answer({error: "Too many shape points"}, 400))

    await expect(
      createHttpSender("http://localhost:8002").send({})
    ).rejects.toThrow(/400.*Too many shape points/)
  })
})

describe("createEngine with a url", () => {
  it("matches through the server, with the costing of the profile", async () => {
    const points = makePoints(5)
    const fetch = answer(fakeResponse(points))

    vi.stubGlobal("fetch", fetch)

    const engine = await createEngine({
      dir: "/data",
      url: "http://localhost:8002",
    })
    const result = await engine.match({points, profile: "bicycle"})
    const body = JSON.parse(fetch.mock.calls[0][1].body)

    expect(engine.dir).toBe("/data")
    expect(body.costing).toBe("bicycle")
    expect(body.shape).toHaveLength(5)
    expect(result.edges).toHaveLength(4)
    expect(result.points).toHaveLength(5)
    await expect(engine.close()).resolves.toBeUndefined()
  })

  it("never calls the network for a url that is not local", async () => {
    const fetch = vi.fn()

    vi.stubGlobal("fetch", fetch)

    await expect(
      createEngine({url: "https://valhalla.example.com"})
    ).rejects.toThrow(/never leave your machine/)
    expect(fetch).not.toHaveBeenCalled()
  })
})
