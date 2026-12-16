import {
  distinctTiles,
  pointsToTiles,
  tileToCoords,
  tilesToOutline,
} from "../tiles.js"
import {getActivityImages} from "./activities.js"
import {getBackground} from "./background.js"
import {getImageFrame, getBackgroundZoom, clipToFrame} from "./frame.js"
import {renderOverlay} from "./overlay.js"
import {getSharp} from "./sharp.js"

const STYLE = {
  covered: "#2ca57e",
  clustered: "#15803d",
  added: "#f1c40f",
  track: "#ff00ff",
  // Only used when no map is drawn under the tiles
  background: "#e9e6e1",
  // The three coverage areas
  fillOpacity: 0.4,
  strokeOpacity: 1,
  strokeWidth: 1.5,
  trackWidth: 3,
  square: "#f97316",
  squareStripeWidth: 3,
  squareStripeGap: 6,
  squareOpacity: 0.9,
  clusterStripeWidth: 2,
  clusterStripeGap: 5,
  clusterOpacity: 0.8,
  // The count badges
  badge: "#3b1d6e",
  badgeText: "#ffffff",
}

// One shape per tile, or one per connected area
function toShapes(tiles, outlined) {
  return outlined
    ? tilesToOutline(tiles)
    : tiles.map((tile) => [tileToCoords(tile)])
}

// One track (`[[lng, lat], ...]`), or several for a merged image, nested
// like a GeoJSON LineString/MultiLineString
function asTracks(coordinates) {
  return typeof coordinates[0][0] === "number" ? [coordinates] : coordinates
}

const SIZE = {width: 600, height: 300}

// About seven times smaller than PNG with a map background
const FORMAT = {type: "webp", options: {quality: 85}}

// One activity image as a buffer: covered ground, added and closed
// in tiles, and the track(s), on a background
async function renderActivityImage({
  // One track, or several for a merged image (see `asTracks`)
  coordinates,
  added = [],
  clustered = [],
  coverage = [],
  squareGain = [],
  hatchedSquare = false,
  // Defaults to the tiles the track(s) run through
  activityTiles,
  size = SIZE,
  padding = 2,
  minSize = 8,
  // Leave out to draw on a flat background: no request, no token, no landmark
  tileUrl,
  cacheDir,
  style: overrides,
  format = FORMAT,
  outlined = true,
}) {
  const sharp = await getSharp()
  const style = {...STYLE, ...overrides}
  const tracks = asTracks(coordinates)

  const frame = getImageFrame({
    // Per track, so no tiles are filled in between two days
    activityTiles:
      activityTiles || tracks.flatMap((track) => pointsToTiles(track)),
    padding,
    minSize,
    aspect: size.width / size.height,
  })
  const zoom = getBackgroundZoom(frame, size)
  const background = await getBackground({
    frame,
    size,
    zoom,
    tileUrl,
    cacheDir,
    color: style.background,
  })

  // Each layer is cut where the one above covers it, to paint tiles once
  const addedInFrame = clipToFrame(background.frame, added)
  const clusteredInFrame = clipToFrame(background.frame, clustered).filter(
    distinctTiles(addedInFrame)
  )
  const coveredInFrame = clipToFrame(background.frame, coverage).filter(
    distinctTiles([...addedInFrame, ...clusteredInFrame])
  )

  const paintedInFrame = clipToFrame(background.frame, coverage).filter(
    distinctTiles(addedInFrame)
  )

  const squareGainInFrame = hatchedSquare
    ? clipToFrame(background.frame, squareGain)
    : []

  const clusterHatch = {
    color: style.clustered,
    angle: -45,
    stripeWidth: style.clusterStripeWidth,
    stripeGap: style.clusterStripeGap,
    opacity: style.clusterOpacity,
  }
  const squareHatch = {
    color: style.square,
    angle: 45,
    stripeWidth: style.squareStripeWidth,
    stripeGap: style.squareStripeGap,
    opacity: style.squareOpacity,
  }

  const overlay = renderOverlay({
    // the frame the background was really cut on, so the two line up exactly
    frame: background.frame,
    size,
    layers: [
      {tiles: toShapes(paintedInFrame, outlined), color: style.covered},
      {tiles: toShapes(addedInFrame, outlined), color: style.added},
    ],
    fillOpacity: style.fillOpacity,
    strokeOpacity: style.strokeOpacity,
    strokeWidth: style.strokeWidth,
    hatchLayers: [
      {...clusterHatch, tiles: toShapes(clusteredInFrame, outlined)},
      {
        ...squareHatch,
        tiles: tilesToOutline(squareGainInFrame),
        outline: true,
      },
    ],
    tracks,
    track: style.track,
    trackWidth: style.trackWidth,
    badge: style.badge,
    badgeText: style.badgeText,
    // A tile both new and closed in counts as new only, like its colour
    counts: [
      {
        count: squareGainInFrame.length,
        color: style.square,
        hatch: squareHatch,
      },
      {count: addedInFrame.length, color: style.added},
      {
        count: clusteredInFrame.length,
        color: style.clustered,
        hatch: clusterHatch,
      },
      {count: coveredInFrame.length, color: style.covered},
    ],
  })

  const composite = sharp(background.image).composite([
    {input: Buffer.from(overlay)},
  ])
  const image = await composite[format.type](format.options).toBuffer()

  return {image, zoom, backgroundTiles: background.tiles}
}

export {getActivityImages, renderActivityImage, STYLE, SIZE}
