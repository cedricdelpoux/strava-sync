import {transformStravaLinks} from "./lib/transform.js"

export {consoleLogger, silentLogger} from "./lib/logger.js"
export {transformStravaLinks}

/**
 * Unified plugin that turns the Strava links of a document into embeds.
 *
 * @param {import("./lib/transform.js").Options} [options]
 */
export default function remarkStrava(options) {
  return (tree) => transformStravaLinks(tree, options)
}
