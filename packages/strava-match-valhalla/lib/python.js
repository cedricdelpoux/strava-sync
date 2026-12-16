import {spawn} from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import readline from "node:readline"
import {fileURLToPath} from "node:url"

export const CONFIG_FILE = "valhalla.json"
export const MISSING_MODULE_EXIT = 3
export const ACTOR_SCRIPT = fileURLToPath(
  new URL("./actor.py", import.meta.url)
)

const missingModuleError = (python) =>
  new Error(
    `pyvalhalla is not installed for ${python}: run \`${python} -m pip install pyvalhalla\`, or pass the url of a Valhalla server running on your machine`
  )

export const pythonNotFoundError = (python, cause) =>
  new Error(
    `${python} was not found: install Python 3 and pyvalhalla, pass the python option, or pass the url of a Valhalla server`,
    {cause}
  )

export const appendStderr = (stderr, chunk) => (stderr + chunk).slice(-2000)

export const toSpawnError = (python, error) =>
  /** @type {NodeJS.ErrnoException} */ (error).code === "ENOENT"
    ? pythonNotFoundError(python, error)
    : error

/**
 * Starts one Python process that holds the Valhalla actor, and answers the
 * requests one after the other through JSON lines.
 */
export const createPythonSender = async ({python, dir, logger}) => {
  const config = path.join(path.resolve(dir), CONFIG_FILE)

  if (!fs.existsSync(config)) {
    throw new Error(
      `${config} does not exist, run \`strava-match prepare --engine valhalla\` first`
    )
  }

  const child = spawn(python, [ACTOR_SCRIPT, "serve", config], {
    stdio: ["pipe", "pipe", "pipe"],
  })
  const pending = new Map()
  let stderr = ""
  let nextId = 1
  let isClosed = false

  const ready = /** @type {PromiseWithResolvers<void>} */ (
    Promise.withResolvers()
  )

  const failAll = (error) => {
    isClosed = true
    ready.reject(error)

    for (const {reject} of pending.values()) reject(error)

    pending.clear()
  }

  child.stderr.on("data", (chunk) => (stderr = appendStderr(stderr, chunk)))
  readline
    .createInterface({input: child.stderr})
    .on("line", (line) => line.trim() && logger.warn(line))
  child.on("error", (error) => failAll(toSpawnError(python, error)))
  child.on("close", (code) =>
    failAll(
      code === MISSING_MODULE_EXIT
        ? missingModuleError(python)
        : new Error(
            `The Valhalla process stopped (${code}): ${stderr.trim() || "no output"}`
          )
    )
  )

  readline.createInterface({input: child.stdout}).on("line", (line) => {
    const message = JSON.parse(line)

    if (message.ready) return ready.resolve()

    if (message.fatal)
      return failAll(new Error(`Valhalla failed to start: ${message.fatal}`))

    const request = pending.get(message.id)

    pending.delete(message.id)

    if (message.error) request?.reject(new Error(message.error))
    else request?.resolve(message.result)
  })

  await ready.promise

  return {
    send: (request) =>
      new Promise((resolve, reject) => {
        if (isClosed) return reject(new Error("The Valhalla process is closed"))

        const id = nextId++

        pending.set(id, {resolve, reject})
        child.stdin.write(`${JSON.stringify({id, request})}\n`)
      }),
    close: () =>
      new Promise((resolve) => {
        if (isClosed) return resolve(undefined)

        isClosed = true
        child.once("close", () => resolve(undefined))
        child.stdin.end()
      }),
  }
}
