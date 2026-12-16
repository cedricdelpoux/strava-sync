import {createHttpSender} from "./http.js"
import {createPythonSender} from "./python.js"
import {matchPoints} from "./trace.js"

/** @typedef {import("strava-match").Logger} Logger */
/** @typedef {import("strava-match").Engine} Engine */

/**
 * The Valhalla engine of `strava-match`.
 * @param {object} options
 * @param {string} [options.dir]  The folder `prepare` wrote
 * @param {Logger} [options.logger]  Gets the Python process messages
 * @param {string} [options.url]  A Valhalla server on this machine, like `http://localhost:8002`. Without it, pyvalhalla runs locally
 * @param {string} [options.python]  The Python with pyvalhalla
 * @returns {Promise<Engine>}
 */
export const createEngine = async ({
  dir = ".strava-match-valhalla",
  url,
  python = "python3",
  logger = {info() {}, warn() {}, error() {}},
} = {}) => {
  const sender = url
    ? createHttpSender(url)
    : await createPythonSender({python, dir, logger})

  return {
    dir,
    match: ({points, profile, noisy}) =>
      matchPoints({points, profile, noisy, send: sender.send}),
    close: async () => sender.close(),
  }
}
