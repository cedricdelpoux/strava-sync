import {
  createFileStore,
  getRouteId,
  normalizeActivity,
  normalizeAthlete,
  normalizeRoute,
} from "strava-sync"

import {resolveStoreDir} from "./options.js"

/**
 * @typedef {import("./options.js").PathOptions} PathOptions
 */

const openStore = (paths) =>
  createFileStore({dir: resolveStoreDir(paths), streams: paths?.streams})

const toRoute = async (route, store) => {
  const stream = await store.readRouteStream(getRouteId(route))
  const hasStream =
    stream &&
    stream.updated_at === route.updated_at &&
    stream.latlng?.length > 0

  return normalizeRoute(
    hasStream ? {...route, streams: {latlng: stream.latlng}} : route
  )
}

/**
 * Every synced activity, the newest first.
 *
 * @param {PathOptions} [paths]
 * @returns {Promise<any[]>}
 */
export const getActivities = async (paths) =>
  (await openStore(paths).readActivities())
    .map(normalizeActivity)
    .sort((a, b) => b.start_date.localeCompare(a.start_date))

/**
 * A synced activity, or `null`.
 *
 * @param {string | number} id
 * @param {PathOptions} [paths]
 * @returns {Promise<any | null>}
 */
export const getActivity = async (id, paths) => {
  const activity = await openStore(paths).readActivity(id)

  return activity ? normalizeActivity(activity) : null
}

/**
 * Every synced route, with `coordinates` built from its full track when the
 * `withRouteStreams` option fetched it. Empty without `withRoutes`.
 *
 * @param {PathOptions} [paths]
 * @returns {Promise<any[]>}
 */
export const getRoutes = async (paths) => {
  const store = openStore(paths)
  const routes = (await store.readRoutes()) ?? []

  return Promise.all(routes.map((route) => toRoute(route, store)))
}

/**
 * A synced route, or `null`.
 *
 * @param {string} id
 * @param {PathOptions} [paths]
 * @returns {Promise<any | null>}
 */
export const getRoute = async (id, paths) =>
  (await getRoutes(paths)).find((route) => route.id === String(id)) ?? null

/**
 * The synced athlete, or `null`.
 *
 * @param {PathOptions} [paths]
 * @returns {Promise<any | null>}
 */
export const getAthlete = async (paths) => {
  const athlete = await openStore(paths).readAthlete()

  return athlete ? normalizeAthlete(athlete) : null
}
