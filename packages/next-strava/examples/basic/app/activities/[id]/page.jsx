import Link from "next/link"
import {notFound} from "next/navigation"
import {getActivities, getActivity} from "next-strava/activities"

export const dynamicParams = false

export const generateStaticParams = async () =>
  (await getActivities()).map(({id}) => ({id}))

export default async function Page({params}) {
  const activity = await getActivity((await params).id)

  if (!activity) {
    notFound()
  }

  return (
    <>
      <Link href="/">Back to the activities</Link>
      <h1>{activity.name}</h1>
      <p>
        {activity.sport_type ?? activity.type},{" "}
        {(activity.distance / 1000).toFixed(1)} km,{" "}
        {Math.round(activity.moving_time / 60)} min,{" "}
        {activity.total_elevation_gain} m D+
      </p>
      <p>{activity.coordinates?.length ?? 0} points on the map</p>
    </>
  )
}
