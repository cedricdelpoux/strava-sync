// Same rounding as the coordinates of strava-sync, without importing it:
// this module reaches the browser through `strava-tiles/tiles`
const round = (value) => Math.round(value * 1e5) / 1e5

// The full stream when loaded, else the light coordinates
export const getActivityTrack = (activity) => {
  const latlng = activity.streams?.latlng

  if (latlng?.length > 0) {
    return {
      points: latlng.map(([lat, lng]) => [round(lng), round(lat)]),
      isRaw: true,
    }
  }

  return {points: activity.coordinates || [], isRaw: false}
}
