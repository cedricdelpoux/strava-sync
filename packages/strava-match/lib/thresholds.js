/**
 * @typedef {object} Thresholds
 * @property {number} maxDistanceFromGps
 * @property {number} minFallbackLength
 * @property {number} minOutAndBackLength
 */

/** @type {Thresholds} */
export const DEFAULT_THRESHOLDS = {
  maxDistanceFromGps: 25,
  minFallbackLength: 100,
  minOutAndBackLength: 10,
}
