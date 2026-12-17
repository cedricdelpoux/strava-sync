import fs from "node:fs/promises"
import path from "node:path"

import {arePhotosDone, DEFAULT_PHOTO_SIZE, hasPhotos} from "./photos.js"
import {getRouteId} from "./routes.js"
import {to10DigitTimestamp} from "./timestamp.js"

const hasStreams = ({streams}) =>
  Boolean(streams) && Object.keys(streams).length > 0
const hasPhotosStored = ({photos}) => Array.isArray(photos) && photos.length > 0

const listRouteStreamIds = async (dir) => {
  try {
    const files = await fs.readdir(path.join(dir, "route-streams"))

    return files
      .filter((name) => name.endsWith(".json"))
      .map((name) => name.slice(0, -".json".length))
  } catch (error) {
    if (error.code === "ENOENT") return []

    throw error
  }
}

/**
 * Counts what a store holds, to compare caches and see what they lack.
 * @param {import("./store.js").Store & {dir: string}} store
 * @param {number} [photoSize] The size a photo must have been fetched at
 */
export const getStoreStatus = async (store, photoSize = DEFAULT_PHOTO_SIZE) => {
  const activities = await store.readActivities()
  const routes = (await store.readRoutes()) || []
  const routeStreamIds = new Set(await listRouteStreamIds(store.dir))
  const {lastFetch} = await store.readState()
  const withPhotoCount = activities.filter(hasPhotos)

  return {
    activities,
    withStreams: activities.filter(hasStreams),
    withoutStreams: activities.filter((activity) => !hasStreams(activity)),
    photosFetched: withPhotoCount.filter((activity) =>
      arePhotosDone(activity, photoSize)
    ),
    withoutPhotosFetched: withPhotoCount.filter(
      (activity) => !arePhotosDone(activity, photoSize)
    ),
    withPhotos: activities.filter(hasPhotosStored),
    routes,
    routesWithoutStream: routes.filter(
      (route) => !routeStreamIds.has(getRouteId(route))
    ),
    routeStreamCount: routeStreamIds.size,
    lastFetchDate: lastFetch
      ? new Date(to10DigitTimestamp(lastFetch) * 1000)
      : null,
  }
}
