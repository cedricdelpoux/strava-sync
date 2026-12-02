import Link from "next/link"
import {getActivities, getAthlete, getRoutes} from "next-strava/activities"

export default async function Page() {
  const [athlete, activities, routes] = await Promise.all([
    getAthlete(),
    getActivities(),
    getRoutes(),
  ])

  return (
    <>
      <h1>
        {athlete?.firstname} {athlete?.lastname}
      </h1>
      <h2>Activities</h2>
      <ul>
        {activities.map(({id, name, distance, start_date}) => (
          <li key={id}>
            <Link href={`/activities/${id}`}>{name}</Link>,{" "}
            {(distance / 1000).toFixed(1)} km, {start_date.slice(0, 10)}
          </li>
        ))}
      </ul>
      <h2>Routes</h2>
      <ul>
        {routes.map(({id, name}) => (
          <li key={id}>{name}</li>
        ))}
      </ul>
    </>
  )
}
