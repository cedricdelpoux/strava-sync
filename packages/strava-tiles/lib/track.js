import {getCoordinates} from "strava-sync"

// The full stream when loaded, else the light coordinates
export const getActivityTrack = (activity) => {
  const latlng = activity.streams?.latlng

  if (latlng?.length > 0) {
    return {points: getCoordinates({streams: {latlng}}), isRaw: true}
  }

  return {points: activity.coordinates || [], isRaw: false}
}
