import path from "node:path"

import {createClient, createFileStore, fetchActivity} from "strava-sync"

import {createLimiter} from "./create-limiter.js"

// A document set is transformed all at once: without a limit, a site with
// many embeds opens as many connections to Strava at the same time
const MAX_CONCURRENT_REQUESTS = 4

const sessions = new Map()

const createSession = ({storeDir = ".strava"}) => ({
  store: createFileStore({dir: path.resolve(process.cwd(), storeDir)}),
  limit: createLimiter(MAX_CONCURRENT_REQUESTS),
  defaultCache: new Map(),
  client: null,
  hasWarnedSummary: false,
})

// One per store, so that every document shares the same client and its
// refreshed token
const getSession = (options) => {
  const key = `${options.storeDir}:${options.stravaClientId}`

  if (!sessions.has(key)) {
    sessions.set(key, createSession(options))
  }

  return sessions.get(key)
}

const getClient = (session, options) => {
  const {stravaClientId, stravaClientSecret, stravaToken} = options

  if (!stravaClientId || !stravaClientSecret || !stravaToken) {
    return null
  }

  session.client ||= createClient({
    clientId: stravaClientId,
    clientSecret: stravaClientSecret,
    token: stravaToken,
  })

  return session.client
}

const DETAILED_RESOURCE_STATE = 3

const isDetailed = (activity) =>
  activity.resource_state >= DETAILED_RESOURCE_STATE

// gatsby-source-strava moves the photos summary aside when it stores the list
// of photos, while the API puts the summary under `photos`
const toApiShape = (activity) =>
  Array.isArray(activity.photos) && activity.photos_summary
    ? {...activity, photos: activity.photos_summary}
    : activity

export const getActivity = async ({id, options, cache, logger}) => {
  const session = getSession(options)
  const stored = await session.store.readActivity(id)

  if (stored && isDetailed(stored)) {
    return toApiShape(stored)
  }

  const activityCache = cache || {
    get: async (key) => session.defaultCache.get(key),
    set: async (key, value) => session.defaultCache.set(key, value),
  }
  const cacheKey = `activity:${id}`
  const cached = await activityCache.get(cacheKey)

  if (cached) {
    return cached
  }

  const client = getClient(session, options)

  if (!client && stored) {
    if (!session.hasWarnedSummary) {
      session.hasWarnedSummary = true
      logger.warn(
        "remark-strava: The activities of the store are summaries, add the `stravaClientId`, `stravaClientSecret` and `stravaToken` options to fetch their details"
      )
    }

    return toApiShape(stored)
  }

  if (!client) {
    throw new Error(
      `Activity ${id} is not in the store, and fetching it needs the \`stravaClientId\`, \`stravaClientSecret\` and \`stravaToken\` options`
    )
  }

  // A stored summary is refreshed, otherwise fetchActivity would keep it
  const activity = await session.limit(() =>
    fetchActivity({
      client,
      store: session.store,
      id,
      details: {},
      refresh: Boolean(stored),
    })
  )

  await activityCache.set(cacheKey, activity)

  return activity
}
