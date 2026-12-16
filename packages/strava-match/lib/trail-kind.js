const TRAIL_HIGHWAYS = [
  "track",
  "path",
  "footway",
  "bridleway",
  "cycleway",
  "steps",
]
const PAVED_SURFACES = new Set([
  "asphalt",
  "paved",
  "concrete",
  "paving_stones",
  "sett",
  "chipseal",
])
const UNPAVED_SURFACES = new Set([
  "unpaved",
  "compacted",
  "fine_gravel",
  "gravel",
  "pebblestone",
  "dirt",
  "earth",
  "ground",
  "grass",
  "mud",
  "sand",
])
const ROAD_HIGHWAYS = [
  "service",
  "residential",
  "living_street",
  "unclassified",
  "tertiary",
]
const PRIVATE_ACCESSES = ["private", "no"]
const BIKE_ALLOWED_VALUES = ["yes", "designated", "permissive"]

/** @param {{highway?: string, tracktype?: string, surface?: string, bicycle?: string}} tags */
const getKind = ({highway, tracktype, surface, bicycle}) => {
  const isUnpavedRoad =
    ROAD_HIGHWAYS.includes(highway) && UNPAVED_SURFACES.has(surface)

  if (isUnpavedRoad) return "track"
  if (highway === "cycleway" || bicycle === "designated") return "cycle"

  if (highway === "track") {
    if (tracktype === "grade1" || PAVED_SURFACES.has(surface)) {
      return "track_good"
    }

    if (tracktype === "grade4" || tracktype === "grade5") return "track_rough"

    return "track"
  }

  if (TRAIL_HIGHWAYS.includes(highway)) return "path"

  // A matched edge always has a kind, so the bigger roads are roads too
  return highway === "unclassified" ? "unclassified" : "road"
}

/**
 * The kind a map draws for a way, with the rules of the stravart trails.
 * @param {{highway?: string, tracktype?: string, surface?: string, bicycle?: string, access?: string}} tags
 * @returns {{kind: "road" | "unclassified" | "track" | "track_good" | "track_rough" | "path" | "cycle", isPrivate: boolean}}
 */
export const getTrailKind = (tags = {}) => ({
  kind: getKind(tags),
  isPrivate:
    PRIVATE_ACCESSES.includes(tags.access) &&
    !BIKE_ALLOWED_VALUES.includes(tags.bicycle),
})
