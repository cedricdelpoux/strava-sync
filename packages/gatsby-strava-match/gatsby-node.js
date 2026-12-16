const {getMatchNodeId} = require("./utils/nodes.js")
const {checkPlugins} = require("./utils/plugins.js")
const {loadEngine} = require("./utils/engine.js")
const {runUpdate} = require("./utils/update.js")

exports.pluginOptionsSchema = ({Joi}) =>
  Joi.object({
    engine: Joi.string(),
    // Validated by the engine itself
    engineOptions: Joi.object(),
    filter: Joi.function(),
    maxDistanceFromGps: Joi.number().min(0),
    minFallbackLength: Joi.number().min(0),
    minOutAndBackLength: Joi.number().min(0),
    storeDir: Joi.string(),
  })

exports.onPreInit = ({store, reporter}) => {
  const errors = checkPlugins(store.getState().flattenedPlugins)

  if (errors.length > 0) {
    reporter.panic(`strava-match: ${errors.join("\n")}`)
  }
}

exports.createSchemaCustomization = ({actions: {createTypes}}) => {
  createTypes(`
    type StravaMatch implements Node @dontInfer {
      activityId: String!
      # A GeoJSON FeatureCollection of LineStrings
      geojson: JSON!
    }
  `)
}

// Not `createTypes`: `StravaActivity` belongs to gatsby-source-strava, and
// redefining it logs a conflict warning. `nodeModel` makes the page query
// depend on the `StravaMatch` node.
exports.createResolvers = ({createResolvers}) => {
  createResolvers({
    StravaActivity: {
      match: {
        type: "StravaMatch",
        resolve: (source, args, context) =>
          context.nodeModel.getNodeById({
            id: getMatchNodeId(source.id),
            type: "StravaMatch",
          }),
      },
    },
  })
}

let hasBootstrapped = false

const createLogger = (reporter) => ({
  info: (message) => reporter.info(`strava-match: ${message}`),
  warn: (message) => reporter.warn(`strava-match: ${message}`),
  error: (message) => reporter.error(`strava-match: ${message}`),
  debug: (message) => reporter.verbose(`strava-match: ${message}`),
})

let lastUpdate = Promise.resolve()

// Every activity from the nodes, not only those `onCreateNode` saw, and the
// stateful nodes delete the obsolete ones. Serialized, since each one writes
// the store and starts an engine.
function updateMatch(args, options) {
  lastUpdate = lastUpdate
    .catch(() => {})
    .then(async () =>
      runUpdate(args, options, {
        core: await import("strava-match"),
        loadEngine,
        logger: createLogger(args.reporter),
      })
    )

  return lastUpdate
}

// Created after sourcing, the `StravaMatch` nodes would otherwise be deleted
// as stale at each start. Gatsby 5.12+.
exports.onPluginInit = ({actions}) => {
  if (actions.enableStatefulSourceNodes) actions.enableStatefulSourceNodes()
}

exports.onCreateNode = async (args, options) => {
  const {node} = args

  if (
    hasBootstrapped &&
    node.internal.type === "StravaActivity" &&
    node.coordinates &&
    node.coordinates.length > 0
  ) {
    await updateMatch(args, options)
  }
}

// Only the page queries read the matches, and they run after this hook
exports.onPostBootstrap = async (args, options) => {
  hasBootstrapped = true

  try {
    await updateMatch(args, options)
  } catch (e) {
    // Only fatal for `gatsby build`, not `gatsby develop`
    args.reporter.panicOnBuild(`strava-match: ${e.message}`, e)
  }
}
