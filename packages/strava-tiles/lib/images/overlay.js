import {project} from "./frame.js"

const round = (n) => Math.round(n * 10) / 10

// One MultiPolygon as one SVG path, `evenodd` keeping its holes
function multiPolygonToPath(multiPolygon, to) {
  return multiPolygon
    .flat()
    .map(
      (ring) =>
        "M" +
        ring
          .map(to)
          .map(([x, y]) => `${round(x)},${round(y)}`)
          .join("L") +
        "Z"
    )
    .join("")
}

function lineToPath(coordinates, to) {
  return (
    "M" +
    coordinates
      .map(to)
      .map(([x, y]) => `${round(x)},${round(y)}`)
      .join("L")
  )
}

// One subpath per track, so the days of a merged image aren't joined
function tracksToPath(tracks, to) {
  return tracks.map((track) => lineToPath(track, to)).join(" ")
}

function hatchPattern(id, {color, angle, stripeWidth, stripeGap, opacity}) {
  const period = stripeWidth + stripeGap

  return `
      <pattern id="${id}" width="${period}" height="${period}"
               patternUnits="userSpaceOnUse" patternTransform="rotate(${angle})">
        <rect width="${stripeWidth}" height="${period}" fill="${color}" fill-opacity="${opacity}"/>
      </pattern>`
}

const ICON_STRIPES = {stripeWidth: 3, stripeGap: 3, opacity: 1}

function icon(x, y, size, {color, hatch}, id, badgeText) {
  const fill = hatch ? `url(#${id})` : color

  return `
          ${
            hatch
              ? `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="3" fill="#fff"/>`
              : ""
          }
          <rect x="${x}" y="${y}" width="${size}" height="${size}" rx="3"
                fill="${fill}" stroke="${badgeText}" stroke-width="2"/>`
}

// Laid out from the right, keeping the badges in layer order
function badges(counts, size, badge, badgeText) {
  const height = 38
  const gap = 8
  const iconSize = 20
  let right = size.width - 10
  const shown = counts.filter(({count}) => count > 0)

  const patterns = shown
    .map(({hatch}, index) =>
      hatch
        ? hatchPattern(`icon-hatch-${index}`, {...hatch, ...ICON_STRIPES})
        : ""
    )
    .join("")

  const pills = shown
    .map((entry, index) => ({entry, index}))
    .reverse()
    .map(({entry: {count, color, hatch}, index}) => {
      const width = 16 + iconSize + 8 + String(count).length * 14 + 10
      right -= width
      const x = right
      right -= gap

      return `
        <g>
          <rect x="${x}" y="10" width="${width}" height="${height}" rx="${
            height / 2
          }" fill="${badge}"/>
          ${icon(
            x + 14,
            10 + (height - iconSize) / 2,
            iconSize,
            {color, hatch},
            `icon-hatch-${index}`,
            badgeText
          )}
          <text x="${x + width - 14}" y="36" text-anchor="end"
                font-family="system-ui, sans-serif" font-size="24"
                font-weight="800" fill="${badgeText}">${count}</text>
        </g>`
    })
    .join("")

  return `<defs>${patterns}</defs>${pills}`
}

function hatches(list, to) {
  const shown = list.filter(({tiles}) => tiles.length > 0)

  return `
    <defs>${shown
      .map((hatch, index) => hatchPattern(`hatch-${index}`, hatch))
      .join("")}
    </defs>${shown
      .map(
        ({tiles, color, outline}, index) => `
    <path d="${multiPolygonToPath(tiles, to)}" fill-rule="evenodd"
          fill="url(#hatch-${index})"${
            outline ? ` stroke="${color}" stroke-width="2"` : ""
          }/>`
      )
      .join("")}`
}

function renderOverlay({
  frame,
  size,
  layers,
  fillOpacity,
  strokeOpacity,
  strokeWidth,
  hatchLayers,
  tracks,
  track,
  trackWidth,
  badge,
  badgeText,
  counts,
}) {
  const to = project(frame, size)

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${
    size.width
  }" height="${size.height}">
    ${layers
      .filter(({tiles}) => tiles.length > 0)
      .map(
        ({tiles, color}) => `
    <path d="${multiPolygonToPath(tiles, to)}" fill-rule="evenodd"
          fill="${color}" fill-opacity="${fillOpacity}"
          stroke="${color}" stroke-opacity="${strokeOpacity}" stroke-width="${strokeWidth}"/>`
      )
      .join("")}
    ${hatches(hatchLayers, to)}
    <path d="${tracksToPath(tracks, to)}" fill="none"
          stroke="${track}" stroke-width="${trackWidth}"
          stroke-linejoin="round" stroke-linecap="round"/>
    ${badges(counts, size, badge, badgeText)}
  </svg>`
}

export {renderOverlay}
