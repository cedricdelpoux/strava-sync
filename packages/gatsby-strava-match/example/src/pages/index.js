import React from "react"
import {graphql} from "gatsby"

const PIECE_COLORS = {
  road: "#222",
  unclassified: "#555",
  track: "#a0522d",
  track_good: "#c08a3e",
  track_rough: "#7a3b12",
  path: "#1a7f37",
  cycle: "#0e7c86",
  gps: "#d1242f",
}
const MAP_SIZE = 600

const getLineLength = (line) =>
  line.reduce((total, [lng, lat], i) => {
    if (i === 0) return 0

    const [prevLng, prevLat] = line[i - 1]
    const dx = (lng - prevLng) * Math.cos((lat * Math.PI) / 180) * 111320
    const dy = (lat - prevLat) * 110540

    return total + Math.hypot(dx, dy)
  }, 0)

const getPieceName = ({source, kind}) => (source === "gps" ? "gps" : kind)

const PageIndex = ({data}) => {
  const match = data.allStravaMatch.nodes[0]

  if (!match) return <p>No matched activity, see the README of the example.</p>

  const {features} = match.geojson
  const points = features.flatMap(({geometry}) => geometry.coordinates)
  const lngs = points.map(([lng]) => lng)
  const lats = points.map(([, lat]) => lat)
  const [minLng, maxLng] = [Math.min(...lngs), Math.max(...lngs)]
  const [minLat, maxLat] = [Math.min(...lats), Math.max(...lats)]
  const scale =
    MAP_SIZE /
    Math.max(
      (maxLng - minLng) * Math.cos((minLat * Math.PI) / 180),
      maxLat - minLat
    )
  const toPoint = ([lng, lat]) =>
    [
      (lng - minLng) * Math.cos((minLat * Math.PI) / 180) * scale,
      (maxLat - lat) * scale,
    ].join(",")
  const totalsByName = {}

  features.forEach(({properties, geometry}) => {
    const name = getPieceName(properties)

    totalsByName[name] = totalsByName[name] || {count: 0, meters: 0}
    totalsByName[name].count += 1
    totalsByName[name].meters += getLineLength(geometry.coordinates)
  })

  return (
    <main style={{fontFamily: "sans-serif", margin: 20}}>
      <h1>Activity {match.activityId}</h1>
      <svg
        width={MAP_SIZE}
        height={MAP_SIZE}
        style={{border: "1px solid #ccc"}}
      >
        {features.map(({properties, geometry}, i) => (
          <polyline
            key={i}
            points={geometry.coordinates.map(toPoint).join(" ")}
            fill="none"
            stroke={PIECE_COLORS[getPieceName(properties)] || "#000"}
            strokeWidth={properties.source === "gps" ? 3 : 2}
          />
        ))}
      </svg>
      <ul>
        {Object.entries(totalsByName).map(([name, {count, meters}]) => (
          <li key={name} style={{color: PIECE_COLORS[name]}}>
            {name}: {count} pieces, {(meters / 1000).toFixed(2)} km
          </li>
        ))}
      </ul>
    </main>
  )
}

export const query = graphql`
  {
    allStravaMatch(limit: 1) {
      nodes {
        activityId
        geojson
      }
    }
  }
`

export default PageIndex
