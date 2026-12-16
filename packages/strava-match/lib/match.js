import {cleanSpikes} from "./clean.js"
import {getFallbackPieces} from "./fallback.js"
import {silentLogger} from "./logger.js"
import {toCollection} from "./pieces.js"
import {rematchGpsPieces} from "./rematch.js"
import {trimOutAndBacks} from "./spurs.js"
import {DEFAULT_THRESHOLDS} from "./thresholds.js"
import {getTrailKind} from "./trail-kind.js"
import {getWayTags, readWays} from "./ways.js"

const getStreamData = (stream) =>
  Array.isArray(stream) ? stream : stream?.data

/** The `[lng, lat]` points of an activity, from the full precision stream first */
export const getTrack = (activity) => {
  const latlng = getStreamData(activity.streams?.latlng)

  if (latlng?.length > 1) return latlng.map(([lat, lng]) => [lng, lat])

  return activity.coordinates?.length > 1 ? activity.coordinates : null
}

export const getDistances = (activity) => {
  const distances = getStreamData(activity.streams?.distance)

  return distances?.length ? distances : null
}

/** `null` for the sports that are not matched */
export const getProfile = (activity) => {
  const sport = String(activity.sport_type || activity.type || "")

  if (sport === "VirtualRide") return null

  return sport.includes("Ride") ? "bicycle" : "foot"
}

/**
 * Snaps an activity onto the road network through an engine.
 * @param {any} activity  As `strava-sync` stores it
 * @param {object} options
 * @param {import("./engine.js").Engine} options.engine
 * @param {import("./logger.js").Logger} [options.logger]
 * @param {number} [options.maxDistanceFromGps]
 * @param {number} [options.minFallbackLength]
 * @param {number} [options.minOutAndBackLength]
 * @returns {Promise<import("./engine.js").MatchedCollection>}
 */
export const matchActivity = async (
  activity,
  {
    engine,
    logger = silentLogger,
    maxDistanceFromGps = DEFAULT_THRESHOLDS.maxDistanceFromGps,
    minFallbackLength = DEFAULT_THRESHOLDS.minFallbackLength,
    minOutAndBackLength = DEFAULT_THRESHOLDS.minOutAndBackLength,
  }
) => {
  const thresholds = {
    maxDistanceFromGps,
    minFallbackLength,
    minOutAndBackLength,
  }
  const track = getTrack(activity)
  const profile = getProfile(activity)

  if (!track || !profile) {
    throw new Error(`Activity ${activity.id} has no track to match`)
  }

  if (!engine.dir) {
    throw new Error("The engine must expose its data folder as `dir`")
  }

  const {kept, removed} = cleanSpikes(track, getDistances(activity))
  const points = kept.map((index) => track[index])

  if (removed.length) {
    logger.debug?.(`${activity.id}: ${removed.length} GPS spike points removed`)
  }

  const table = await readWays(engine.dir)
  const result = await engine.match({points, profile})

  if (result.points?.length !== points.length) {
    throw new Error(
      `The engine returned ${result.points?.length} points for ${points.length}`
    )
  }

  const addTrailKinds = (edges) =>
    edges.map(({wayId, coordinates}) => ({
      wayId,
      coordinates,
      ...getTrailKind(getWayTags(table, wayId)),
    }))
  const trimmedEdges = trimOutAndBacks(
    addTrailKinds(result.edges.filter((edge) => edge.coordinates.length > 1)),
    track,
    thresholds
  )
  const pieces = getFallbackPieces(
    trimmedEdges,
    points,
    result.points,
    thresholds
  )

  if (!pieces.some(({tag}) => tag.source === "gps")) return toCollection(pieces)

  const {collection} = await rematchGpsPieces(pieces, {
    points,
    profile,
    engine,
    addTrailKinds,
    logger: {
      ...logger,
      debug: (message) => logger.debug?.(`${activity.id}: ${message}`),
      warn: (message) => logger.warn(`${activity.id}: ${message}`),
    },
    thresholds,
  })

  return collection
}
