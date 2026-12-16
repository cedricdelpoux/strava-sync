// `importModule` is injected for the tests
const loadEngine = async (name, importModule = (id) => import(id)) => {
  const packageName = `strava-match-${name}`

  try {
    return await importModule(packageName)
  } catch (error) {
    if (
      error.code === "ERR_MODULE_NOT_FOUND" &&
      error.message.includes(packageName)
    ) {
      throw new Error(
        `The engine ${packageName} is not installed, run \`npm install ${packageName}\``,
        {cause: error}
      )
    }

    throw error
  }
}

module.exports = {loadEngine}
