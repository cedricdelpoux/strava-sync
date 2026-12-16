import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"

export const LNG0 = 1.44
export const LAT0 = 43.6
const KY = 111320
const KX = KY * Math.cos((LAT0 * Math.PI) / 180)

/** A point in meters east and north of a spot near Toulouse, as `[lng, lat]` */
export const at = (x, y) => [LNG0 + x / KX, LAT0 + y / KY]

/** The meters east and north of a `[lng, lat]` point */
export const toMeters = ([lng, lat]) => [(lng - LNG0) * KX, (lat - LAT0) * KY]

export const lineLength = (line) => {
  let total = 0

  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = toMeters(line[i - 1])
    const [bx, by] = toMeters(line[i])

    total += Math.hypot(bx - ax, by - ay)
  }

  return total
}

/** A straight line of points every `step` meters, `from` and `to` in meters */
export const walk = (from, to, step = 5) => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  const count = Math.max(1, Math.round(length / step))

  return Array.from({length: count + 1}, (_, i) =>
    at(
      from[0] + ((to[0] - from[0]) * i) / count,
      from[1] + ((to[1] - from[1]) * i) / count
    )
  )
}

export const edge = (wayId, meters, tags = {}) => ({
  wayId,
  coordinates: meters.map(([x, y]) => at(x, y)),
  kind: "road",
  isPrivate: false,
  ...tags,
})

export const makeTempDir = () =>
  fs.mkdtemp(path.join(os.tmpdir(), "strava-match-"))

/** Writes the `ways.json` a `prepare` would write, from way id to its five tags */
export const writeWays = async (dir, ways) => {
  const tags = []
  const flat = []

  for (const [id, values] of Object.entries(ways)) {
    const tuple = [
      values.highway,
      values.tracktype,
      values.surface,
      values.bicycle,
      values.access,
    ].map((value) => value || "")
    let index = tags.findIndex((known) => known.join() === tuple.join())

    if (index < 0) index = tags.push(tuple) - 1

    flat.push(Number(id), index)
  }

  await fs.mkdir(dir, {recursive: true})
  await fs.writeFile(
    path.join(dir, "ways.json"),
    JSON.stringify({version: 1, tags, ways: flat})
  )
}

/** Continuous coordinates of a feature collection, to check there is no gap */
export const assertContinuous = (collection, expect) => {
  const {features} = collection

  for (let i = 1; i < features.length; i++) {
    const previous = features[i - 1].geometry.coordinates
    const next = features[i].geometry.coordinates

    expect(next[0]).toEqual(previous[previous.length - 1])
  }
}
