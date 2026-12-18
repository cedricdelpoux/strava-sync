import {distinctTiles, pointsToTiles} from "./tiles.js"
import {getActivityTrack} from "./track.js"

function getActivityTiles(activity, allTiles) {
  // Only raw streams are dense enough for a gap to mean a GPS pause
  const {points, isRaw} = getActivityTrack(activity)
  const tiles = pointsToTiles(points, {detectGaps: isRaw})

  return tiles.filter(distinctTiles(allTiles))
}

export {getActivityTiles}
