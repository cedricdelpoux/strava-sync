import {getActivities, getRoutes} from "next-strava/activities"
import {
  getActivityTiles,
  getAthleteTiles,
  getRouteTiles,
} from "next-strava-tiles/tiles"

export default async function Page() {
  const [activities, routes, athleteTiles] = await Promise.all([
    getActivities(),
    getRoutes(),
    getAthleteTiles(),
  ])

  return (
    <>
      <h1>Tiles</h1>
      <p>Largest square: {athleteTiles?.parts.maxSquare.size ?? 0} tiles</p>
      <h2>Activities</h2>
      <ul>
        {await Promise.all(
          activities.map(async ({id, name}) => (
            <li key={id}>
              {name}: {(await getActivityTiles(id))?.length ?? 0} new tiles
            </li>
          ))
        )}
      </ul>
      <h2>Routes</h2>
      <ul>
        {await Promise.all(
          routes.map(async ({id, name}) => {
            const tiles = await getRouteTiles(id)

            return (
              <li key={id}>
                {name}: {tiles?.all.length ?? 0} tiles, {tiles?.new.length ?? 0}{" "}
                new
              </li>
            )
          })
        )}
      </ul>
    </>
  )
}
