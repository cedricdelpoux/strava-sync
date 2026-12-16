import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"

import {silentLogger} from "./logger.js"
import {getDistances, getProfile, getTrack, matchActivity} from "./match.js"
import {WAYS_FILE} from "./ways.js"

// Part of the digest, since the pipeline can change under the same version,
// in development or when linked
const NOT_PIPELINE_FILES = ["cli", "engine", "logger", "osm", "store"]
const pipelineSource = fs
  .readdirSync(new URL("./", import.meta.url))
  .filter(
    (file) =>
      file.endsWith(".js") && !NOT_PIPELINE_FILES.includes(file.slice(0, -3))
  )
  .sort()
  .map((file) => fs.readFileSync(new URL(file, import.meta.url), "utf8"))
  .join("\n")

const MAX_LISTED_FAILURES = 5

const hash = (value) =>
  crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex")

// The road data is part of the digest: a new `prepare` can change every match
const getDigest = (engine, thresholds) => {
  let ways = null

  try {
    const {size, mtimeMs} = fs.statSync(path.join(engine.dir, WAYS_FILE))

    ways = [size, mtimeMs]
  } catch {
    // matchActivity reports the missing file
  }

  return hash([pipelineSource, thresholds, ways])
}

/**
 * Matches the activities with a track, sending the engine only those the
 * store does not hold, or whose track changed.
 * @param {object} options
 * @param {any[]} options.activities
 * @param {import("./engine.js").Engine} options.engine
 * @param {ReturnType<typeof import("./store.js").createMatchStore>} [options.store]
 * @param {(activity: any) => boolean} [options.filter]
 * @param {import("./logger.js").Logger} [options.logger]
 * @param {number} [options.maxDistanceFromGps]
 * @param {number} [options.minFallbackLength]
 * @param {number} [options.minOutAndBackLength]
 * @returns {Promise<{results: Map<string | number, import("./engine.js").MatchedCollection>, matchedCount: number, reusedCount: number, failedCount: number}>}
 */
export const matchActivities = async ({
  activities,
  engine,
  store,
  filter = () => true,
  logger = silentLogger,
  maxDistanceFromGps,
  minFallbackLength,
  minOutAndBackLength,
}) => {
  const thresholds = {
    maxDistanceFromGps,
    minFallbackLength,
    minOutAndBackLength,
  }
  const digest = getDigest(engine, thresholds)
  const previousRun = store ? await store.read(digest) : null
  // The ids are numbers in a strava-sync store but strings in Gatsby nodes
  const previousResults = new Map(
    [...(previousRun?.results ?? [])].map(([id, result]) => [
      String(id),
      result,
    ])
  )
  const results = new Map()
  const entries = {}
  let matchedCount = 0
  let reusedCount = 0
  let failedCount = 0
  const failedIds = []

  for (const activity of activities) {
    const track = getTrack(activity)
    const profile = getProfile(activity)

    if (!track || !profile || !filter(activity)) continue

    const trackHash = hash([profile, track, getDistances(activity)])
    const previousResult = previousResults.get(String(activity.id))

    if (previousResult && previousRun.entries[activity.id] === trackHash) {
      results.set(activity.id, previousResult)
      entries[activity.id] = trackHash
      reusedCount++
      continue
    }

    try {
      results.set(
        activity.id,
        await matchActivity(activity, {engine, logger, ...thresholds})
      )
      entries[activity.id] = trackHash
      matchedCount++
    } catch (error) {
      logger.debug?.(`Activity ${activity.id} not matched: ${error.message}`)
      failedIds.push(activity.id)
      failedCount++
    }
  }

  const hasChanged =
    !previousRun || matchedCount > 0 || results.size < previousRun.results.size

  if (store && hasChanged) {
    await store.write(digest, {entries, results})
  }

  if (failedCount > 0) {
    const shown = failedIds.slice(0, MAX_LISTED_FAILURES).join(", ")
    const more = failedCount > MAX_LISTED_FAILURES ? ", ..." : ""

    const isEngineFailing = matchedCount + reusedCount === 0
    const log = isEngineFailing ? logger.error : logger.warn
    const noun = failedCount === 1 ? "activity" : "activities"

    log(`${failedCount} ${noun} not matched, kept as GPS: ${shown}${more}`)
  }

  logger.info(
    `${matchedCount} matched, ${reusedCount} reused, ${failedCount} failed`
  )

  return {results, matchedCount, reusedCount, failedCount}
}
