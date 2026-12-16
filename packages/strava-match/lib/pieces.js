import {JOIN_TOLERANCE} from "./geo.js"

/**
 * @typedef {object} Piece
 * @property {{source: "matched", kind: string, isPrivate: boolean} | {source: "gps"}} tag
 * @property {number[][]} coordinates
 * @property {number[]} [range]  For a `gps` piece, the first and last index of its GPS points
 */

const isSameTag = (a, b) =>
  a.source === b.source && a.kind === b.kind && a.isPrivate === b.isPrivate

/**
 * Merges the neighbours with the same tag, and joins every piece to the
 * previous one, so the pieces concatenated are one continuous line. A `gps`
 * piece keeps the `range` of the GPS point indexes it covers.
 * @param {Piece[]} pieces
 * @param {{getDistance: (a: number[], b: number[]) => number}} geo
 */
export const stitch = (pieces, {getDistance}) => {
  const stitched = []

  for (const {tag, coordinates, range} of pieces) {
    if (!coordinates.length) continue

    const previous = stitched[stitched.length - 1]

    if (previous && isSameTag(previous.tag, tag)) {
      const end = previous.coordinates[previous.coordinates.length - 1]

      if (getDistance(end, coordinates[0]) > JOIN_TOLERANCE) {
        previous.coordinates.push(coordinates[0])
      }

      previous.coordinates.push(...coordinates.slice(1))

      if (range) {
        previous.range = previous.range ? [previous.range[0], range[1]] : range
      }
    } else {
      const joined = [...coordinates]

      if (previous) {
        const end = previous.coordinates[previous.coordinates.length - 1]

        if (getDistance(end, joined[0]) > JOIN_TOLERANCE) joined.unshift(end)
        else joined[0] = end
      }

      stitched.push({tag, coordinates: joined, ...(range && {range})})
    }
  }

  return stitched.filter(({coordinates}) => coordinates.length > 1)
}

/**
 * The FeatureCollection of the stitched pieces
 * @param {Piece[]} stitched
 * @returns {import("./engine.js").MatchedCollection}
 */
export const toCollection = (stitched) => ({
  type: /** @type {const} */ ("FeatureCollection"),
  features: stitched.map(({tag, coordinates}) => ({
    type: /** @type {const} */ ("Feature"),
    properties: tag,
    geometry: {type: /** @type {const} */ ("LineString"), coordinates},
  })),
})
