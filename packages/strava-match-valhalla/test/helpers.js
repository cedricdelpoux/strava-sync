import {EventEmitter} from "node:events"
import {PassThrough} from "node:stream"

const encodeValue = (value) => {
  let rest = value < 0 ? ~(value << 1) : value << 1
  let out = ""

  while (rest >= 0x20) {
    out += String.fromCharCode((0x20 | (rest & 0x1f)) + 63)
    rest >>= 5
  }

  return out + String.fromCharCode(rest + 63)
}

/** Encodes `[lng, lat]` points as the polyline with 6 decimals of Valhalla */
export const encodePolyline = (points) => {
  let lat = 0
  let lng = 0
  let out = ""

  for (const [pointLng, pointLat] of points) {
    const nextLat = Math.round(pointLat * 1e6)
    const nextLng = Math.round(pointLng * 1e6)

    out += encodeValue(nextLat - lat) + encodeValue(nextLng - lng)
    lat = nextLat
    lng = nextLng
  }

  return out
}

/** A trace along a line near Toulouse */
export const makePoints = (count, stepDegrees = 1e-4) =>
  Array.from({length: count}, (_, i) => [1.44 + i * stepDegrees, 43.6])

/**
 * A Valhalla response for `points`: one edge per pair of points, on the way
 * numbered after the longitude of its first point.
 */
export const fakeResponse = (shapePoints, {unmatched = []} = {}) => ({
  shape: encodePolyline(shapePoints),
  edges: shapePoints.slice(1).map((point, i) => ({
    way_id: Math.round((shapePoints[i][0] - 1.44) * 1e4),
    begin_shape_index: i,
    end_shape_index: i + 1,
  })),
  matched_points: shapePoints.map((_, i) => ({
    type: unmatched.includes(i) ? "unmatched" : "matched",
    edge_index: Math.min(i, shapePoints.length - 2),
  })),
})

/** A child process whose JSON lines are answered by `answer(message, child)` */
export const fakeChild = (answer) => {
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(),
    stderr: new PassThrough(),
    stdin: new PassThrough(),
    written: [],
  })

  child.stdin.on("data", (chunk) => {
    for (const line of String(chunk).split("\n").filter(Boolean)) {
      child.written.push(JSON.parse(line))
      answer?.(JSON.parse(line), child)
    }
  })
  child.stdin.on("end", () => setImmediate(() => child.emit("close", 0)))
  child.say = (message) => child.stdout.write(`${JSON.stringify(message)}\n`)

  return child
}
