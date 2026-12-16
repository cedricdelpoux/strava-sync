import {getActivities} from "next-strava/activities"
import {getMatches} from "next-strava-match/match"

export default async function Page() {
  const [activities, matches] = await Promise.all([
    getActivities(),
    getMatches(),
  ])

  return (
    <>
      <h1>Match</h1>
      <ul>
        {activities.map(({id, name}) => {
          const match = matches[id]

          return (
            <li key={id}>
              {name}:{" "}
              {match
                ? `${match.features.length} stretches, ${match.features
                    .map((feature) => feature.properties?.kind)
                    .filter(Boolean)
                    .join(", ")}`
                : "no match"}
            </li>
          )
        })}
      </ul>
    </>
  )
}
