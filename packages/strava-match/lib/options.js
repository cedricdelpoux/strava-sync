const NUMBER_OPTIONS = [
  "maxDistanceFromGps",
  "minFallbackLength",
  "minOutAndBackLength",
]

/**
 * Throw when an option of an adapter has the wrong type.
 *
 * @param {{engine?: string, engineOptions?: object, filter?: Function, storeDir?: string, maxDistanceFromGps?: number, minFallbackLength?: number, minOutAndBackLength?: number}} options
 */
export const checkMatchOptions = (options) => {
  const {engine, engineOptions, filter, storeDir} = options

  if (engine !== undefined && typeof engine !== "string") {
    throw new Error("strava-match: engine must be a string")
  }

  if (
    engineOptions !== undefined &&
    (typeof engineOptions !== "object" || engineOptions === null)
  ) {
    throw new Error("strava-match: engineOptions must be an object")
  }

  if (filter !== undefined && typeof filter !== "function") {
    throw new Error("strava-match: filter must be a function")
  }

  if (storeDir !== undefined && typeof storeDir !== "string") {
    throw new Error("strava-match: storeDir must be a string")
  }

  for (const name of NUMBER_OPTIONS) {
    if (
      options[name] !== undefined &&
      !(typeof options[name] === "number" && options[name] >= 0)
    ) {
      throw new Error(`strava-match: ${name} must be a number of 0 or more`)
    }
  }
}
