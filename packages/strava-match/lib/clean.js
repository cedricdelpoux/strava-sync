import {createGeo} from "./geo.js"

const MAX_SPIKE_POINTS = 8
const MAX_SPIKE_ANGLE = 40
const SPIKE_LEG_FACTOR = 3
const SPIKE_CHORD_RATIO = 0.7
const MIN_SPIKE_LEG = 30
const SPACING_WINDOW = 10
const SPIKE_STREAM_RATIO = 0.7

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = sorted.length >> 1

  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2
}

/**
 * Removes the GPS spikes, from the geometry only: a few points whose legs are
 * much longer than the local spacing and than the chord between their
 * neighbours, with a sharp turn, and over which the distance stream jumps.
 * Without a distance stream nothing is removed.
 * @param {number[][]} points  `[lng, lat]` points
 * @param {number[] | null} [distances]  The distance stream, one value per point
 * @returns {{kept: number[], removed: number[]}} The indexes of the points
 */
export const cleanSpikes = (points, distances) => {
  const allIndexes = points.map((_, index) => index)

  if (!distances || distances.length !== points.length || points.length < 3) {
    return {kept: allIndexes, removed: []}
  }

  const {getDistance, getAngleDegrees} = createGeo(points[0][1])
  const keptIndexes = [...allIndexes]
  let searchStart = 1

  const findSpike = () => {
    const spacings = []

    for (let i = 1; i < keptIndexes.length; i++) {
      spacings.push(
        getDistance(points[keptIndexes[i - 1]], points[keptIndexes[i]])
      )
    }

    for (let index = searchStart; index < keptIndexes.length - 1; index++) {
      const localSpacing = median(
        spacings.slice(
          Math.max(0, index - SPACING_WINDOW),
          Math.min(spacings.length, index + SPACING_WINDOW)
        )
      )

      for (let count = 1; count <= MAX_SPIKE_POINTS; count++) {
        if (index + count >= keptIndexes.length) break

        const beforeIndex = keptIndexes[index - 1]
        const afterIndex = keptIndexes[index + count]
        const before = points[beforeIndex]
        const after = points[afterIndex]
        const group = keptIndexes
          .slice(index, index + count)
          .map((pointIndex) => points[pointIndex])
        const legIn = getDistance(before, group[0])
        const legOut = getDistance(group[group.length - 1], after)
        const longestLeg = Math.max(legIn, legOut)

        if (
          longestLeg <
            Math.max(MIN_SPIKE_LEG, SPIKE_LEG_FACTOR * localSpacing) ||
          getDistance(before, after) > SPIKE_CHORD_RATIO * longestLeg
        ) {
          continue
        }

        let farthest = group[0]

        for (const point of group) {
          if (
            getDistance(point, before) + getDistance(point, after) >
            getDistance(farthest, before) + getDistance(farthest, after)
          ) {
            farthest = point
          }
        }

        if (getAngleDegrees(before, farthest, after) >= MAX_SPIKE_ANGLE)
          continue

        let pathLength = legIn + legOut

        for (let i = 1; i < group.length; i++) {
          pathLength += getDistance(group[i - 1], group[i])
        }

        if (
          distances[afterIndex] - distances[beforeIndex] <
          SPIKE_STREAM_RATIO * pathLength
        ) {
          continue
        }

        return {index, count}
      }
    }

    return null
  }

  for (let spike = findSpike(); spike; spike = findSpike()) {
    keptIndexes.splice(spike.index, spike.count)
    // Only the points near a removal can see their local spacing change
    searchStart = Math.max(
      1,
      spike.index - SPACING_WINDOW - MAX_SPIKE_POINTS - 1
    )
  }

  const keptSet = new Set(keptIndexes)

  return {
    kept: keptIndexes,
    removed: allIndexes.filter((index) => !keptSet.has(index)),
  }
}
