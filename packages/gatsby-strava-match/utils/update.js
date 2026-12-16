const path = require("path")

const {getMatchNodeId} = require("./nodes")

// Injected: gatsby-node.js loads the ES modules with `import()`, tests stub them
async function runUpdate(args, options, {core, loadEngine, logger}) {
  const {
    node,
    actions: {createNode, deleteNode},
    createContentDigest,
    getNodesByType,
    store,
  } = args
  const {
    engine: engineName = "valhalla",
    engineOptions = {},
    filter,
    maxDistanceFromGps,
    minFallbackLength,
    minOutAndBackLength,
    storeDir = ".strava-match",
  } = options
  const siteDir = store.getState().program.directory
  const {createMatchStore, matchActivities} = core
  const {createEngine} = await loadEngine(engineName)
  const activityNodesById = new Map(
    getNodesByType("StravaActivity").map((activity) => [activity.id, activity])
  )

  // A dev-mode refetch, the latest version of the node
  if (node) activityNodesById.set(node.id, node)

  const engine = await createEngine({
    ...engineOptions,
    dir: path.resolve(
      siteDir,
      engineOptions.dir || `.strava-match-${engineName}`
    ),
    logger,
  })

  try {
    const {results} = await matchActivities({
      activities: [...activityNodesById.values()],
      engine,
      store: createMatchStore({dir: path.resolve(siteDir, storeDir)}),
      filter,
      maxDistanceFromGps,
      minFallbackLength,
      minOutAndBackLength,
      logger,
    })

    const nodeIds = new Set()

    results.forEach((geojson, activityId) => {
      const id = getMatchNodeId(activityId)
      const value = {activityId: String(activityId), geojson}

      nodeIds.add(id)
      createNode({
        ...value,
        id,
        internal: {
          type: "StravaMatch",
          contentDigest: createContentDigest(value),
        },
      })
    })

    getNodesByType("StravaMatch")
      .filter((matchNode) => !nodeIds.has(matchNode.id))
      .forEach((matchNode) => deleteNode(matchNode))
  } finally {
    await engine.close()
  }
}

module.exports = {runUpdate}
