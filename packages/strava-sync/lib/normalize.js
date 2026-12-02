import {roundPoint} from "./coordinates.js"

const ID_TWIN_SUFFIX = "_str"

const isId = (key) =>
  (key === "id" || key.endsWith("_id")) && !key.endsWith("type_id")

const isIdTwin = (key) =>
  key.endsWith(ID_TWIN_SUFFIX) && isId(key.slice(0, -ID_TWIN_SUFFIX.length))

// Strava sends an id as a number and again as an `id_str` string, because a
// 64 bit id does not survive a double. Every id becomes a string and the
// `_str` twins are dropped. A null id stays null.
export const normalizeIds = (value) => {
  if (Array.isArray(value)) return value.map(normalizeIds)

  if (!value || typeof value !== "object") return value

  const plain = {}

  for (const [key, nested] of Object.entries(value)) {
    if (isIdTwin(key)) continue

    plain[key] =
      isId(key) && (typeof nested === "number" || typeof nested === "string")
        ? String(nested)
        : normalizeIds(nested)
  }

  return plain
}

// Removes from the items of each collection the fields that point back at the
// owner: `{laps: ["activity", "athlete"]}`. Mutates the node.
export const pruneBacklinks = (node, fields) => {
  for (const [collection, backlinks] of Object.entries(fields)) {
    if (!Array.isArray(node[collection])) continue

    for (const item of node[collection]) {
      backlinks.forEach((field) => delete item[field])
    }
  }
}

const COORDINATE_FIELDS = ["start_latlng", "end_latlng"]

// Strava repeats the activity and the athlete on each of these items
const REDUNDANT_ACTIVITY_FIELDS = {
  comments: ["activity_id"],
  laps: ["activity", "athlete"],
  photos: ["activity_id", "activity_name", "athlete_id"],
  segment_efforts: ["activity", "athlete"],
}

// A kom keeps its activity, the athlete is the owner
const REDUNDANT_ATHLETE_FIELDS = {koms: ["athlete"]}

// Coordinates of 16 digits or more were stored as strings by older versions
const toNumber = (value) =>
  typeof value === "string" && value.trim() !== "" && Number.isFinite(+value)
    ? +value
    : value

export const normalizeActivity = (activity) => {
  const normalized = normalizeIds(activity)

  if (Array.isArray(normalized.coordinates)) {
    normalized.coordinates = normalized.coordinates.map(roundPoint)
  }

  COORDINATE_FIELDS.forEach((field) => {
    if (Array.isArray(normalized[field])) {
      normalized[field] = normalized[field].map(toNumber)
    }
  })

  pruneBacklinks(normalized, REDUNDANT_ACTIVITY_FIELDS)

  return normalized
}

export const normalizeAthlete = (athlete) => {
  const normalized = normalizeIds(athlete)

  pruneBacklinks(normalized, REDUNDANT_ATHLETE_FIELDS)

  // An athlete stored by an earlier version still holds the raw routes
  delete normalized.routes

  return normalized
}
