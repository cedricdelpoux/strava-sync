import {
  getRouteId,
  normalizeActivity,
  normalizeAthlete,
  normalizeRoute,
} from "strava-sync"

export const readActivities = async ({store, extend}) =>
  (await store.readActivities()).map((stored) => {
    const activity = normalizeActivity(stored)

    extend?.({activity})

    return activity
  })

export const readRoutes = async ({store}) =>
  Promise.all(
    ((await store.readRoutes()) ?? []).map(async (route) => {
      const stream = await store.readRouteStream(getRouteId(route))
      const hasStream =
        stream &&
        stream.updated_at === route.updated_at &&
        stream.latlng?.length > 0

      return normalizeRoute(
        hasStream ? {...route, streams: {latlng: stream.latlng}} : route
      )
    })
  )

export const readAthlete = async ({store, options}) => {
  const stored = await store.readAthlete()

  if (!stored) return null

  const athlete = normalizeAthlete(stored)
  const {extend, withRoutes} = options.athlete ?? {}

  // `extend` gets the routes whole, the entry only links to them
  if (withRoutes) athlete.routes = await readRoutes({store})

  // The activities are read only for the sites that use them here
  if (extend) {
    extend({
      activities: await readActivities({
        store,
        extend: options.activities?.extend,
      }),
      athlete,
    })
  }

  if (athlete.routes) athlete.routes = athlete.routes.map(({id}) => id)

  return athlete
}
