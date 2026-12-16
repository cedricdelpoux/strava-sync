/**
 * @typedef {object} MatchedEdge
 * @property {number | string} wayId  The OpenStreetMap way id
 * @property {number[][]} coordinates  `[lng, lat]` points
 */

/**
 * @typedef {object} MatchResult
 * @property {MatchedEdge[]} edges  In order along the path
 * @property {{matched: boolean}[]} points  One entry per input point
 */

/**
 * @typedef {object} Engine
 * @property {string} dir  The data folder, where `prepare` wrote `ways.json`
 * @property {(request: {points: number[][], profile: "bicycle" | "foot", noisy?: boolean}) => Promise<MatchResult>} match
 * @property {() => Promise<void> | void} close
 */

/**
 * @typedef {object} MatchedFeature
 * @property {"Feature"} type
 * @property {{source: "matched", kind: string, isPrivate: boolean} | {source: "gps"}} properties
 * @property {{type: "LineString", coordinates: number[][]}} geometry
 */

/**
 * @typedef {object} MatchedCollection
 * @property {"FeatureCollection"} type
 * @property {MatchedFeature[]} features
 */

export {}
