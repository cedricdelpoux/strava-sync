module.exports = async ({markdownAST, cache, reporter}, pluginOptions) => {
  const {transformStravaLinks} = await import("remark-strava")

  return transformStravaLinks(markdownAST, {
    ...pluginOptions,
    cache,
    logger: {
      info: (message) => reporter.success(message),
      warn: (message) => reporter.warn(message),
      error: (message) => reporter.error(message),
    },
  })
}
