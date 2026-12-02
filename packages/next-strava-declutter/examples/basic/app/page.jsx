import {getActivities} from "next-strava/activities"
import {getDeclutters} from "next-strava-declutter/declutter"

export default async function Page() {
  const [activities, declutters] = await Promise.all([
    getActivities(),
    getDeclutters(),
  ])

  return (
    <>
      <h1>Declutter</h1>
      <ul>
        {activities.map(({id, name}) => {
          const declutter = declutters[id]

          return (
            <li key={id}>
              {name}:{" "}
              {declutter
                ? declutter.hidden
                  ? `hidden (${declutter.reason})`
                  : `${declutter.parts?.length ?? 0} parts, ${declutter.stubs?.length ?? 0} stubs`
                : "no track"}
            </li>
          )
        })}
      </ul>
    </>
  )
}
